// Nối phần chuyển hồ sơ (transfer.ts) với tài khoản đang đăng nhập, với Tauri và với giao diện.
import { useEffect, useSyncExternalStore } from 'react';
import type { User } from './access';
import { DESKTOP } from './backend';
import { setBackground, setOpensWithWindows } from './desktop';
import { tauriDisk } from './disk';
import { store, stored, storedAll } from './personal';
import { watchBusy } from './quiet';
import { backend, filesHeard, tell } from './store';
import { transfers, type Shown, type Transfers } from './transfer';

/** Trang Hồ sơ chỉ có trong ứng dụng .exe, và trong bản xem thử với file giả. */
export const HAS_DOCS = DESKTOP || __DEMO__;

const HUB = 'quan-ly-du-an/may-luu-ho-so';
/** Máy này là máy lưu hồ sơ, `dir` là thư mục chứa. */
interface Here { device: string; dir: string }
export function hubHere(): Here | null {
  try {
    const v = JSON.parse(stored(HUB) ?? 'null') as Here | null;
    return v && typeof v.device === 'string' && typeof v.dir === 'string' && v.dir ? v : null;
  } catch { return null; }
}

const EMPTY: Shown = { docs: null, error: '', jobs: [], live: {}, hubError: '', lost: false };
export type Engine = Pick<Transfers, 'get' | 'busy' | 'subscribe' | 'refresh' | 'submit' | 'fetchDoc' | 'cancel' | 'attach' | 'drop' | 'now' | 'clearHubError'>;
let engine: Engine | null = null;
watchBusy(() => engine?.busy() ?? false);
const listeners = new Set<() => void>();
let unhook = () => {}, wake = () => {};
const use = (e: Engine | null, onWatch = () => {}) => { unhook(); engine = e; wake = onWatch; unhook = e?.subscribe(() => listeners.forEach(f => f())) ?? (() => {}); listeners.forEach(f => f()); };
export const docs = () => engine;
/** Để ngoài useDocs: viết thẳng vào đó thì mỗi lần vẽ lại là một lần đăng ký lại, tải hỏng sẽ gọi `wake` mãi không dừng. */
const subscribe = (f: () => void) => { const was = listeners.size; listeners.add(f); if (!was) wake(); return () => { listeners.delete(f); }; };
export const useDocs = () => useSyncExternalStore(subscribe, () => engine?.get() ?? EMPTY);

/** Chạy suốt lúc còn đăng nhập. Trả về hàm dừng. */
export function startDocs(user: User): () => void {
  let live = true, stop = () => {};
  void (async () => {
    if (__DEMO__) { const { demoDocs } = await import('./demodocs'); if (live) use(demoDocs(user)); return; }
    if (!DESKTOP) return;
    const [api, disk, path] = await Promise.all([backend, tauriDisk(), import('@tauri-apps/api/path')]);
    const places = { outbox: `${await path.appLocalDataDir()}${disk.sep}cho-gui`, downloads: `${await path.downloadDir()}${disk.sep}Gantto` };
    if (!live) return;
    const jobs = 'quan-ly-du-an/ho-so/', key = `${jobs}${user.id}`;
    const t = transfers({ api, disk, places, hub: () => (user.role === 'admin' ? hubHere() : null), watching: () => listeners.size > 0, memory: { get: () => stored(key), set: v => store(key, v === '[]' ? null : v), all: () => storedAll(jobs) }, warn: tell });
    filesHeard.add(t.heard);
    stop = () => { filesHeard.delete(t.heard); t.stop(); };
    use(t, t.watch);
  })();
  return () => { live = false; stop(); use(null); };
}

/** Quản trị đang dừng ở màn hình chuyển ứng dụng hoặc nâng cấp database: máy lưu hồ sơ vẫn nhận và gửi file cho nhân viên.
    Các hàm hồ sơ trong database phải chạy được với cả ứng dụng mới hơn, nên đừng đổi tham số của chúng. */
export function useHubMeanwhile(user: User | null) {
  const on = HAS_DOCS && user && !user.mustChange && hubHere() ? user : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (on ? startDocs(on) : undefined), [on?.id]);
}

// ---------- Chọn và mở file ----------

export async function pick(folder: boolean, title: string): Promise<string[]> {
  if (__DEMO__) return [folder ? 'D:\\Dự án\\Hồ sơ hoàn thành' : 'D:\\Dự án\\Báo cáo.pdf'];
  const { open } = await import('@tauri-apps/plugin-dialog');
  const got = folder ? await open({ directory: true, recursive: true, title }) : await open({ multiple: true, title });
  return got === null ? [] : Array.isArray(got) ? got : [got];
}
export async function reveal(path: string) {
  if (DESKTOP) await (await import('@tauri-apps/plugin-opener')).revealItemInDir(path);
}

/** Đặt máy này làm máy lưu hồ sơ, hoặc đổi thư mục. Trả về false khi người dùng bấm huỷ. */
export async function becomeHub(user: User): Promise<boolean> {
  const [dir] = await pick(true, 'Thư mục lưu hồ sơ');
  if (!dir) return false;
  const device = hubHere()?.device ?? crypto.randomUUID();
  await (await backend).setHub(device, `Máy của ${user.name}`.slice(0, 100));
  store(HUB, JSON.stringify({ device, dir }));
  // Đóng cửa sổ hay khởi động lại máy thì vẫn phải nhận được file.
  try { await setBackground(true); await setOpensWithWindows(true); } finally { await engine?.refresh(); }
  return true;
}
