// Khoá giữ trên máy quản trị. Windows mã hoá theo tài khoản Windows đang dùng (src-tauri/src/secret.rs), chép file sang máy khác không mở được.
const vault = async (name: 'seal_secret' | 'open_secret', text: string) => (await import('@tauri-apps/api/core')).invoke<string>(name, { text });
export const seal = (text: string) => vault('seal_secret', text.trim());
/** Rỗng là chưa có, hoặc Windows không mở được. */
export const unseal = async (sealed: string | null) => (sealed && await vault('open_secret', sealed).catch(() => '')) || '';
