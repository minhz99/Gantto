// Chuyển máy quản trị từ Gantto sang Gantto Admin. Hai ứng dụng có chỗ lưu riêng, nên trao đổi qua ba file trong thư mục của Gantto:
//   ban-giao.json     Gantto ghi: cài đặt trên máy và phiên đăng nhập, để Gantto Admin nhận rồi xoá.
//   da-ban-giao.json  Gantto Admin ghi: đã nhận phiên nào, để Gantto không dùng lại phiên đó.
//   gantto-admin.txt  Gantto Admin ghi mỗi lần mở: đang cài ở đâu.
// Nội dung hai file .json do src/handover.ts lo.
use std::{fs, path::PathBuf};

fn shared(file: &str) -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("vn.quanlyduan.app").join(file))
}
fn read(file: &str) -> Option<String> {
    fs::read_to_string(shared(file)?).ok()
}
/// Ghi ra file tạm rồi đổi tên, để bên kia không bao giờ đọc phải file dở.
fn write(file: &str, text: &str) -> Result<(), String> {
    let path = shared(file).ok_or("Không thấy thư mục dữ liệu")?;
    let temp = path.with_extension("tmp");
    fs::create_dir_all(path.parent().unwrap()).and_then(|_| fs::write(&temp, text)).and_then(|_| fs::rename(&temp, &path)).map_err(|e| e.to_string())
}
/// Gantto Admin còn trên máy thì trả về chỗ cài.
#[cfg_attr(feature = "admin", allow(dead_code))]
fn admin_exe() -> Option<PathBuf> {
    Some(PathBuf::from(read("gantto-admin.txt")?)).filter(|p| p.is_file())
}

#[tauri::command]
pub fn handover() -> serde_json::Value {
    serde_json::json!({ "admin": admin_exe().is_some(), "offer": read("ban-giao.json"), "taken": read("da-ban-giao.json") })
}

#[cfg(feature = "admin")]
pub use admin::*;
#[cfg(feature = "admin")]
mod admin {
    use super::*;

    /// Chạy trước khi Tauri khởi động: quyền vào thư mục hồ sơ và thư mục sao lưu người dùng đã chọn được nạp ngay lúc đó.
    pub fn prepare() {
        if let Some(exe) = std::env::current_exe().ok().and_then(|p| p.to_str().map(String::from)) {
            let _ = write("gantto-admin.txt", &exe);
        }
        if read("ban-giao.json").is_none() {
            return;
        }
        if let Some(home) = std::env::var_os("APPDATA").map(PathBuf::from) {
            let (from, to) = (home.join("vn.quanlyduan.app").join(".persisted-scope"), home.join("vn.quanlyduan.admin"));
            if from.is_file() && !to.join(".persisted-scope").exists() {
                let _ = fs::create_dir_all(&to).and_then(|_| fs::copy(&from, to.join(".persisted-scope")));
            }
        }
    }

    #[tauri::command]
    pub fn accept(text: String) -> Result<(), String> {
        write("da-ban-giao.json", &text)?;
        shared("ban-giao.json").map_or(Ok(()), |p| if p.exists() { fs::remove_file(p).map_err(|e| e.to_string()) } else { Ok(()) })
    }
}

#[cfg(not(feature = "admin"))]
pub use staff::*;
#[cfg(not(feature = "admin"))]
mod staff {
    use super::*;
    use std::sync::Mutex;
    use tauri::{ipc::Channel, AppHandle, State};
    use tauri_plugin_updater::{Update, UpdaterExt};

    /// Bộ cài Gantto Admin đã tải và đã kiểm chữ ký.
    #[derive(Default)]
    pub struct Ready(Mutex<Option<(Update, Vec<u8>)>>);

    #[tauri::command]
    pub fn offer(text: String) -> Result<(), String> {
        write("ban-giao.json", &text)
    }

    #[tauri::command]
    pub fn open_admin() -> Result<(), String> {
        let exe = admin_exe().ok_or("Không thấy Gantto Admin trên máy này")?;
        std::process::Command::new(exe).spawn().map(|_| ()).map_err(|e| e.to_string())
    }

    /// Tải từ cùng nơi, cùng khoá ký với bản cập nhật. Tên 'admin' và 'admin-du-phong' do scripts/release.mjs ghi.
    #[tauri::command]
    pub async fn fetch_admin(app: AppHandle, ready: State<'_, Ready>, on: Channel<f64>) -> Result<(), String> {
        let mut first = String::new();
        for target in ["admin", "admin-du-phong"] {
            match fetch(&app, target, &on).await {
                Ok(got) => {
                    *ready.0.lock().unwrap() = Some(got);
                    return Ok(());
                }
                Err(e) if first.is_empty() => first = e,
                Err(_) => {}
            }
        }
        Err(first)
    }
    async fn fetch(app: &AppHandle, target: &str, on: &Channel<f64>) -> Result<(Update, Vec<u8>), String> {
        // Bản cùng số với Gantto đang chạy cũng được, bản cũ hơn thì không.
        let updater = app.updater_builder().target(target).version_comparator(|now, r| r.version >= now).build().map_err(|e| e.to_string())?;
        let update = updater.check().await.map_err(|e| e.to_string())?.ok_or("Chưa có Gantto Admin cho bản này")?;
        let mut got = 0;
        let bytes = update
            .download(
                |n, total| {
                    got += n;
                    let _ = on.send(total.map_or(0.0, |t| got as f64 / t as f64));
                },
                || {},
            )
            .await
            .map_err(|e| e.to_string())?;
        Ok((update, bytes))
    }

    /// Chạy bộ cài. Thành công thì Gantto đóng tại đây, bộ cài mở Gantto Admin lên.
    #[tauri::command]
    pub fn install_admin(ready: State<'_, Ready>) -> Result<(), String> {
        let (update, bytes) = ready.0.lock().unwrap().take().ok_or("Chưa tải xong Gantto Admin")?;
        update.install(bytes).map_err(|e| e.to_string())
    }
}
