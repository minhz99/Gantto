// Vỏ cửa sổ cho bản web. Mọi thứ khác viết bằng TypeScript trong src/.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

/// Windows mở cùng máy với tham số này thì ứng dụng nằm ở khay, không bật cửa sổ.
const HIDDEN: &str = "--an";

fn main() {
    tauri::Builder::default()
        // Mở lần hai thì hiện lại cửa sổ đang có. Phải đăng ký trước các plugin khác.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_notification::init())
        // Tên cũ của phần mềm, giữ nguyên để máy đã bật "mở cùng máy" không bị tắt. Người dùng không thấy tên này.
        .plugin(tauri_plugin_autostart::Builder::new().app_name("Quan ly du an").args([HIDDEN]).build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_persisted_scope::init()) // nhớ thư mục sao lưu người dùng đã chọn, phải đứng sau fs
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if std::env::args().any(|a| a == HIDDEN) {
                if let Some(w) = app.get_webview_window("main") {
                    w.hide()?;
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("không mở được ứng dụng");
}
