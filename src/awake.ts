// Giữ cho dự án Supabase miễn phí không bị tạm dừng, và nhận ra khi nó đã bị tạm dừng.
import { refOf } from './connection';

/** Mã Supabase trả về khi dự án đang tạm dừng. */
const PAUSED = 540;
export const ASLEEP = 'Supabase đang tạm dừng.';

let seen = false;
/** Thư viện Supabase coi mã 540 là phiên đăng nhập hỏng và xoá phiên, nên đổi sang 503 là mã tạm thời. */
export const patient = (send: typeof fetch): typeof fetch => async (...a) => {
  let r: Response;
  try { r = await send(...a); } catch (e) { seen = false; throw e; }
  seen = r.status === PAUSED;
  return seen ? new Response(JSON.stringify({ message: ASLEEP }), { status: 503, headers: { 'Content-Type': 'application/json' } }) : r;
};

/** Trình duyệt có thể giấu mã lỗi vì CORS, nên ứng dụng .exe hỏi lại bằng Rust (src-tauri/src/start.rs). */
export async function isAsleep(url: string, desktop: boolean): Promise<boolean> {
  if (seen || !desktop || !refOf(url)) return seen;
  try { return await (await import('@tauri-apps/api/core')).invoke<boolean>('asleep', { project: refOf(url) }); } catch { return false; }
}

const KEY = 'quan-ly-du-an/nhip';
/** Nhớ cả ở đây, vì bộ nhớ của trình duyệt có thể đầy hoặc bị chặn. */
let wrote = '';
/** Mỗi máy ghi vào database một lần mỗi ngày: chỉ đọc thì chưa chắc Supabase coi là đang dùng. Hỏng thì lần hỏi sau ghi lại. */
export async function beat(url: string, day: string, write: () => Promise<void>, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  const mark = `${refOf(url)} ${day}`;
  if (wrote === mark) return;
  try { if (store.getItem(KEY) === mark) return; } catch { /* bị chặn thì coi như chưa ghi */ }
  await write();
  wrote = mark;
  store.setItem(KEY, mark);
}
