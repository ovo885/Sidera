use std::path::PathBuf;

#[tauri::command]
pub async fn sidera_write_report_pdf(
    webview: tauri::Webview,
    path: PathBuf,
    html: String,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if webview.label() != "main" || webview.window().label() != "main" {
            return Err("请从报告库导出 PDF。".into());
        }
        write_windows_pdf(&webview, path, html).await
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (webview, path, html);
        Err("当前平台可通过系统打印保存 PDF。".into())
    }
}

#[cfg(target_os = "windows")]
async fn write_windows_pdf(
    webview: &tauri::Webview,
    path: PathBuf,
    html: String,
) -> Result<(), String> {
    use std::{fs, io::Read, time::Duration};
    use tauri::{
        webview::{NewWindowResponse, PageLoadEvent},
        Manager, Url, WebviewUrl, WebviewWindowBuilder,
    };
    if !path.is_absolute()
        || !path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("pdf"))
    {
        return Err("请选择 PDF 的完整输出路径。".into());
    }
    let report_head = "<!doctype html>\n<html lang=\"zh-CN\">\n<head>";
    let body = html.strip_prefix(report_head).ok_or("报告打印视图格式无效。")?;
    let parent = path.parent().ok_or("报告导出目录无效。")?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let staging = tempfile::Builder::new()
        .prefix("sidera-pdf-")
        .tempdir_in(parent)
        .map_err(|e| e.to_string())?;
    let input = staging.path().join("report.html");
    let output = staging.path().join("report.pdf");
    let policy = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">";
    fs::write(&input, format!("{report_head}\n{policy}{body}")).map_err(|e| e.to_string())?;
    let file_url = Url::from_file_path(&input).map_err(|_| "无法定位报告打印视图。")?;
    let navigation = file_url.clone();
    let ready_url = file_url.clone();
    let pdf_path = output.clone();
    let (done, mut result) = tokio::sync::mpsc::channel(1);
    let label = staging.path().file_name().ok_or("无法创建 PDF 临时目录。")?.to_string_lossy();
    let preview = WebviewWindowBuilder::new(webview.app_handle(), label.as_ref(), WebviewUrl::External(file_url))
        .title("Sidera · PDF 导出")
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .disable_javascript()
        .on_navigation(move |url| *url == navigation || url.as_str() == "about:blank")
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_page_load(move |view, payload| {
            if payload.event() != PageLoadEvent::Finished || payload.url() != &ready_url {
                return;
            }
            let sender = done.clone();
            let pdf_path = pdf_path.clone();
            let started = view.with_webview(move |platform| {
                if let Err(error) = print_loaded_report(&platform, &pdf_path, sender.clone()) {
                    let _ = sender.try_send(Err(error.to_string()));
                }
            });
            if let Err(error) = started {
                let _ = done.try_send(Err(error.to_string()));
            }
        })
        .build().map_err(|e| e.to_string())?;
    let outcome = tokio::time::timeout(Duration::from_secs(120), result.recv()).await;
    let _ = preview.destroy();
    outcome.map_err(|_| "PDF 导出超时，可重试或使用系统打印。")?.ok_or("PDF 导出窗口已关闭。")??;
    let mut header = [0u8; 5];
    fs::File::open(&output).and_then(|mut file| file.read_exact(&mut header)).map_err(|e| e.to_string())?;
    if &header != b"%PDF-" {
        return Err("生成的文件缺少 PDF 标识。".into());
    }
    fs::rename(output, path).map_err(|e| format!("保存 PDF 失败：{e}"))
}

#[cfg(target_os = "windows")]
fn print_loaded_report(
    platform: &tauri::webview::PlatformWebview,
    output: &std::path::Path,
    completed: tokio::sync::mpsc::Sender<Result<(), String>>,
) -> windows_core::Result<()> {
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment6, ICoreWebView2_7},
        PrintToPdfCompletedHandler,
    };
    use windows_core::{HSTRING, Interface};

    let callback = PrintToPdfCompletedHandler::create(Box::new(move |status, success| {
        let result = status.map_err(|e| e.to_string()).and_then(|_| match success {
            true => Ok(()),
            false => Err("WebView2 未完成 PDF 导出。".into()),
        });
        let _ = completed.try_send(result);
        Ok(())
    }));
    // with_webview runs this call on the thread that owns the WebView2 controller.
    unsafe {
        let engine: ICoreWebView2_7 = platform.controller().CoreWebView2()?.cast()?;
        let environment: ICoreWebView2Environment6 = platform.environment().cast()?;
        let settings = environment.CreatePrintSettings()?;
        settings.SetPageWidth(210.0 / 25.4)?;
        settings.SetPageHeight(297.0 / 25.4)?;
        settings.SetShouldPrintHeaderAndFooter(false)?;
        engine.PrintToPdf(&HSTRING::from(output.as_os_str()), &settings, &callback)
    }
}
