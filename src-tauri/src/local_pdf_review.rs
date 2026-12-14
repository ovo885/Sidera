use std::fs::{self, File, Metadata};
use std::io::Read;
use std::path::PathBuf;
use std::time::UNIX_EPOCH;

use research_hotspots_core::document_derived::{SideraDocumentResourceDescriptor, DOCUMENT_PARSE_MAX_BYTES};
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::State;
use crate::sidera_document_protocol::SideraDocumentResourceRegistry;

#[cfg(windows)]
fn linked(meta: &Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    meta.file_attributes() & 0x400 != 0
}
#[cfg(not(windows))]
fn linked(meta: &Metadata) -> bool { meta.file_type().is_symlink() }

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PdfFolder {
    paths: Vec<PathBuf>,
    unreadable: Vec<PathBuf>,
}

#[tauri::command]
pub(crate) async fn sidera_pdf_folder_list(directory: PathBuf) -> Result<PdfFolder, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = fs::canonicalize(&directory).map_err(|_| "无法读取所选目录。".to_owned())?;
        if !root.is_dir() { return Err("请选择包含 PDF 的目录。".into()); }
        let mut folders = vec![root.clone()];
        let mut listing = PdfFolder { paths: vec![], unreadable: vec![] };
        while let Some(folder) = folders.pop() {
            let entries = match fs::read_dir(&folder) {
                Ok(entries) => entries,
                Err(_) => { listing.unreadable.push(folder); continue; }
            };
            for entry in entries {
                let entry = match entry { Ok(entry) => entry, Err(_) => { listing.unreadable.push(folder.clone()); continue; } };
                let path = entry.path();
                let meta = match fs::symlink_metadata(&path) { Ok(meta) => meta, Err(_) => { listing.unreadable.push(path); continue; } };
                if linked(&meta) { continue; }
                if meta.is_dir() { folders.push(path); }
                else if meta.is_file() && path.extension().and_then(|s| s.to_str()).is_some_and(|s| s.eq_ignore_ascii_case("pdf")) {
                    listing.paths.push(path);
                }
            }
        }
        listing.paths.sort();
        Ok(listing)
    }).await.map_err(|_| "读取 PDF 目录失败。".to_owned())?
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PdfPreview { content_uri: String, sha256: String, byte_size: u64 }

#[tauri::command]
pub(crate) async fn sidera_pdf_preview_file(directory: PathBuf, file_path: PathBuf, token: String,
    registry: State<'_, SideraDocumentResourceRegistry>) -> Result<PdfPreview, String> {
    if token.len() != 36 || !token.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') { return Err("预览请求标识无效。".into()); }
    let token = format!("local-preview-{token}");
    let descriptor = tauri::async_runtime::spawn_blocking(move || {
        let root = fs::canonicalize(directory).map_err(|_| "所选目录已不可用。".to_owned())?;
        let path = fs::canonicalize(file_path).map_err(|_| "所选文件已不可用。".to_owned())?;
        if !path.starts_with(&root) || !path.extension().and_then(|s| s.to_str()).is_some_and(|s| s.eq_ignore_ascii_case("pdf")) {
            return Err("该文件不属于所选 PDF 目录。".to_owned());
        }
        let file = File::open(&path).map_err(|_| "无法打开 PDF。".to_owned())?;
        let meta = file.metadata().map_err(|_| "无法读取文件属性。".to_owned())?;
        if !meta.is_file() || meta.len() == 0 || meta.len() > DOCUMENT_PARSE_MAX_BYTES { return Err("PDF 大小超出阅读器支持的范围。".to_owned()); }
        let mut bytes = Vec::new();
        file.take(DOCUMENT_PARSE_MAX_BYTES + 1).read_to_end(&mut bytes).map_err(|_| "PDF 读取中断。".to_owned())?;
        if bytes.len() as u64 != meta.len() || !bytes[..bytes.len().min(1024)].windows(5).any(|w| w == b"%PDF-") {
            return Err("文件已变化或缺少有效 PDF 标头。".to_owned());
        }
        let modified_at_ns = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|n| n.as_nanos().min(u64::MAX as u128) as u64)
            .ok_or_else(|| "无法核对 PDF 修改时间。".to_owned())?;
        Ok(SideraDocumentResourceDescriptor { token, path, sha256: format!("{:x}", Sha256::digest(&bytes)),
            byte_size: meta.len(), mime_type: "application/pdf".into(), modified_at_ns })
    }).await.map_err(|_| "准备本地 PDF 预览失败。".to_owned())??;
    let result = PdfPreview { content_uri: format!("sidera-document://localhost/version/{}", descriptor.token), sha256: descriptor.sha256.clone(), byte_size: descriptor.byte_size };
    registry.register(descriptor)?;
    Ok(result)
}

#[tauri::command]
pub(crate) fn sidera_pdf_release_preview(token: String, registry: State<'_, SideraDocumentResourceRegistry>) {
    registry.unregister(&format!("local-preview-{token}"));
}

#[tauri::command]
pub(crate) async fn sidera_pdf_matching_catalog(
    app: tauri::AppHandle, database_dir: Option<String>, project_id: String,
) -> Result<research_hotspots_core::document_store::PdfMatchingCatalog, String> {
    let (directory, database) = crate::sidera_documents::resolve_library_paths(&app, database_dir)?;
    tauri::async_runtime::spawn_blocking(move ||
        research_hotspots_core::document_store::pdf_matching_catalog(&directory, &database, &project_id)
    ).await.map_err(|_| "读取课题匹配目录失败。".to_owned())?
}
