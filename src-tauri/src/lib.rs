use std::time::Duration;

const AA_ENDPOINT: &str = "https://artificialanalysis.ai/api/v2/language/models/free";

/// 代理请求 Artificial Analysis 接口，绕开浏览器的跨域限制
#[tauri::command]
async fn fetch_aa_leaderboard(api_key: String) -> Result<serde_json::Value, String> {
    if api_key.trim().is_empty() {
        return Err("未提供 AA API Key".into());
    }
    let client = reqwest::Client::builder()
        .user_agent("LLM-Price-Radar/0.1")
        .timeout(Duration::from_secs(25))
        .build()
        .map_err(|err| err.to_string())?;

    let response = client
        .get(AA_ENDPOINT)
        .header("x-api-key", api_key.trim())
        .header("accept", "application/json")
        .send()
        .await
        .map_err(|err| err.to_string())?;

    if !response.status().is_success() {
        return Err(format!("AA 接口返回 HTTP {}", response.status()));
    }

    response
        .json::<serde_json::Value>()
        .await
        .map_err(|err| err.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![fetch_aa_leaderboard])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
