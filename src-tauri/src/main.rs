// Vỏ cửa sổ cho bản web. Mọi thứ khác viết bằng TypeScript trong src/.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod handover;
#[cfg(feature = "admin")]
mod secret;
mod start;

use tauri::Manager;

/// Windows mở cùng máy với tham số này thì ứng dụng nằm ở khay, không bật cửa sổ.
const HIDDEN: &str = "--an";

/// Tên của mục "mở cùng máy". Của Gantto là tên cũ của phần mềm, giữ nguyên để máy đã bật không bị tắt. Người dùng không thấy tên này.
const RUN_NAME: &str = if cfg!(feature = "admin") { "Gantto Admin" } else { "Quan ly du an" };

fn main() {
    #[cfg(feature = "admin")]
    handover::prepare();
    let app = tauri::Builder::default()
        // Mở lần hai thì hiện lại cửa sổ đang có. Phải đăng ký trước các plugin khác.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::Builder::new().app_name(RUN_NAME).args([HIDDEN]).build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_persisted_scope::init()) // nhớ thư mục sao lưu người dùng đã chọn, phải đứng sau fs
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_opener::init());
    #[cfg(feature = "admin")]
    let app = app.plugin(tauri_plugin_http::init()).invoke_handler(tauri::generate_handler![handover::handover, handover::accept, start::asleep, start::never_started, start::machine, secret::seal_secret, secret::open_secret]);
    #[cfg(not(feature = "admin"))]
    let app = app.manage(handover::Ready::default()).invoke_handler(tauri::generate_handler![
        handover::handover, handover::offer, handover::open_admin, handover::fetch_admin, handover::install_admin,
        start::asleep, start::never_started, start::machine
    ]);
    app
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
