// Vỏ cửa sổ cho bản web. Mọi thứ khác viết bằng TypeScript trong src/.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("không mở được ứng dụng");
}
