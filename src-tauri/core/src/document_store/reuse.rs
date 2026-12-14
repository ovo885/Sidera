use super::*;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReuseVersionInput {
    pub project_id: String,
    pub paper_id: String,
    pub source_project_id: String,
    pub source_paper_id: String,
    pub source_version_id: String,
    pub expected_sha256: String,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DocumentReuseSource {
    pub target_version_id: String,
    pub source_version_id: String,
    pub source_project_id: String,
    pub source_paper_id: String,
    pub source_title: String,
    pub reused_at_ms: i64,
}

fn store_error(e: rusqlite::Error) -> String { format!("SIDERA_DOCUMENT_REUSE_STORE_FAILED:{e}") }

pub(super) fn read_sources(db: &Connection, document: &str) -> Result<Vec<DocumentReuseSource>, String> {
    let exists = db.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='document_version_reuses')",
        [], |row| row.get::<_, bool>(0),
    ).map_err(store_error)?;
    if !exists { return Ok(vec![]); }
    let mut stmt = db.prepare(
        "SELECT r.target_version,r.source_version,r.source_project,r.source_paper,r.source_title,r.reused_at_ms
         FROM document_versions v JOIN document_version_reuses r ON v.id=r.target_version
         WHERE v.document_id=?1 ORDER BY r.reused_at_ms,r.source_version",
    ).map_err(store_error)?;
    let rows = stmt.query_map([document], |r| Ok(DocumentReuseSource {
        target_version_id: r.get(0)?, source_version_id: r.get(1)?, source_project_id: r.get(2)?,
        source_paper_id: r.get(3)?, source_title: r.get(4)?, reused_at_ms: r.get(5)?,
    })).map_err(store_error)?.collect::<Result<_, _>>().map_err(store_error)?;
    Ok(rows)
}

/// The caller selected an exact version in another project in this same library.
/// The source bytes are immutable. Reader state and evidence belong to the new
/// version identity, while the blob path stays shared.
pub fn reuse_document_version(directory: &Path, database: &Path, choice: ReuseVersionInput, now: i64)
    -> Result<SideraPaperDocumentSnapshot, String> {
    if choice.project_id == choice.source_project_id { return Err("请选择另一个来源课题。".into()); }
    let library = open_library_read_only(database)?;
    let paper = |project: &str, paper: &str| -> Result<(String, Option<String>), String> {
        library.query_row("SELECT title,doi FROM papers WHERE project_id=?1 AND id=?2",
            params![project,paper], |r| Ok((r.get(0)?,r.get(1)?))).optional().map_err(store_error)?
            .ok_or_else(|| "来源或目标题录已不在所选课题中。".into())
    };
    let (title, source_doi) = paper(&choice.source_project_id, &choice.source_paper_id)?;
    let (_, target_doi) = paper(&choice.project_id, &choice.paper_id)?;
    let doi = crate::import_commit::normalize_doi;
    if let (Some(a),Some(b)) = (source_doi.as_deref().and_then(doi), target_doi.as_deref().and_then(doi)) {
        if a != b { return Err("两条题录的 DOI 不同，请核对论文归属。".into()); }
    }
    let source_query = SideraDocumentVersionQuery {
        library_directory: directory.to_owned(), project_id: choice.source_project_id.clone(),
        paper_id: choice.source_paper_id.clone(), version_id: choice.source_version_id.clone(),
    };
    let path = resolve_document_version_path(source_query)?;
    let (_, hash) = read_and_validate_pdf(&path)?;
    if hash != choice.expected_sha256 { return Err("所选 PDF 与预览指纹不同，请重新核对版本。".into()); }
    let mut db = open_store(directory)?;
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(store_error)?;
    let verified: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM document_versions v JOIN documents d ON d.id=v.document_id
         WHERE v.id=?1 AND d.project_id=?2 AND d.paper_id=?3 AND v.sha256=?4 AND v.storage_rel_path=?5)",
        params![choice.source_version_id,choice.source_project_id,choice.source_paper_id,hash,relative_blob_path(directory,&path)?], |r| r.get(0),
    ).map_err(store_error)?;
    if !verified { return Err("来源版本归属或文件记录已变化。".into()); }
    let document_id = tx.query_row("SELECT id FROM documents WHERE project_id=?1 AND paper_id=?2",
        params![choice.project_id,choice.paper_id],|r|r.get::<_,String>(0)).optional().map_err(store_error)?
        .unwrap_or_else(|| stable_id("document", &[&choice.project_id,&choice.paper_id]));
    let version_id = tx.query_row("SELECT id FROM document_versions WHERE document_id=?1 AND sha256=?2",
        params![document_id,hash],|r|r.get::<_,String>(0)).optional().map_err(store_error)?
        .unwrap_or_else(|| stable_id("version", &[&document_id,&hash]));
    let acquisition_id = stable_id("reuse", &[&version_id,&choice.source_version_id]);
    tx.execute("INSERT INTO documents(id,project_id,paper_id,created_at_ms,updated_at_ms) VALUES(?1,?2,?3,?4,?4)
        ON CONFLICT(project_id,paper_id) DO NOTHING", params![document_id,choice.project_id,choice.paper_id,now]).map_err(store_error)?;
    tx.execute("INSERT INTO document_versions(id,document_id,sha256,mime_type,byte_size,storage_rel_path,original_file_name,first_acquisition_kind,version_kind,created_at_ms)
        SELECT ?1,?2,sha256,mime_type,byte_size,storage_rel_path,original_file_name,'project-reuse',version_kind,?3 FROM document_versions WHERE id=?4
        ON CONFLICT(document_id,sha256) DO NOTHING", params![version_id,document_id,now,choice.source_version_id]).map_err(store_error)?;
    let added = tx.execute("INSERT INTO document_version_reuses(target_version,source_version,source_project,source_paper,source_title,reused_at_ms)
        VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(target_version,source_version) DO NOTHING",
        params![version_id,choice.source_version_id,choice.source_project_id,choice.source_paper_id,title,now]).map_err(store_error)?;
    if added != 0 {
        tx.execute("UPDATE documents SET updated_at_ms=MAX(updated_at_ms,?2) WHERE id=?1", params![document_id,now]).map_err(store_error)?;
        tx.execute("INSERT INTO acquisition_records(id,project_id,paper_id,document_id,kind,status,stage,origin_label,authorization_state,document_version_id,created_at_ms,completed_at_ms)
            VALUES(?1,?2,?3,?4,'local-import','complete','project-reuse',?5,'user-confirmed-project-reuse',?6,?7,?7)",
            params![acquisition_id,choice.project_id,choice.paper_id,document_id,title,version_id,now]).map_err(store_error)?;
        tx.execute("INSERT INTO document_version_preferences(version_id,document_id,role,preferred)
            SELECT ?1,?2,role,0 FROM document_version_preferences WHERE version_id=?3 AND role IS NOT NULL
            ON CONFLICT(version_id) DO NOTHING", params![version_id,document_id,choice.source_version_id]).map_err(store_error)?;
    }
    tx.commit().map_err(store_error)?;
    paper_document_snapshot(SideraPaperDocumentQuery {
        library_directory: directory.to_owned(), library_database: Some(database.to_owned()),
        project_id: choice.project_id, paper_id: choice.paper_id,
    })
}
