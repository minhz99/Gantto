// Tự lưu file sao lưu đã mã hoá vào một thư mục trên máy, ví dụ thư mục của OneDrive. Chỉ có trong ứng dụng .exe.
// Ứng dụng chỉ đụng được tới đúng thư mục người dùng đã chọn, Tauri chặn mọi chỗ khác.
import { companyOf, packed } from './backup';
import { CLOUD, DESKTOP, type Backend } from './backend';
import { today } from './logic';
import { hold } from './quiet';
import type { Db } from './types';
import { seal } from './vault';

/** Gantto và Gantto Admin có thể cùng lưu vào một thư mục nên mỗi bên một file tạm. */
const TEMP = __EDITION__ === 'admin' ? 'sao-luu-dang-ghi-admin.tmp' : 'sao-luu-dang-ghi.tmp';
const KEY = 'quan-ly-du-an/thu-muc-sao-luu', KEEP = 30, EVERY = 3 * 3_600_000;
interface Folder { dir: string; /** Địa chỉ Supabase của công ty. Máy chuyển sang công ty khác thì phải chọn thư mục khác, kẻo hai công ty ghi đè file của nhau. */ company: string; /** Lần lưu gần nhất, dạng ISO. */ at: string; error: string }

export function folder(): Folder | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Folder | null;
    const company = CLOUD?.url ?? '';
    return DESKTOP && v && typeof v.dir === 'string' && v.dir && (v.company ?? company) === company ? { dir: v.dir, company, at: String(v.at ?? ''), error: String(v.error ?? '') } : null;
  } catch { return null; }
}
const remember = (f: Folder | null) => { if (f) localStorage.setItem(KEY, JSON.stringify(f)); else localStorage.removeItem(KEY); return f; };
export const forgetFolder = () => remember(null);

/** Trả về null khi người dùng bấm huỷ. */
export async function pickFolder(): Promise<Folder | null> {
  const dir = await (await import('@tauri-apps/plugin-dialog')).open({ directory: true, title: 'Thư mục lưu bản sao' });
  return typeof dir === 'string' ? remember({ dir, company: CLOUD?.url ?? '', at: '', error: '' }) : null;
}

export const fileName = (day = today()) => `sao-luu-${day}.qlda`;
/** Giữ 30 ngày gần nhất. Chỉ xoá file do chính phần mềm đặt tên. */
export const extra = (names: string[]) => names.filter(n => /^sao-luu-\d{4}-\d{2}-\d{2}\.qlda$/.test(n)).sort().reverse().slice(KEEP);

export async function sealNow(backend: Backend, db: Db) {
  const key = await backend.backupKey();
  if (!key) throw new Error('Chưa có khoá khôi phục.');
  return seal(packed(db, await backend.backupStaff(), new Date(), companyOf(CLOUD?.url)), key);
}

let last: Promise<unknown> = Promise.resolve();
/** Mỗi lúc một lần ghi, vì bấm lưu đúng lúc phần mềm đang tự lưu thì cả hai cùng dùng một file tạm. */
export function saveToFolder(backend: Backend, db: Db): Promise<Folder | null> {
  const mine = hold(last.then(() => write(backend, db)));
  last = mine;
  return mine;
}
async function write(backend: Backend, db: Db): Promise<Folder | null> {
  const f = folder();
  if (!f) return null;
  try {
    const bytes = await sealNow(backend, db), at = (name: string) => `${f.dir}${f.dir.includes('\\') ? '\\' : '/'}${name}`;
    const fs = await import('@tauri-apps/plugin-fs');
    // Ghi xong hẳn rồi mới đổi tên, để mất điện giữa chừng không làm hỏng bản đang có.
    await fs.writeFile(at(TEMP), bytes);
    await fs.rename(at(TEMP), at(fileName()));
    for (const old of extra((await fs.readDir(f.dir)).filter(x => x.isFile).map(x => x.name))) await fs.remove(at(old));
    return remember({ ...f, at: new Date().toISOString(), error: '' });
  } catch (e) {
    return remember({ ...f, error: e instanceof Error ? e.message : String(e) });
  }
}
/** Lần lưu trước nằm ở tương lai là lúc đó đồng hồ máy chạy sai, nên lưu lại ngay thay vì chờ tới ngày ấy. */
export const isDue = (f: Pick<Folder, 'at'> | null, now = Date.now()) => { const age = f ? now - Date.parse(f.at) : 0; return !!f && !(age >= 0 && age < EVERY); };
