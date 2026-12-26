// Khoá Cloudflare của công ty nằm trên máy quản trị. Windows mã hoá bằng DPAPI theo tài khoản Windows đang đăng nhập, nên file bị chép đi thì không mở được.

#[tauri::command]
pub fn seal_secret(text: String) -> Result<String, String> {
    protect(text.as_bytes(), true).map(|b| b.iter().map(|x| format!("{x:02x}")).collect())
}

#[tauri::command]
pub fn open_secret(text: String) -> Result<String, String> {
    if !text.is_ascii() || text.len() % 2 != 0 {
        return Err("Khoá đã lưu bị hỏng.".into());
    }
    let sealed = (0..text.len()).step_by(2).map(|i| u8::from_str_radix(&text[i..i + 2], 16)).collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    String::from_utf8(protect(&sealed, false)?).map_err(|e| e.to_string())
}

#[cfg(windows)]
fn protect(data: &[u8], seal: bool) -> Result<Vec<u8>, String> {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::{
        Foundation::LocalFree,
        Security::Cryptography::{CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB},
    };
    let input = CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 };
    let mut output = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
    // SAFETY: Windows chỉ đọc `input`, và cấp vùng nhớ cho `output`, vùng đó được chép ra rồi trả lại ngay.
    unsafe {
        let ok = if seal {
            CryptProtectData(&input, null(), null(), null(), null(), CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        } else {
            CryptUnprotectData(&input, null_mut(), null(), null(), null(), CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        };
        if ok == 0 || output.pbData.is_null() {
            return Err("Windows không mở được khoá đã lưu.".into());
        }
        let out = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(output.pbData.cast());
        Ok(out)
    }
}
#[cfg(not(windows))]
fn protect(_: &[u8], _: bool) -> Result<Vec<u8>, String> {
    Err("Chỉ dùng được trên Windows.".into())
}

#[cfg(all(test, windows))]
mod tests {
    #[test]
    fn round_trip() {
        let sealed = super::seal_secret("khoa-mau".into()).unwrap();
        assert!(!sealed.contains("khoa"));
        assert_eq!(super::open_secret(sealed).unwrap(), "khoa-mau");
        assert!(super::open_secret("00ff".into()).is_err());
    }
}
