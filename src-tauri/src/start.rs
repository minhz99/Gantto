// Những câu hỏi giao diện không tự trả lời được: Supabase có đang tạm dừng không, máy này tên gì, và đã từng đặt mở cùng Windows chưa.
use std::time::Duration;

/// Dự án đang tạm dừng thì Supabase trả mã 540. Trình duyệt nhúng có thể giấu mã này vì CORS.
#[tauri::command]
pub async fn asleep(project: String) -> bool {
    if project.len() != 20 || !project.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()) {
        return false;
    }
    status(&format!("https://{project}.supabase.co/rest/v1/")).await == Some(540)
}
async fn status(url: &str) -> Option<u16> {
    let _ = rustls::crypto::ring::default_provider().install_default(); // đã có thì thôi
    let client = reqwest::Client::builder().timeout(Duration::from_secs(15)).build().ok()?;
    Some(client.get(url).send().await.ok()?.status().as_u16())
}

/// Tên máy trong Windows, để quản trị biết tài khoản đang mở ở máy nào.
#[tauri::command]
pub fn machine() -> String {
    std::env::var("COMPUTERNAME").unwrap_or_default()
}

/// Windows còn giữ dấu ở StartupApproved sau khi người dùng tắt, dù tắt trong ứng dụng hay trong Task Manager.
/// Không đọc được thì coi như đã từng đặt, để không bật lại thứ người ta đã tắt.
#[tauri::command]
pub fn never_started() -> bool {
    #[cfg(windows)]
    {
        const NOT_FOUND: i32 = 0x80070002_u32 as i32;
        // Phần mềm chạy bằng quyền quản trị Windows thì mục này nằm ở phần chung của máy.
        return [windows_registry::CURRENT_USER, windows_registry::LOCAL_MACHINE].iter().all(|root| {
            ["Run", r"Explorer\StartupApproved\Run"].iter().all(|k| {
                let found = root.open(format!(r"Software\Microsoft\Windows\CurrentVersion\{k}")).and_then(|key| key.get_value(crate::RUN_NAME));
                matches!(found, Err(e) if e.code().0 == NOT_FOUND)
            })
        });
    }
    #[cfg(not(windows))]
    false
}
