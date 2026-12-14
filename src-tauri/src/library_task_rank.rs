use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::LazyLock;

use regex::{Regex, RegexBuilder};
use research_hotspots_core::document_store::papers_with_reading_files;
use rusqlite::{functions::FunctionFlags, Connection};
use serde::Serialize;

const OVERVIEW: u8 = 8;
const REPRESENTATIVE: u8 = 16;
const CODE: u8 = 4;
const DATASET: u8 = 2;
const PDF: u8 = 1;

// Discovery, the shortlist and the native library use the same title and abstract markers.
static PATTERNS: LazyLock<HashMap<String, Regex>> = LazyLock::new(|| {
    let rules: HashMap<String, String> = serde_json::from_str(include_str!("../../src/lib/literatureRankPatterns.json"))
        .expect("bundled literature rank patterns");
    rules.into_iter().map(|(name, source)| {
        let regex = RegexBuilder::new(&source).case_insensitive(true).build().expect("valid literature rank expression");
        (name, regex)
    }).collect()
});

#[derive(Serialize)]
pub(super) struct PaperTaskRanking {
    pub sort: String,
    pub reasons: HashMap<String, Vec<&'static str>>,
}

pub(super) fn signals(score: u8) -> Vec<&'static str> {
    [(REPRESENTATIVE, "representative"), (OVERVIEW, "overview"), (CODE, "code"), (DATASET, "dataset"), (PDF, "pdf")]
        .into_iter().filter_map(|(flag, name)| (score & flag != 0).then_some(name)).collect()
}

pub(super) fn score_column(conn: &Connection, directory: &Path, project: &str, sort: &str) -> Result<Option<&'static str>, String> {
    let flags = FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC;
    match sort {
        "foundation" => {
            let mut stmt = conn.prepare(
                "SELECT m.paper_id FROM v20_analysis_state a
                 JOIN v20_analysis_snapshots s ON s.id=a.active_snapshot_id AND s.project_id=a.project_id AND s.status='ready'
                 JOIN v20_paper_memberships m ON m.snapshot_id=s.id AND m.project_id=s.project_id
                 WHERE a.project_id=?1 AND m.representative_rank IS NOT NULL"
            ).map_err(|e| e.to_string())?;
            let representatives = stmt.query_map([project], |row| row.get::<_, String>(0))
                .map_err(|e| e.to_string())?.collect::<rusqlite::Result<HashSet<_>>>().map_err(|e| e.to_string())?;
            let overview = &PATTERNS["overview"];
            conn.create_scalar_function("sidera_overview_rank", 2, flags, move |ctx| {
                Ok(u8::from(overview.is_match(ctx.get_raw(1).as_str()?)) * OVERVIEW
                    + u8::from(representatives.contains(ctx.get_raw(0).as_str()?)) * REPRESENTATIVE)
            }).map_err(|e| e.to_string())?;
            Ok(Some("sidera_overview_rank(id,title)"))
        }
        "reproduce" => {
            let files = papers_with_reading_files(directory, project, None)?;
            let code = &PATTERNS["code"];
            let dataset = &PATTERNS["dataset"];
            conn.create_scalar_function("sidera_reproduction_rank", 2, flags, move |ctx| {
                let abstract_text = ctx.get_raw(1).as_str()?;
                Ok(u8::from(code.is_match(abstract_text)) * CODE
                    + u8::from(dataset.is_match(abstract_text)) * DATASET
                    + u8::from(files.contains(ctx.get_raw(0).as_str()?)) * PDF)
            }).map_err(|e| e.to_string())?;
            Ok(Some("sidera_reproduction_rank(id, coalesce(abstract,''))"))
        }
        _ => Ok(None),
    }
}

#[tauri::command]
pub(super) async fn paper_reading_file_ids(app: tauri::AppHandle, database_dir: Option<String>, project_id: String, ids: Vec<String>) -> Result<Vec<String>, String> {
    let directory = super::resolve_database_dir(&app, database_dir)?;
    tauri::async_runtime::spawn_blocking(move || {
        let files = papers_with_reading_files(&directory, &project_id, Some(&ids))?;
        Ok(ids.into_iter().filter(|id| files.contains(id)).collect())
    }).await.map_err(|e| e.to_string())?
}
