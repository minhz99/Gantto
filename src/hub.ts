// Phần Hub chạy trên máy lưu hồ sơ: chuyển lịch sử thay đổi khỏi database về máy này.
// Không ai phải chờ Hub: máy này tắt thì lịch sử chỉ nằm lại trên Supabase lâu hơn. Không dính tới các trang nghiệp vụ, để nằm riêng trong ứng dụng quản trị được.
import { useSyncExternalStore } from 'react';
import { tauriDisk } from './disk';
import { docs, hubHere } from './docs';
import { folder } from './folder';
import { moveHistory } from './history';
import { store, stored } from './personal';
import { watchBusy } from './quiet';
import { backend } from './store';

export const AUTO_KEY = 'quan-ly-du-an/chuyen-lich-su';
/** Tự chuyển lịch sử cũ. Mặc định tắt, quản trị bật một lần. */
export const auto = () => stored(AUTO_KEY) === '1';
export const setAuto = (on: boolean) => store(AUTO_KEY, on ? '1' : null);

/** Máy này đang là máy lưu hồ sơ, đã được database xác nhận. */
export function active() {
  const h = hubHere(), s = docs()?.get();
  return h && s && !s.lost && s.docs?.hub?.device === h.device ? h : null;
}

let running = false;
watchBusy(() => running);
const listeners = new Set<() => void>();
const show = (on: boolean) => { running = on; listeners.forEach(f => f()); };
export const useMoving = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => running);

/** Chuyển hết phần đủ cũ. Trả về số dòng đã chuyển. */
export async function move(): Promise<number> {
  if (running) return 0;
  const hub = active(), dir = folder()?.dir;
  if (!__DEMO__ && !hub) throw new Error('Máy này không phải máy lưu hồ sơ.');
  if (!__DEMO__ && !dir) throw new Error('Chọn thư mục sao lưu trước.');
  show(true);
  try {
    const api = await backend;
    if (__DEMO__) { await api.historyTrim('', 0, '', 0, ''); return 0; }
    const key = await api.backupKey();
    if (!key) throw new Error('Chưa có khoá khôi phục.');
    return await moveHistory({ disk: await tauriDisk(), hub: hub!, dir: dir!, key, api });
  } finally { show(false); }
}
