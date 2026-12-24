// Nơi lưu dữ liệu, có hai chế độ:
// - Máy chủ: trang do server/ phục vụ. Sửa thì hiện ngay, rồi gửi lên theo từng nhóm thay đổi.
// - Trình duyệt: bản bấm thử và "npm run dev", lưu trong localStorage.
// Giao diện chỉ gọi update/undo/replaceAll và useStore, không cần biết đang ở chế độ nào.
import { useSyncExternalStore } from 'react';
import { canEdit, leads, mayChange, type User } from './access';
import { apply, ConflictError, diff, invert, type Change, type Item } from './changes';
import { today, validate } from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import type { Db, Project } from './types';

const KEY = 'quan-ly-du-an/v1';
export const REMOTE = !!document.querySelector('meta[name="qlda-server"]');
const EMPTY: Db = { version: 2, people: [], projects: [], assignments: [], duties: [] };

export interface State {
  db: Db; history: Change[][];
  /** Chế độ trình duyệt: có lưu được không. */
  persistent: boolean;
  /** Chế độ máy chủ. */
  phase: 'loading' | 'setup' | 'setup-elsewhere' | 'login' | 'ready' | 'unreachable';
  user: User | null; online: boolean; unsaved: number; notice: string;
}

/** Dữ liệu cũ nằm trong trình duyệt này, nếu có. Không bao giờ bị xoá ở chế độ máy chủ. */
export function readLocal(): Db | null {
  try {
    const v = migrate(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    return v && !validate(v) ? (v as Db) : null;
  } catch { return null; }
}
function writeLocal(db: Db): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; }
}

function start(): State {
  const common = { history: [], user: null, online: true, unsaved: 0, notice: '' };
  if (REMOTE) return { ...common, db: EMPTY, persistent: true, phase: 'loading' };
  const saved = readLocal();
  const db = saved ?? makeSeed(today());
  return { ...common, db, persistent: saved ? true : writeLocal(db), phase: 'ready' };
}

let state = start();
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach(f => f()); };
export const dismiss = () => set({ notice: '' });
const CONFLICT = 'Người khác vừa sửa mục này. Đã tải bản mới nhất, hãy xem rồi sửa lại.';

// Hai thẻ trình duyệt cùng mở thì dùng chung dữ liệu mới nhất.
if (!REMOTE) addEventListener('storage', e => {
  if (e.key !== KEY) return;
  const db = readLocal();
  if (db) set({ db, history: [] });
});

// ---------- Chế độ máy chủ ----------

let base = EMPTY; // bản mới nhất máy chủ đã xác nhận
let seq = -1;
let queue: Change[][] = []; // đã hiện trên màn hình, chưa được máy chủ xác nhận
let sending = false;
let events: EventSource | null = null;
let owner = ''; // hàng chờ thuộc về ai, để không gửi nhầm dưới tên người khác

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
/** status 0 nghĩa là không tới được máy chủ. */
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response, data: { error?: string };
  try {
    res = await fetch(path, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    data = await res.json() as { error?: string };
  } catch { throw new ApiError(0, 'Không kết nối được máy chủ.'); }
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Máy chủ gặp lỗi.');
  return data as T;
}

/** Vẽ lại màn hình: bản của máy chủ cộng những gì đang chờ gửi. Nhóm không ghép được nữa thì bỏ. */
function rebase(extra: Partial<State> = {}) {
  let db = base, lost = false;
  queue = queue.filter((batch, i) => {
    try { db = apply(db, batch); return true; } catch {
      if (i === 0 && sending) return true; // máy chủ sẽ trả lời cho nhóm đang gửi
      lost = true;
      return false;
    }
  });
  set({ db, unsaved: queue.length, ...(lost ? { notice: CONFLICT } : {}), ...extra });
}

async function pull() {
  const r = await api<{ seq: number; db: Db }>('GET', '/api/db');
  if (r.seq < seq) return;
  base = r.db;
  seq = r.seq;
  rebase({ online: true });
}

const signedOut = () => { events?.close(); events = null; set({ phase: 'login', user: null }); };

async function flush() {
  if (sending) return;
  sending = true;
  while (queue.length && state.phase === 'ready') {
    const batch = queue[0];
    try {
      const r = await api<{ from: number; seq: number; saved: Change[] }>('POST', '/api/changes', { changes: batch });
      queue = queue.slice(1);
      if (r.from === seq) {
        base = apply(base, r.saved);
        seq = r.seq;
        rebase({ online: true });
      } else await pull();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : -1;
      if (status === 401) { signedOut(); break; }
      if (status === 0 || status >= 500) {
        // Giữ nguyên hàng chờ. Gửi lại nhóm đã ghi rồi cũng không sao, máy chủ thấy giống nhau thì bỏ qua.
        set({ online: false });
        setTimeout(() => void flush(), 3000);
        break;
      }
      if (queue[0] === batch) queue = queue.slice(1);
      set({ history: state.history.filter(h => h !== batch), notice: e instanceof Error ? e.message : 'Không lưu được.' });
      try { await pull(); } catch { rebase({ online: false }); }
    }
  }
  sending = false;
}

function listen() {
  events?.close();
  const mine = new EventSource('/api/events');
  events = mine;
  const refresh = () => void pull().catch(e => { if (e instanceof ApiError && e.status === 401) signedOut(); else set({ online: false }); });
  mine.addEventListener('db', e => {
    if (!state.online) { set({ online: true }); void flush(); }
    if (Number(e.data) > seq && !sending) refresh();
    else if (sending) setTimeout(() => { if (Number(e.data) > seq) refresh(); }, 500);
  });
  mine.addEventListener('user', e => { if (e.data === state.user?.id) void connect(); });
  mine.onerror = () => {
    if (events !== mine) return;
    set({ online: false });
    // Trình duyệt tự nối lại, trừ khi máy chủ từ chối (phiên hết hạn hoặc tài khoản bị khoá).
    if (mine.readyState === EventSource.CLOSED) setTimeout(() => { if (events === mine) void connect(); }, 2000);
  };
}

/** Hỏi máy chủ xem đang là ai, rồi tải dữ liệu. Gọi lúc mở trang và sau khi đăng nhập. */
export async function connect() {
  try {
    const { user, setup } = await api<{ user: User | null; setup: '' | 'here' | 'elsewhere' }>('GET', '/api/me');
    if (setup) return set({ phase: setup === 'here' ? 'setup' : 'setup-elsewhere', user: null });
    if (!user) return signedOut();
    if (owner && owner !== user.id) { queue = []; set({ history: [], unsaved: 0 }); }
    owner = user.id;
    if (user.mustChange) return set({ user, phase: 'ready' });
    await pull();
    set({ user, phase: 'ready', online: true });
    listen();
    void flush();
  } catch {
    if (state.phase === 'loading' || state.phase === 'unreachable') set({ phase: 'unreachable' }); else set({ online: false });
    setTimeout(() => void connect(), 3000);
  }
}
export async function logout() {
  await api('POST', '/api/logout', {});
  signedOut();
}

if (REMOTE) {
  void connect();
  addEventListener('beforeunload', e => { if (queue.length) e.preventDefault(); });
}

// ---------- Dùng chung ----------

function commit(changes: Change[], history: Change[][]): boolean {
  if (!changes.length) return true;
  const find = (c: Change) => (state.db[c.table] as unknown as Item[]).find(x => x.id === c.id) ?? null;
  if (REMOTE && !(state.user && changes.every(c => mayChange(state.user as User, c, find(c))))) {
    set({ notice: 'Bạn không có quyền sửa mục này.' });
    return false;
  }
  let db: Db;
  try { db = apply(state.db, changes); } catch (e) {
    if (!(e instanceof ConflictError)) throw e;
    set({ notice: 'Không hoàn tác được vì mục này đã được sửa tiếp.' });
    return false;
  }
  if (REMOTE) {
    queue = [...queue, changes];
    set({ db, history, unsaved: queue.length, notice: '' });
    void flush();
  } else set({ db, history, persistent: writeLocal(db), notice: '' });
  return true;
}

/** Mọi thay đổi đi qua đây. `change` trả về dữ liệu mới, không sửa dữ liệu cũ. */
export function update(change: (db: Db) => Db) {
  const changes = diff(state.db, change(state.db));
  if (changes.length) commit(changes, [...state.history.slice(-29), changes]);
}
export const replaceAll = (db: Db) => update(() => db);
/** Chỉ đảo lại đúng thay đổi của mình, không đụng tới những gì người khác sửa sau đó. */
export function undo() {
  const last = state.history.at(-1);
  if (!last) return;
  const rest = state.history.slice(0, -1);
  if (!commit(invert(last), rest)) set({ history: rest });
}
export const newId = (prefix: string) =>
  prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const useStore = () => useSyncExternalStore(f => {
  listeners.add(f);
  return () => { listeners.delete(f); };
}, () => state);

/** Quyền của người đang dùng. Ở chế độ trình duyệt thì được làm mọi thứ. */
export function useAccess() {
  const { user } = useStore();
  const edit = !REMOTE || (!!user && canEdit(user));
  return {
    edit,
    admin: !REMOTE || user?.role === 'admin',
    steps: (p: Project) => edit || (!!user && leads(user, p)),
  };
}
