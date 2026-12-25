// Vỏ cửa sổ cho bản web. Mọi thứ khác viết bằng TypeScript trong src/.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, ResourceId, Url, Webview};
use tauri_plugin_updater::UpdaterExt;

/// Hỏi bản mới ở kho của đúng công ty đang dùng. Phải viết ở đây vì giao diện không được tự đổi địa chỉ cập nhật.
/// File tải về vẫn phải khớp chữ ký trong tauri.conf.json thì mới cài được.
#[tauri::command]
async fn find_update(webview: Webview, url: Url, headers: Vec<(String, String)>) -> Result<Option<ResourceId>, String> {
    if url.scheme() != "https" || !url.host_str().is_some_and(|h| h.ends_with(".supabase.co")) {
        return Err("Địa chỉ cập nhật không hợp lệ.".into());
    }
    let fail = |e: tauri_plugin_updater::Error| e.to_string();
    let mut builder = webview.updater_builder().endpoints(vec![url]).map_err(fail)?;
    for (k, v) in headers {
        builder = builder.header(k, v).map_err(fail)?;
    }
    let update = builder.build().map_err(fail)?.check().await.map_err(fail)?;
    Ok(update.map(|u| webview.resources_table().add(u)))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![find_update])
        .run(tauri::generate_context!())
        .expect("không mở được ứng dụng");
}
