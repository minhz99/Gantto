// Máy này là máy nào, để tài khoản quản trị chỉ mở trên một máy.
import { DESKTOP } from './backend';

const KEY = 'quan-ly-du-an/may';
/** Mã riêng của máy, tạo một lần. Đóng phần mềm hay đăng nhập lại vẫn là máy đó. */
function id(): string {
  const had = localStorage.getItem(KEY);
  if (had) return had;
  const made = crypto.randomUUID();
  localStorage.setItem(KEY, made);
  return made;
}
export async function machine(): Promise<{ device: string; name: string }> {
  const name = DESKTOP ? await (await import('@tauri-apps/api/core')).invoke<string>('machine').catch(() => '') : '';
  return { device: id(), name: name || 'Máy khác' };
}
