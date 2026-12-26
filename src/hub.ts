// Phần Hub chạy trên máy lưu hồ sơ: sao lưu đầy đủ (dữ liệu và file hồ sơ) vào một thư mục, và đưa hồ sơ trở lại từ đó.
// Không dính tới giao diện và các trang nghiệp vụ, để sau này chuyển sang ứng dụng quản trị được.
import { useSyncExternalStore } from 'react';
import { CLOUD, DESKTOP } from './backend';
import { inside, tauriDisk } from './disk';
import { docs, hubHere, pick } from './docs';
import { returnFiles, saveFiles, type Progress, type Returned } from './filebackup';
import { isDue, saveInto } from './folder';
import { store, stored } from './personal';
import { backend } from './store';
import type { Db } from './types';

const KEY = 'quan-ly-du-an/sao-luu-ho-so';
export interface Target {
  dir: string; /** Địa chỉ Supabase của công ty, như Folder trong folder.ts. */ company: string;
  /** Lần xong gần nhất, dạng ISO. */ at: string; error: string;
  /** Số file có bản sao, và tên những file không còn ở chỗ cũ. */ safe: number; missing: string[];
}
export function target(): Target | null {
  try {
    const v = JSON.parse(stored(KEY) ?? 'null') as Target | null;
    return v && typeof v.dir === 'string' && v.dir && v.company === (CLOUD?.url ?? '') ? { dir: v.dir, company: v.company, at: String(v.at ?? ''), error: String(v.error ?? ''), safe: Number(v.safe) || 0, missing: Array.isArray(v.missing) ? v.missing.map(String) : [] } : null;
  } catch { return null; }
}
export const TARGET_KEY = KEY;
const remember = (t: Target | null) => store(KEY, t && JSON.stringify(t));

/** Máy này đang là máy lưu hồ sơ, đã được database xác nhận. */
export function active() {
  const h = hubHere(), s = docs()?.get();
  return h && s && !s.lost && s.docs?.hub?.device === h.device ? h : null;
}

let running: Progress | null = null, halt = false;
const listeners = new Set<() => void>();
const show = (p: Progress | null) => { running = p; listeners.forEach(f => f()); };
export const useProgress = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => running);

/** Trả về false khi người dùng bấm huỷ. */
export async function chooseTarget(): Promise<boolean> {
  const [dir] = await pick(true, 'Thư mục sao lưu');
  if (!dir) return false;
  const h = hubHere();
  if (h && (inside(dir, h.dir) || inside(h.dir, dir))) throw new Error('Chọn thư mục nằm ngoài kho hồ sơ.');
  remember({ dir, company: CLOUD?.url ?? '', at: '', error: '', safe: 0, missing: [] });
  return true;
}
export const forgetTarget = () => { halt = true; remember(null); };

/** Lưu dữ liệu trước vì nhỏ và quan trọng nhất, rồi tới những file chưa có bản sao. Không bao giờ ném lỗi, lỗi nằm trong Target. */
export async function backUp(db: Db): Promise<void> {
  const t = target(), h = __DEMO__ ? { dir: '' } : active();
  if (!t || !h || running) return;
  halt = false;
  show({ done: 0, total: 0, name: '' });
  try {
    if (__DEMO__) {
      for (let i = 0; i <= 20; i++) { show({ done: i * 28e6, total: 560e6, name: 'Hồ sơ hoàn thành.zip' }); await new Promise(r => setTimeout(r, 120)); }
      return remember({ ...t, at: new Date().toISOString(), safe: 2 });
    }
    const [api, disk] = await Promise.all([backend, tauriDisk()]), key = await api.backupKey();
    if (!key) throw new Error('Chưa có khoá khôi phục. Tạo khoá trong phần Sao lưu.');
    await saveInto(t.dir, api, db);
    const { list } = await api.docs(), names = new Map(db.projects.map(p => [p.id, p.company]));
    const r = await saveFiles({ disk, dir: t.dir, docs: list, key, company: p => names.get(p) ?? 'Dự án đã xoá', on: show, stop: () => halt });
    if (!halt) remember({ ...t, at: new Date().toISOString(), error: '', safe: r.safe, missing: r.missing });
  } catch (e) {
    if (!halt) remember({ ...t, error: e instanceof Error ? e.message : String(e) });
  } finally { show(null); }
}
export const backupDue = () => (DESKTOP && !!active() && isDue(target()));

/** Đưa hồ sơ từ thư mục sao lưu về kho của máy này. */
export async function bringBack(dir: string, secret: string): Promise<Returned> {
  if (running) throw new Error('Đang sao lưu, đợi xong rồi khôi phục.');
  const h = active();
  if (!h) throw new Error('Máy này không phải máy lưu hồ sơ.');
  show({ done: 0, total: 0, name: '' });
  try { return await returnFiles({ disk: await tauriDisk(), dir, secret, hub: h, api: await backend, on: show }); } finally { show(null); void docs()?.refresh(); }
}
