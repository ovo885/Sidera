use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::Serialize;
use std::collections::BTreeSet;

/// Resolve the exact ID returned by import first. The project-prefixed form is
/// only a compatibility fallback for older callers; both routes stay inside
/// the requested project. IDs and document associations are never rewritten.
pub fn get_project_papers_by_ids<T, F>(
    conn: &Connection,
    project_id: &str,
    ids: &[String],
    mut row_to_paper: F,
) -> Result<Vec<T>, String>
where
    F: FnMut(&Row<'_>) -> rusqlite::Result<T>,
{
    let mut stmt = conn
        .prepare(
            "SELECT id, project_id, source, title, abstract, authors, categories, field, published_date, year, url, doi, created_at, updated_at
             FROM papers WHERE project_id = ?1 AND id IN (?2, ?3)
             ORDER BY CASE WHEN id = ?2 THEN 0 ELSE 1 END LIMIT 1",
        )
        .map_err(|error| error.to_string())?;
    let prefix = format!("{project_id}:");
    let mut papers = Vec::new();
    for id in ids {
        let legacy_id = if id.starts_with(&prefix) {
            id.clone()
        } else {
            format!("{prefix}{id}")
        };
        if let Some(paper) = stmt
            .query_row(params![project_id, id, legacy_id], |row| row_to_paper(row))
            .optional()
            .map_err(|error| error.to_string())?
        {
            papers.push(paper);
        }
    }
    Ok(papers)
}

#[derive(Debug, Eq, Ord, PartialEq, PartialOrd, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PaperSourceMatch {
    pub paper_id: String,
    pub source: String,
    pub record_id: String,
    pub source_row_id: Option<String>,
}

// Only arXiv work identifiers have a version suffix. Other providers' IDs are opaque.
fn arxiv_work_id(record: &str) -> Option<&str> {
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit());
    let work = match record.rsplit_once('v') {
        Some((base, version)) if digits(version) && !version.starts_with('0') => base,
        _ => record,
    };
    let identifier = work.strip_prefix("arxiv:")?;
    let valid = if let Some((archive, number)) = identifier.split_once('/') {
        archive.starts_with(|c: char| c.is_ascii_alphabetic())
            && archive.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'.')
            && number.len() == 7 && digits(number)
    } else if let Some((date, number)) = identifier.split_once('.') {
        date.len() == 4 && digits(date) && (4..=5).contains(&number.len()) && digits(number)
    } else {
        false
    };
    valid.then_some(work)
}

pub fn project_paper_source_matches(conn: &Connection, project: &str, source: &str, record: &str) -> rusqlite::Result<Vec<PaperSourceMatch>> {
    let mut matches = BTreeSet::new();
    let family = (source == "arxiv").then(|| arxiv_work_id(record)).flatten();
    let first = family.unwrap_or(record);
    let last = family.map(|work| format!("{work}w")).unwrap_or_else(|| record.to_owned());
    let same_record = |stored: &str| stored == record || family.is_some_and(|work| arxiv_work_id(stored) == Some(work));
    let has_provenance: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='paper_source_records')",
        [], |row| row.get(0),
    )?;
    if has_provenance {
        let mut stmt = conn.prepare(
            "SELECT s.paper_id, s.provider_record_id, s.id FROM paper_source_records s
             JOIN papers p ON p.project_id=s.project_id AND p.id=s.paper_id
             WHERE s.project_id=?1 AND s.source_database=?2 AND s.provider_record_id BETWEEN ?3 AND ?4",
        )?;
        let mut rows = stmt.query(params![project, source, first, last])?;
        while let Some(row) = rows.next()? {
            let id: String = row.get(1)?;
            if same_record(&id) {
                matches.insert(PaperSourceMatch { paper_id: row.get(0)?, source: source.into(), record_id: id, source_row_id: Some(row.get(2)?) });
            }
        }
    }
    // Older direct imports used the provider ID as the paper ID, sometimes prefixed by the project.
    let openalex = source == "openalex" && record.strip_prefix("openalex:W")
        .is_some_and(|id| !id.is_empty() && id.bytes().all(|c| c.is_ascii_digit()));
    if family.is_some() || openalex {
        let mut stmt = conn.prepare("SELECT id FROM papers WHERE project_id=?1 AND source=?2 AND id BETWEEN ?3 AND ?4")?;
        for prefix in [String::new(), format!("{project}:")] {
            let mut rows = stmt.query(params![project, source, format!("{prefix}{first}"), format!("{prefix}{last}")])?;
            while let Some(row) = rows.next()? {
                let paper_id: String = row.get(0)?;
                if let Some(id) = paper_id.strip_prefix(&prefix).filter(|id| same_record(id)) {
                    matches.insert(PaperSourceMatch { record_id: id.into(), paper_id, source: source.into(), source_row_id: None });
                }
            }
        }
    }
    Ok(matches.into_iter().collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn source_lookup_respects_record_namespace_project_and_arxiv_version_boundaries() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE papers(project_id TEXT, id TEXT, source TEXT);
            INSERT INTO papers VALUES ('p','reviewed','arxiv'),('p','p:arxiv:1802.03426v2','arxiv'),
            ('p','arxiv:1802.03426v2extra','arxiv'),('p','p:arxiv:1802.03426','local'),('other','arxiv:1802.03426','arxiv');").unwrap();
        let find = |source, id| project_paper_source_matches(&conn, "p", source, id).unwrap();
        assert_eq!(find("arxiv", "arxiv:1802.03426v3")[0].paper_id, "p:arxiv:1802.03426v2");
        conn.execute_batch("CREATE TABLE paper_source_records(project_id TEXT,paper_id TEXT,source_database TEXT,provider_record_id TEXT,id TEXT);
            INSERT INTO paper_source_records VALUES ('p','reviewed','arxiv','arxiv:1802.03426v1','r1'),
            ('p','reviewed','Library A','TN_A-1','r2'),('p','reviewed','Library B','TN_A1','r3'),
            ('other','arxiv:1802.03426','Library A','TN_A1','foreign');").unwrap();
        let found = find("arxiv", "arxiv:1802.03426v3");
        assert_eq!(found.len(), 2);
        assert!(found.iter().any(|row| row.record_id == "arxiv:1802.03426v1" && row.source_row_id.as_deref() == Some("r1")));
        assert_eq!(find("Library A", "TN_A-1").len(), 1);
        assert!(find("Library A", "TN_A1").is_empty());
    }

    fn fixture() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        crate::ensure_library_schema(&conn).unwrap();
        for (id, project, title) in [
            ("paper-new", "p", "Reviewed import"),
            ("p:legacy", "p", "Legacy paper"),
            ("collision", "p", "Exact paper"),
            ("p:collision", "p", "Different legacy paper"),
            ("paper-foreign", "other", "Other project"),
            ("p:foreign", "other", "Foreign row with misleading prefix"),
        ] {
            conn.execute(
                "INSERT INTO papers(id, project_id, source, title, abstract, field, created_at, updated_at)
                 VALUES (?1, ?2, 'fixture', ?3, 'abstract', 'field', 'now', 'now')",
                params![id, project, title],
            )
            .unwrap();
        }
        conn
    }

    fn lookup(conn: &Connection, project: &str, ids: &[&str]) -> Vec<(String, String)> {
        get_project_papers_by_ids(
            conn,
            project,
            &ids.iter().map(|id| id.to_string()).collect::<Vec<_>>(),
            |row| Ok((row.get(0)?, row.get(3)?)),
        )
        .unwrap()
    }

    #[test]
    fn reviewed_import_exact_id_is_not_prefixed() {
        let conn = fixture();
        assert_eq!(
            lookup(&conn, "p", &["paper-new"]),
            vec![("paper-new".into(), "Reviewed import".into())]
        );
    }

    #[test]
    fn legacy_prefixed_id_is_returned_unchanged() {
        let conn = fixture();
        assert_eq!(
            lookup(&conn, "p", &["p:legacy"]),
            vec![("p:legacy".into(), "Legacy paper".into())]
        );
    }

    #[test]
    fn legacy_unprefixed_id_still_resolves_within_project() {
        let conn = fixture();
        assert_eq!(
            lookup(&conn, "p", &["legacy"]),
            vec![("p:legacy".into(), "Legacy paper".into())]
        );
    }

    #[test]
    fn exact_id_wins_over_a_different_legacy_row() {
        let conn = fixture();
        assert_eq!(
            lookup(&conn, "p", &["collision"]),
            vec![("collision".into(), "Exact paper".into())]
        );
    }

    #[test]
    fn neither_exact_nor_legacy_route_crosses_project_boundary() {
        let conn = fixture();
        assert!(lookup(&conn, "p", &["paper-foreign", "foreign", "p:foreign"]).is_empty());
        assert!(lookup(&conn, "other", &["paper-new", "p:legacy"]).is_empty());
    }

    #[test]
    fn preserves_input_order_and_duplicate_behavior_skips_only_missing() {
        let conn = fixture();
        assert_eq!(
            lookup(&conn, "p", &["legacy", "missing", "paper-new", "paper-new"]),
            vec![
                ("p:legacy".into(), "Legacy paper".into()),
                ("paper-new".into(), "Reviewed import".into()),
                ("paper-new".into(), "Reviewed import".into()),
            ]
        );
        assert!(lookup(&conn, "p", &[]).is_empty());
    }

    #[test]
    fn read_only_lookup_preserves_stored_identity_and_library_revision() {
        let conn = fixture();
        let changes = conn.total_changes();
        conn.pragma_update(None, "query_only", true).unwrap();
        assert_eq!(lookup(&conn, "p", &["paper-new", "legacy"]).len(), 2);
        assert_eq!(conn.total_changes(), changes);
    }

    #[test]
    fn database_and_row_mapping_failures_are_not_silenced() {
        let conn = fixture();
        let mapping = get_project_papers_by_ids(&conn, "p", &["paper-new".into()], |row| {
            row.get::<_, String>(99)
        });
        assert!(mapping.is_err());
        assert!(get_project_papers_by_ids(
            &Connection::open_in_memory().unwrap(),
            "p",
            &["paper-new".into()],
            |row| row.get::<_, String>(0),
        )
        .is_err());
    }
}
