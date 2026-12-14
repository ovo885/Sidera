use std::time::Duration;
use reqwest::{Client, Url};

// The WebView's public-source search uses these read-only endpoints. Institutional sessions stay in their own connector.
#[tauri::command]
pub async fn sidera_fetch_academic_record(url: String) -> Result<String, String> {
    let mut endpoint = Url::parse(&url).map_err(|_| "学术来源地址无效。".to_owned())?;
    let openalex = endpoint.host_str() == Some("api.openalex.org")
        && (matches!(endpoint.path(), "/works" | "/authors" | "/sources") || endpoint.path().starts_with("/works/"));
    let arxiv = endpoint.host_str() == Some("export.arxiv.org") && endpoint.path() == "/api/query";
    if !(openalex || arxiv) || endpoint.scheme() != "https" || endpoint.port().is_some()
        || !endpoint.username().is_empty() || endpoint.password().is_some() || endpoint.fragment().is_some()
        || endpoint.query_pairs().any(|(key, _)| !matches!(key.as_ref(), "search" | "filter" | "sort" | "per_page"
            | "search_query" | "start" | "max_results" | "sortBy" | "sortOrder")) {
        return Err("仅支持已配置的开放学术检索接口。".into());
    }
    if openalex {
        if let Ok(key) = std::env::var("OPENALEX_API_KEY") {
            if !key.trim().is_empty() { endpoint.query_pairs_mut().append_pair("api_key", key.trim()); }
        }
    }
    let client = Client::builder().timeout(Duration::from_secs(35))
        .redirect(reqwest::redirect::Policy::none()).user_agent("Sidera research desktop")
        .build().map_err(|_| "无法初始化开放来源连接。".to_string())?;
    let mut response = client.get(endpoint).send().await.map_err(|error| {
        if error.is_timeout() { "开放来源响应超时，请稍后重试。" } else { "连接开放来源失败，请检查网络。" }.to_string()
    })?;
    if !response.status().is_success() {
        return Err(format!("{} 返回 HTTP {}。{}", if openalex { "OpenAlex" } else { "arXiv" },
            response.status().as_u16(), match response.status().as_u16() {
                401 | 403 if openalex => "如需 API 密钥，请配置 OPENALEX_API_KEY 后重新启动应用。",
                429 => "来源暂时限制请求频率，请稍后重试。",
                _ => "请核对检索条件或稍后重试。",
            }));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "学术来源响应未完整读取。".to_owned())? {
        if bytes.len() + chunk.len() > 8 * 1024 * 1024 { return Err("结果过大，请缩小检索范围。".into()); }
        bytes.extend_from_slice(&chunk);
    }
    String::from_utf8(bytes).map_err(|_| "开放来源响应格式无效。".into())
}
