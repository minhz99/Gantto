// Tự lưu file sao lưu đã mã hoá vào một thư mục trên máy, ví dụ thư mục của OneDrive. Chỉ có trong ứng dụng .exe.
// Ứng dụng chỉ đụng được tới đúng thư mục người dùng đã chọn, Tauri chặn mọi chỗ khác.
import { packed } from './backup';
import { CLOUD, DESKTOP, type Backend } from './backend';
import { today } from './logic';
import type { Db } from './types';
import { seal } from './vault';

const KEY = 'quan-ly-du-an/thu-muc-sao-luu', KEEP = 30, EVERY = 3 * 3_600_000;
export interface Folder { dir: string; /** Địa chỉ Supabase của công ty. Máy chuyển sang công ty khác thì phải chọn thư mục khác, kẻo hai công ty ghi đè file của nhau. */ company: string; /** Lần lưu gần nhất, dạng ISO. */ at: string; error: string }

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
  return seal(packed(db, await backend.backupStaff()), key);
}

let last: Promise<unknown> = Promise.resolve();
/** Mỗi lúc một lần ghi, vì bấm lưu đúng lúc phần mềm đang tự lưu thì cả hai cùng dùng một file tạm. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = last.then(job);
  last = mine.catch(() => {});
  return mine;
}
export const saveToFolder = (backend: Backend, db: Db) => inTurn(() => write(backend, db));
/** Ghi bản sao của ngày hôm nay vào thư mục và bỏ những bản quá cũ. Phần sao lưu hồ sơ cũng dùng, xem hub.ts. */
export const saveInto = (dir: string, backend: Backend, db: Db) => inTurn(() => writeInto(dir, backend, db));
async function writeInto(dir: string, backend: Backend, db: Db) {
  const bytes = await sealNow(backend, db), at = (name: string) => `${dir}${dir.includes('\\') ? '\\' : '/'}${name}`;
  const fs = await import('@tauri-apps/plugin-fs');
  // Ghi xong hẳn rồi mới đổi tên, để mất điện giữa chừng không làm hỏng bản đang có.
  await fs.writeFile(at('sao-luu-dang-ghi.tmp'), bytes);
  await fs.rename(at('sao-luu-dang-ghi.tmp'), at(fileName()));
  for (const old of extra((await fs.readDir(dir)).filter(x => x.isFile).map(x => x.name))) await fs.remove(at(old));
}
async function write(backend: Backend, db: Db): Promise<Folder | null> {
  const f = folder();
  if (!f) return null;
  try {
    await writeInto(f.dir, backend, db);
    return remember({ ...f, at: new Date().toISOString(), error: '' });
  } catch (e) {
    return remember({ ...f, error: e instanceof Error ? e.message : String(e) });
  }
}
export const isDue = (f: { at: string } | null, now = Date.now()) => !!f && !(now - Date.parse(f.at) < EVERY);
