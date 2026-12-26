// Phần Hub chạy trên máy lưu hồ sơ: chuyển lịch sử của dự án cũ khỏi database, và trả về khi dự án được sửa lại.
// Không ai phải chờ Hub: máy này tắt thì các việc dưới đây chỉ dồn lại tới khi bật. Không dính tới các trang nghiệp vụ, để nằm riêng trong ứng dụng quản trị được.
import { useSyncExternalStore } from 'react';
import { copyPack, packProject, readCopy, readPack, toArchive, type Archive } from './archive';
import { DESKTOP } from './backend';
import { tauriDisk } from './disk';
import { docs, hubHere } from './docs';
import { folder } from './folder';
import { store, stored } from './personal';
import { backend } from './store';
import type { Db, Project } from './types';

export const AUTO_KEY = 'quan-ly-du-an/tu-luu-tru';
/** Tự lưu trữ khi database gần đầy. Mặc định tắt, chỉ bật khi quản trị đồng ý. */
export const auto = () => stored(AUTO_KEY) === '1';
export const setAuto = (on: boolean) => store(AUTO_KEY, on ? '1' : null);

/** Máy này đang là máy lưu hồ sơ, đã được database xác nhận. */
export function active() {
  const h = hubHere(), s = docs()?.get();
  return h && s && !s.lost && s.docs?.hub?.device === h.device ? h : null;
}

let running = false;
const listeners = new Set<() => void>();
const show = (on: boolean) => { running = on; listeners.forEach(f => f()); };
export const useWorking = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => running);

export interface Failed { name: string; error: string }
const say = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** Mỗi lúc một việc. Trả về những dự án không làm được, các dự án khác vẫn làm tiếp. */
async function work(db: Db, pick: () => Promise<Project[]>): Promise<Failed[]> {
  const h = active(), out: Failed[] = [];
  if (!h || running) return out;
  show(true);
  try {
    const [api, disk] = await Promise.all([backend, tauriDisk()]), names = new Map(db.projects.map(p => [p.id, p.company]));
    const each = async (project: string, job: () => Promise<unknown>) => { try { await job(); } catch (e) { out.push({ name: names.get(project) ?? project, error: say(e) }); } };
    const mine = async (state: Archive['state']) => (await api.archives()).list.filter(a => a.here && a.state === state);
    for (const a of await mine('mo')) await each(a.project, async () => api.archiveOpen(a.project, await readPack(disk, a.path, a.sha)));
    for (const p of await pick()) await each(p.id, () => packProject(disk, h, api, p));
    // Lịch sử chỉ rời khỏi Supabase khi gói vừa đúng trên máy này, vừa có bản sao trong thư mục sao lưu.
    const waiting = await mine('giu'), dir = folder()?.dir, key = waiting.length ? await api.backupKey() : null;
    if (dir && key) for (const a of waiting) await each(a.project, async () => { await copyPack(disk, dir, a.id, await readPack(disk, a.path, a.sha), key); await api.archiveTrim(h.device, a.project, a.sha); });
    return out;
  } finally { show(false); }
}

/** Việc định kỳ: trả lịch sử cho dự án vừa được sửa lại, làm nốt việc dở, và tự lưu trữ nếu đã bật. */
export const tend = (db: Db) => (DESKTOP ? work(db, async () => {
  if (!auto() || !folder()) return [];
  const api = await backend, [use, all] = await Promise.all([api.storageUse(), api.archives()]);
  return toArchive(db, all, use);
}) : Promise.resolve([]));

export async function archive(list: Project[], db: Db): Promise<Failed[]> {
  if (__DEMO__) { const api = await backend; for (const p of list) await api.archiveStart('', p.id); return []; }
  if (running) throw new Error('Đang xử lý, đợi một lát rồi thử lại.');
  if (!active()) throw new Error('Máy này không phải máy lưu hồ sơ.');
  if (!folder()) throw new Error('Chọn thư mục sao lưu trước.');
  if (!(await (await backend).backupKey())) throw new Error('Chưa có khoá khôi phục.');
  return work(db, async () => list);
}

/** Lấy lại lịch sử của một dự án. `from.secret`: gói trên máy đã mất, đọc bản sao bằng khoá khôi phục. `from.drop`: bỏ hẳn lịch sử cũ. */
export async function bringBack(a: Archive, from: { secret?: string; drop?: boolean } = {}): Promise<void> {
  const api = await backend;
  if (__DEMO__ || from.drop || a.state === 'dang' || a.state === 'giu') return api.archiveOpen(a.project, null);
  const disk = await tauriDisk(), dir = folder()?.dir;
  if (from.secret === undefined) return api.archiveOpen(a.project, await readPack(disk, a.path, a.sha));
  if (!dir) throw new Error('Chọn thư mục sao lưu trước.');
  return api.archiveOpen(a.project, await readCopy(disk, dir, a.id, from.secret));
}
