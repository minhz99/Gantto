// Phần Hub chạy trên máy lưu hồ sơ: sao lưu đầy đủ (dữ liệu và file hồ sơ) vào một thư mục, và đưa hồ sơ trở lại từ đó.
// Không dính tới giao diện và các trang nghiệp vụ, để sau này chuyển sang ứng dụng quản trị được.
import { useSyncExternalStore } from 'react';
import { packProject, readPack, toArchive, type Archive, type Archives } from './archive';
import { CLOUD, DESKTOP } from './backend';
import { inside, tauriDisk } from './disk';
import { docs, hubHere, pick } from './docs';
import { returnFiles, saveFiles, type Item, type Progress, type Returned } from './filebackup';
import { isDue, saveInto } from './folder';
import { store, stored } from './personal';
import { backend } from './store';
import type { Db, Project } from './types';

const KEY = 'quan-ly-du-an/sao-luu-ho-so';
export interface Target {
  dir: string; /** Địa chỉ Supabase của công ty, như Folder trong folder.ts. */ company: string;
  /** Lần xong gần nhất, dạng ISO. */ at: string; error: string;
  /** Số file có bản sao, và tên những file không còn ở chỗ cũ. */ safe: number; missing: string[];
  /** Tự lưu trữ dự án cũ khi database gần đầy. Chỉ bật khi quản trị đồng ý. */ auto: boolean;
}
export function target(): Target | null {
  try {
    const v = JSON.parse(stored(KEY) ?? 'null') as Target | null;
    return v && typeof v.dir === 'string' && v.dir && v.company === (CLOUD?.url ?? '') ? { dir: v.dir, company: v.company, at: String(v.at ?? ''), error: String(v.error ?? ''), safe: Number(v.safe) || 0, missing: Array.isArray(v.missing) ? v.missing.map(String) : [], auto: v.auto === true } : null;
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
  remember({ dir, company: CLOUD?.url ?? '', at: '', error: '', safe: 0, missing: [], auto: target()?.auto ?? false });
  return true;
}
export function setAuto(auto: boolean) { const t = target(); if (t) remember({ ...t, auto }); }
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
    const { list } = await api.docs(), names = new Map(db.projects.map(p => [p.id, p.company])), packs = (await api.archives()).list.filter(a => a.here && a.state !== 'dang');
    const items: Item[] = packs.map(a => ({ id: a.id, project: a.project, kind: 'luu', name: `${names.get(a.project) ?? a.project}, gói lưu trữ`, size: a.size, ready: true, who: '', at: a.at, path: a.path, sha: a.sha, rows: a.rows }));
    const r = await saveFiles({ disk, dir: t.dir, docs: [...items, ...list], key, company: p => names.get(p) ?? 'Dự án đã xoá', on: show, stop: () => halt });
    // Lịch sử chỉ rời khỏi Supabase khi gói vừa đúng trên máy này, vừa có bản sao trong thư mục sao lưu.
    // Một gói không chuyển được thì lịch sử của nó cứ nằm lại, việc sao lưu vẫn tính là xong.
    let error = '';
    if ('device' in h) for (const a of packs) if (!halt && a.state === 'giu' && r.ids.includes(a.id)) {
      try { await readPack(disk, a.path, a.sha); await api.archiveTrim(h.device, a.project, a.sha); } catch (e) { error = `${names.get(a.project) ?? a.project}: ${e instanceof Error ? e.message : String(e)}`; }
    }
    if (!halt) remember({ ...t, at: new Date().toISOString(), error, safe: r.safe, missing: r.missing });
  } catch (e) {
    if (!halt) remember({ ...t, error: e instanceof Error ? e.message : String(e) });
  } finally { show(null); }
}
export const backupDue = () => (DESKTOP && !!active() && isDue(target()));

/** Việc định kỳ của Hub: sao lưu, rồi lưu trữ dự án cũ nếu đã bật và database gần đầy. */
export async function tend(db: Db): Promise<void> {
  await backUp(db);
  const t = target();
  if (__DEMO__ || !t?.auto || t.error || !active()) return;
  try {
    const api = await backend, [use, all] = await Promise.all([api.storageUse(), api.archives()]), list = toArchive(db, all, use);
    const [bad] = list.length ? await archive(list, db) : [], after = target();
    if (bad && after) remember({ ...after, error: `${bad.name}: ${bad.error}` });
  } catch (e) { const after = target(); if (after) remember({ ...after, error: e instanceof Error ? e.message : String(e) }); }
}

/** Đưa hồ sơ từ thư mục sao lưu về kho của máy này. */
export async function bringBack(dir: string, secret: string): Promise<Returned> {
  if (running) throw new Error('Đang sao lưu, đợi xong rồi khôi phục.');
  const h = active();
  if (!h) throw new Error('Máy này không phải máy lưu hồ sơ.');
  show({ done: 0, total: 0, name: '' });
  try { return await returnFiles({ disk: await tauriDisk(), dir, secret, hub: h, api: await backend, on: show }); } finally { show(null); void docs()?.refresh(); }
}

/** Đóng gói các dự án đã chọn rồi sao lưu ngay, để lịch sử của chúng được chuyển hẳn khỏi Supabase. Trả về những dự án không làm được. */
export async function archive(list: Project[], db: Db): Promise<{ name: string; error: string }[]> {
  if (running) throw new Error('Đang sao lưu, đợi xong rồi lưu trữ.');
  const api = await backend, failed: { name: string; error: string }[] = [];
  if (__DEMO__) { for (const p of list) await api.archiveStart('', p.id); return failed; }
  const h = active(), disk = await tauriDisk();
  if (!h) throw new Error('Máy này không phải máy lưu hồ sơ.');
  if (!target()) throw new Error('Chọn thư mục sao lưu trước.');
  show({ done: 0, total: list.length, name: '' });
  try {
    for (const [i, p] of list.entries()) {
      show({ done: i, total: list.length, name: p.company });
      // Hỏng thì mở khoá lại ngay, dự án trở về như chưa làm gì.
      try { await packProject(disk, h, api, p); } catch (e) {
        failed.push({ name: p.company, error: e instanceof Error ? e.message : String(e) });
        await cancelHalf(api, p.id);
      }
    }
  } finally { show(null); }
  if (failed.length < list.length) await backUp(db);
  return failed;
}
async function cancelHalf(api: { archives(): Promise<Archives>; archiveOpen(p: string, body: null): Promise<void> }, project: string) {
  try { if ((await api.archives()).list.some(a => a.project === project && a.state === 'dang')) await api.archiveOpen(project, null); } catch { /* mất mạng: trang Lưu trữ còn hiện dự án này để mở lại bằng tay */ }
}

/** Mở lại dự án đã lưu trữ. `drop`: bỏ lịch sử cũ, khi gói không còn ở đâu cả. */
export async function reopen(a: Archive, drop: boolean): Promise<void> {
  const api = await backend;
  await api.archiveOpen(a.project, a.state !== 'xong' || drop || __DEMO__ ? null : await readPack(await tauriDisk(), a.path, a.sha));
}
