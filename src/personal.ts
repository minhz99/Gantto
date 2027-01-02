// Cài đặt cá nhân: mỗi máy một bản, không gửi lên máy chủ.
import { useSyncExternalStore } from 'react';

export const THEMES = [['auto', 'Theo Windows'], ['light', 'Sáng'], ['dark', 'Tối']] as const;
export const SIZES = [[90, 'Nhỏ'], [100, 'Vừa'], [115, 'Lớn'], [130, 'Rất lớn']] as const;
export const SPANS = [[30, '1 tháng'], [60, '2 tháng'], [120, '4 tháng'], [365, '1 năm']] as const;
export const LOCKS = [[0, 'Không tự khoá'], [5, '5 phút'], [15, '15 phút'], [30, '30 phút'], [60, '1 giờ']] as const;

interface Personal {
  theme: (typeof THEMES)[number][0];
  /** Cỡ chữ, phần trăm. */
  size: (typeof SIZES)[number][0];
  /** Trang mở đầu tiên. Tài khoản không có trang này thì mở trang đầu của họ. */
  start: string;
  /** Số ngày hiện trên tiến độ dự án lúc mới mở. */
  span: (typeof SPANS)[number][0];
  /** Lần mở sau khỏi đăng nhập lại. */
  keep: boolean;
  /** Không dùng bấy nhiêu phút thì hỏi lại mật khẩu. 0 là không khoá. */
  lock: (typeof LOCKS)[number][0];
  /** Có bản mới thì tự tải, tự cài: ngay khi mở phần mềm, hoặc chờ lúc không ai dùng. */
  download: boolean;
  /** Thư mục lưu ảnh chụp. Rỗng là thư mục Gantto trong Tải xuống. */
  shots: string;
}
export const DEFAULTS: Personal = { theme: 'auto', size: 100, start: 'tong-quan', span: 120, keep: true, lock: 0, download: true, shots: '' };

const one = <T,>(list: readonly (readonly [T, string])[], v: unknown, other: T): T => list.find(x => x[0] === v)?.[0] ?? other;
export function readPersonal(text: string | null): Personal {
  let v: Partial<Record<keyof Personal, unknown>>;
  try { v = JSON.parse(text ?? '{}') ?? {}; } catch { return DEFAULTS; }
  return {
    theme: one(THEMES, v.theme, DEFAULTS.theme), size: one(SIZES, v.size, DEFAULTS.size), span: one(SPANS, v.span, DEFAULTS.span), lock: one(LOCKS, v.lock, DEFAULTS.lock),
    start: typeof v.start === 'string' ? v.start : DEFAULTS.start,
    keep: v.keep !== false, download: v.download !== false, shots: typeof v.shots === 'string' ? v.shots : DEFAULTS.shots,
  };
}

// ---------- Lưu trên máy, chỗ nào đang hiện cũng đổi theo ----------

const listeners = new Set<() => void>();
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Bộ nhớ của trình duyệt đầy thì giữ tạm ở đây, tới khi đóng trang. */
const unsaved = new Map<string, string>();
export const stored = (key: string) => unsaved.get(key) ?? localStorage.getItem(key);
function put(key: string, value: string) {
  try { localStorage.setItem(key, value); unsaved.delete(key); } catch { unsaved.set(key, value); }
}
/** Mọi mục có khoá bắt đầu như vậy. */
export const storedAll = (start: string) => Object.keys(localStorage).filter(k => k.startsWith(start)).map(stored);
export function store(key: string, value: string | null) {
  if (value === null) { unsaved.delete(key); localStorage.removeItem(key); } else put(key, value);
  listeners.forEach(f => f());
}
export const useStored = (key: string) => useSyncExternalStore(listen, () => stored(key));

const KEY = 'quan-ly-du-an/ca-nhan';
export const personal = () => readPersonal(stored(KEY));
export const usePersonal = () => readPersonal(useStored(KEY));
export function setPersonal(part: Partial<Personal>) {
  const next = { ...personal(), ...part };
  store(KEY, JSON.stringify(next));
  if (part.keep !== undefined) moveSession(next.keep);
  look(next);
}

// ---------- Màn hình ----------

/** Nơi nhúng trang (bản xem thử) có thể đã tự đặt sáng tối. "Theo Windows" thì trả về như cũ. */
const outer = typeof document === 'undefined' ? undefined : document.documentElement.dataset.theme;
let zoomWindow: ((factor: number) => void) | null = null;
/** Trong .exe thì phóng cả cửa sổ như trình duyệt, còn trên web thì phóng trang. */
export function onWindowZoom(f: (factor: number) => void) { zoomWindow = f; look(personal()); }
export function look(p: Personal) {
  const root = document.documentElement, theme = p.theme === 'auto' ? outer : p.theme;
  if (theme) root.dataset.theme = theme; else delete root.dataset.theme;
  if (zoomWindow) zoomWindow(p.size / 100); else root.style.zoom = p.size === 100 ? '' : String(p.size / 100);
}
/** Trang đang được phóng bằng CSS bao nhiêu lần. */
export const pageZoom = () => Number(document.documentElement.style.zoom) || 1;

// ---------- Phiên đăng nhập ----------

/** Không giữ đăng nhập thì phiên chỉ nằm trong cửa sổ đang mở, đóng phần mềm là mất. Không bao giờ lưu mật khẩu. */
export const sessionStore = {
  getItem: (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem(k: string, v: string) {
    const [to, other] = personal().keep ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
    to.setItem(k, v);
    other.removeItem(k);
  },
  removeItem(k: string) { localStorage.removeItem(k); sessionStorage.removeItem(k); },
};
function moveSession(keep: boolean) {
  const from = keep ? sessionStorage : localStorage;
  for (const k of Object.keys(from)) if (/^sb-.+-auth-token/.test(k)) sessionStore.setItem(k, from.getItem(k) ?? '');
}

/** Xoá phiên đăng nhập khỏi máy mà không cần tới máy chủ. */
export function forgetSession() {
  for (const store of [localStorage, sessionStorage]) for (const k of Object.keys(store)) if (/^sb-.+-auth-token/.test(k)) store.removeItem(k);
}

// ---------- Tự khoá ----------

const LAST = 'quan-ly-du-an/dung-cuoi';
export const idle = (minutes: number, last: number, now: number) => minutes > 0 && last > 0 && now - last >= minutes * 60_000;
export const isIdle = () => idle(personal().lock, Number(stored(LAST)), Date.now());
/** Ghi lại lúc còn người dùng. Lưu trên máy để tắt mở lại phần mềm không qua mặt được khoá. */
export const touch = () => put(LAST, String(Date.now()));
