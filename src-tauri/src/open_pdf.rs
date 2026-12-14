use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, Weak};
use std::time::Duration;

use reqwest::{redirect::Policy, Url};
use research_hotspots_core::document_store::{
    ingest_document_verified, paper_source_records, record_acquisition_failure, SideraAcquisitionKind,
    SideraDocumentFailureInput, SideraDocumentIngestInput, SideraDocumentVersionKind,
    SideraPaperDocumentSnapshot, SideraPaperSourceQuery, DOCUMENT_INGEST_MAX_BYTES,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, State};
use tokio::sync::Mutex as AsyncMutex;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct OpenPdfSource {
    database_dir: Option<String>,
    project_id: String,
    paper_id: String,
    source_record_id: String,
}

struct Location {
    library: PathBuf,
    database: PathBuf,
    file: PathBuf,
    provider: String,
    url: String,
}

impl OpenPdfSource {
    fn resolve(&self, app: &AppHandle) -> Result<Location, String> {
        let (library, database) = super::sidera_documents::resolve_library_paths(app, self.database_dir.clone())?;
        let sources = paper_source_records(SideraPaperSourceQuery {
            library_database: database.clone(), project_id: self.project_id.clone(), paper_id: self.paper_id.clone(),
        })?;
        let source = sources.into_iter().find(|s| s.id == self.source_record_id)
            .ok_or("所选来源已不属于这条课题题录。")?;
        let url = source.open_pdf_url.ok_or("来源没有提供可直接获取的开放 PDF。")?;
        let mut key = Sha256::new();
        for part in [&self.project_id, &self.paper_id, &self.source_record_id, &url] {
            key.update(part.as_bytes());
            key.update([0]);
        }
        let file = library.join("Sidera").join("open-pdf-pending").join(format!("{:x}.pdf", key.finalize()));
        Ok(Location { library, database, file, provider: source.source_database, url })
    }
}

#[derive(Default)]
pub(crate) struct OpenPdfDownloads(Mutex<HashMap<PathBuf, Weak<AsyncMutex<()>>>>);

impl OpenPdfDownloads {
    fn for_source(&self, path: &Path) -> Result<Arc<AsyncMutex<()>>, String> {
        let mut locks = self.0.lock().map_err(|_| "无法读取下载状态。")?;
        locks.retain(|_, lock| lock.strong_count() > 0);
        if let Some(lock) = locks.get(path).and_then(Weak::upgrade) { return Ok(lock); }
        let lock = Arc::new(AsyncMutex::new(()));
        locks.insert(path.to_owned(), Arc::downgrade(&lock));
        Ok(lock)
    }
}

async fn fetch_pdf(raw_url: &str) -> Result<Vec<u8>, String> {
    let mut url = Url::parse(raw_url).map_err(|_| "来源地址无效。")?;
    for _ in 0..=4 {
        let host = url.domain().ok_or("来源需要提供公开的 HTTPS 域名。")?;
        if url.scheme() != "https" || url.port().is_some() || !url.username().is_empty() || url.password().is_some() {
            return Err("全文来源需要公开的 HTTPS 地址。".into());
        }
        let addresses: Vec<_> = tokio::net::lookup_host((host, 443)).await.map_err(|_| "无法解析全文来源域名。")?.collect();
        if addresses.is_empty() || addresses.iter().any(|addr| super::agent_model_gateway::is_private_or_link_local(addr.ip())) {
            return Err("全文来源未解析到公开的网络地址。".into());
        }
        let client = reqwest::Client::builder().no_proxy().redirect(Policy::none()).timeout(Duration::from_secs(45))
            .user_agent("Sidera research desktop").resolve_to_addrs(host, &addresses)
            .build().map_err(|_| "无法初始化全文下载。")?;
        let mut response = client.get(url.clone()).header(reqwest::header::ACCEPT, "application/pdf, */*;q=0.5")
            .send().await.map_err(|_| "连接全文来源失败，可在当前题录重试。")?;
        if response.status().is_redirection() {
            let target = response.headers().get(reqwest::header::LOCATION).and_then(|value| value.to_str().ok())
                .ok_or("来源跳转未提供目标。")?;
            url = url.join(target).map_err(|_| "来源跳转地址无效。")?;
            continue;
        }
        if response.status() != reqwest::StatusCode::OK {
            return Err(format!("来源返回 HTTP {}，可打开原始记录核对访问条件。", response.status().as_u16()));
        }
        let length = response.content_length();
        if length.is_some_and(|size| size > DOCUMENT_INGEST_MAX_BYTES) { return Err("PDF 超过 50 MiB。".into()); }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| "下载中断，请重新获取。")? {
            if bytes.len() + chunk.len() > DOCUMENT_INGEST_MAX_BYTES as usize { return Err("PDF 超过 50 MiB。".into()); }
            bytes.extend_from_slice(&chunk);
        }
        if length.is_some_and(|n| bytes.len() as u64 != n)
            || !bytes.windows(5).take(1020).any(|part| part == b"%PDF-")
            || !bytes[bytes.len().saturating_sub(4096)..].windows(5).any(|part| part == b"%%EOF") {
            return Err("来源返回的文件不是完整 PDF，可打开来源记录或重新获取。".into());
        }
        return Ok(bytes);
    }
    Err("全文来源跳转次数过多，请打开来源记录。".into())
}

fn stage_file(file: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = file.parent().ok_or("待关联目录无效。")?;
    fs::create_dir_all(parent).map_err(|_| "无法建立待关联目录。")?;
    let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(|_| "无法建立下载临时文件。")?;
    temp.write_all(bytes).and_then(|_| temp.as_file().sync_all()).map_err(|_| "保存下载文件失败。")?;
    match temp.persist_noclobber(file) {
        Ok(_) => Ok(()),
        Err(e) if e.error.kind() == std::io::ErrorKind::AlreadyExists => Ok(()),
        Err(_) => Err("下载文件未能完整保存。".into()),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PendingPdf { directory: PathBuf, file_path: PathBuf }

#[tauri::command]
pub(crate) async fn sidera_open_pdf_pending(app: AppHandle, source: OpenPdfSource, download: bool,
    locks: State<'_, OpenPdfDownloads>) -> Result<Option<PendingPdf>, String> {
    let location = source.resolve(&app)?;
    let lock = locks.for_source(&location.file)?;
    let _guard = lock.lock().await;
    if !location.file.is_file() {
        if !download { return Ok(None); }
        let file = location.file.clone();
        let result = match tokio::time::timeout(Duration::from_secs(90), fetch_pdf(&location.url)).await {
            Ok(Ok(bytes)) => tauri::async_runtime::spawn_blocking(move || stage_file(&file, &bytes))
                .await.map_err(|_| "保存下载文件失败。".to_owned())?,
            Ok(Err(error)) => Err(error),
            Err(_) => Err("下载超时，请重新获取。".into()),
        };
        if let Err(error) = result {
            let failure = SideraDocumentFailureInput {
                library_database: location.database, library_directory: location.library, project_id: source.project_id,
                paper_id: source.paper_id, acquisition_kind: SideraAcquisitionKind::OpenDownload,
                source_record_id: Some(source.source_record_id), stage: "open-pdf-download".into(), origin_label: Some(location.provider),
                safe_locator: Some(location.url), authorization_state: "public-source".into(), error_code: error.clone(),
                retryable: true, now_ms: super::sidera_documents::now_ms(),
            };
            tauri::async_runtime::spawn_blocking(move || record_acquisition_failure(failure)).await
                .map_err(|_| "无法记录下载结果。".to_owned())??;
            return Err(error);
        }
    }
    Ok(Some(PendingPdf { directory: location.file.parent().unwrap().into(), file_path: location.file }))
}

#[tauri::command]
pub(crate) async fn sidera_open_pdf_confirm(app: AppHandle, source: OpenPdfSource, expected_sha256: String,
    locks: State<'_, OpenPdfDownloads>) -> Result<SideraPaperDocumentSnapshot, String> {
    let location = source.resolve(&app)?;
    let lock = locks.for_source(&location.file)?;
    let _guard = lock.lock().await;
    tauri::async_runtime::spawn_blocking(move || {
        let result = ingest_document_verified(SideraDocumentIngestInput {
            library_database: location.database, library_directory: location.library, project_id: source.project_id,
            paper_id: source.paper_id, source_path: location.file.clone(), acquisition_kind: SideraAcquisitionKind::OpenDownload,
            version_kind: SideraDocumentVersionKind::Unknown, source_record_id: Some(source.source_record_id),
            origin_label: Some(location.provider.clone()), safe_locator: Some(location.url), authorization_state: "user-confirmed-open-pdf".into(),
            original_file_name: Some(format!("{}-{}.pdf", location.provider, expected_sha256.chars().take(12).collect::<String>())),
            now_ms: super::sidera_documents::now_ms(),
        }, &expected_sha256, &Mutex::new(false))?;
        let _ = fs::remove_file(location.file);
        Ok(result)
    }).await.map_err(|_| "关联开放 PDF 失败。".to_owned())?
}

#[tauri::command]
pub(crate) async fn sidera_open_pdf_discard(app: AppHandle, source: OpenPdfSource,
    locks: State<'_, OpenPdfDownloads>) -> Result<(), String> {
    let location = source.resolve(&app)?;
    let lock = locks.for_source(&location.file)?;
    let _guard = lock.lock().await;
    match fs::remove_file(location.file) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("无法移除所选来源的待关联文件。".into()),
    }
}
