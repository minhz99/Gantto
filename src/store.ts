// Nơi lưu dữ liệu, có hai chế độ:
// - Dùng chung: Supabase. Sửa thì hiện ngay, rồi gửi lên theo từng nhóm thay đổi.
// - Trình duyệt: bản xem thử và "npm run dev", lưu trong localStorage.
// Giao diện chỉ gọi update/undo/replaceAll và useStore, không cần biết đang ở chế độ nào.
import { useSyncExternalStore } from 'react';
import { mayChange, type User } from './access';
import { ApiError, CLOUD, type Backend } from './backend';
import { apply, chunks, ConflictError, diff, invert, ordered, type Change, type Item } from './changes';
import { today, validate } from './logic';
import { migrate } from './migrate';
import { keep, kept } from './outbox';
import { autoFill, phoneDays } from './attendance';
import { forget, recall, remember } from './offline';
import { forgetSession } from './personal';
import { makeSeed } from './seed';
import { dutyOpen, openDuties, settingsOf, staffMay } from './settings';
import type { Db, Project, Right, Site } from './types';
import { canWrite, leadsOf, rightsOf } from './units';

const KEY = 'quan-ly-du-an/v1';
export const REMOTE = !!CLOUD;
/** Bản web trên điện thoại chỉ để xem, trừ chấm công hôm nay và hôm qua. Database chặn đúng như vậy, xem private.phone_days trong supabase/migrations. */
const VIEW_ONLY = __WEB__;
const PHONE_ONLY = 'Trên điện thoại chỉ chấm được công hôm nay và hôm qua. Việc khác làm trong Gantto trên máy tính.';
const phoneOk = (changes: Change[]) => {
  const days = phoneDays(today());
  return changes.every(c => c.table === 'duties' && [c.before, c.after].every(x => !x || days.includes(String(x.date))));
};
/** Thư viện Supabase chỉ được tải ở bản dựng cho Supabase. Chế độ trình duyệt không bao giờ gọi tới. */
export const backend: Promise<Backend> = __DEMO__ ? import('./demo').then(m => m.demo) : __CLOUD__ ? import('./cloud').then(m => m.cloud) : new Promise<never>(() => {});
const EMPTY: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };

interface State {
  db: Db; history: Change[][];
  /** Mốc khảo sát của những dự án tài khoản này không được xem. */
  others: Site[];
  /** Chế độ trình duyệt: có lưu được không. */
  persistent: boolean;
  /** Chế độ dùng chung. */
  phase: 'loading' | 'upgrade' | 'login' | 'busy' | 'ready' | 'unreachable';
  user: User | null; online: boolean; unsaved: number; notice: string;
  /** Việc vừa làm xong, hiện kèm nút Hoàn tác khi `batch` còn là thay đổi mới nhất. */
  said: { text: string; batch: Change[] } | null;
  /** Thay đổi chưa gửi đã nằm trên máy, đóng phần mềm không mất. */
  safe: boolean;
  /** Máy khác đang giữ tài khoản quản trị: đang chặn máy này, hoặc vừa thay máy này. */
  other: string;
  /** Đang dùng thì bị đăng xuất: bị gỡ, khoá, đổi mật khẩu từ nơi khác, hoặc phiên hết hạn. */
  ended: boolean;
  /** Mất kết nối vì dự án Supabase đang tạm dừng. */
  asleep: boolean;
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
  const common = { history: [], others: [], user: null, online: true, unsaved: 0, notice: '', said: null, safe: true, other: '', ended: false, asleep: false };
  if (REMOTE) return { ...common, db: EMPTY, persistent: true, phase: 'loading' };
  const saved = readLocal();
  const db = saved ?? makeSeed(today());
  return { ...common, db, persistent: saved ? true : writeLocal(db), phase: 'ready' };
}

let state = start();
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => { state = { ...state, ...next, ...(next.online ? { asleep: false } : {}) }; listeners.forEach(f => f()); };
export const dismiss = () => set({ notice: '' });
/** Báo một điều người dùng cần biết, ở góc dưới mọi trang. */
export const tell = (notice: string) => set({ notice });
const CONFLICT = 'Người khác vừa sửa mục này. Đã tải bản mới nhất, hãy xem rồi sửa lại.';

// Hai thẻ trình duyệt cùng mở thì dùng chung dữ liệu mới nhất.
if (!REMOTE) addEventListener('storage', e => {
  if (e.key !== KEY) return;
  const db = readLocal();
  if (db) set({ db, history: [] });
});

// ---------- Chế độ dùng chung ----------

let base = EMPTY; // bản mới nhất máy chủ đã xác nhận
let seq = -1;
let queue: Change[][] = []; // đã hiện trên màn hình, chưa được máy chủ xác nhận
let landed: { seq: number; batch: Change[] }[] = []; // máy chủ đã ghi, nhưng bản đang có ở `base` cũ hơn nên chưa thấy
/** Đang khôi phục cả bộ dữ liệu về bản này. Người khác vừa sửa làm một nhóm bị từ chối thì so lại với bản mới rồi gửi tiếp, không bỏ cả nhóm: một nhóm có thể là hàng trăm dự án. */
let goal: Db | null = null;
const TRIES = 10;
let again = 0; // còn được so lại mấy lần liền mà không gửi được nhóm nào
let size = 0; // cỡ nhóm khi khôi phục: bị từ chối thì nhỏ lại, để một mục đang có người sửa không giữ chân cả nhóm, gửi được thì lớn dần
let redo = false; // nhóm vừa gửi bị từ chối, chờ tải bản mới để so lại
let sending = false;
let stop: (() => void) | null = null; // ngừng nghe thay đổi
let partial = false; // tài khoản chỉ thấy một phần dự án
/** Quyền và người gắn với tài khoản lúc tải dữ liệu đang có. Khác đi thì phần đang thấy cũng khác, phải tải lại từ đầu.
    Máy chủ chỉ tự nhận ra khi máy chưa lưu gì từ lúc đổi quyền. */
let sight = '';
const sightOf = (u: User) => `${u.role} ${u.person}`;
let owner = ''; // hàng chờ thuộc về ai, để không gửi nhầm dưới tên người khác
let turn = 0; // tăng mỗi lần đăng xuất hoặc đổi người. Việc bắt đầu từ lượt trước mà về muộn thì bỏ kết quả
/** Supabase dừng mỗi câu lệnh sau 8 giây, nên thay đổi lớn như khôi phục cả file sao lưu được gửi thành nhiều lần, mỗi lần không quá chừng này. */
const CHUNK = 500;

/** Hàng chờ đổi thì bản trên máy đổi theo. Bản xem thử không lưu gì. */
const line = (next: Change[][]) => { queue = next; return __DEMO__ ? true : keep(owner, next); };

/** Nhóm thay đổi vừa bị bỏ vì máy chủ không nhận hoặc đụng người khác. Báo trước khi màn hình về bản cũ, để nơi đã gửi giữ lại được phần vừa sửa. */
export const refusedHeard = new Set<(batch: Change[]) => void>();
const drop = (batch: Change[]) => refusedHeard.forEach(f => f(batch));

/** Những nhóm phần mềm tự chấm. Bị từ chối vì người khác vừa chấm buổi đó thì bỏ, không báo lỗi. */
const hushed = new WeakSet<Change[]>();
/** Vẽ lại màn hình: bản của máy chủ cộng những gì đang chờ gửi. Nhóm không ghép được nữa thì bỏ.
    Bản tải về có thể đọc từ trước khi nhóm vừa gửi được ghi. Phải ghép lại nhóm đó trước, nếu không các lần sửa tiếp theo của chính mình bị coi là đụng người khác. */
function rebase(extra: Partial<State> = {}) {
  let db = base, lost = false;
  landed = landed.filter(x => x.seq > seq);
  for (const { batch } of landed) try { db = apply(db, batch); } catch { /* người khác đã sửa tiếp, bản tải sau sẽ có */ }
  const top = db;
  let next = queue.filter((batch, i) => {
    try { db = apply(db, batch); return true; } catch {
      if (i === 0 && sending && !redo) return true; // máy chủ sẽ trả lời cho nhóm đang gửi
      lost ||= !!goal || !hushed.has(batch);
      drop(batch);
      return false;
    }
  });
  if (goal && (redo || (lost && again-- > 0))) {
    const held = sending && !redo ? queue.slice(0, 1) : [];
    let from = top;
    for (const batch of held) try { from = apply(from, batch); } catch { /* bị từ chối thì so lại lần nữa */ }
    next = [...held, ...chunks(diff(from, goal), size)];
    db = goal;
    lost = redo = false;
  }
  const safe = line(next);
  set({ db, unsaved: queue.length, safe, ...(lost ? { notice: CONFLICT } : {}), ...extra });
}

/** Mốc của những dự án không được xem nặng hơn hẳn phần vừa đổi, nên chỉ tải lại khi dự án hoặc cài đặt đổi, còn lại thì cách nhau chừng này. */
const SITES_MS = 5 * 60_000;
let sites: Site[] = [], sitesAt = 0, sitesDue: ReturnType<typeof setTimeout> | undefined;
/** Bản web giữ bản vừa tải để mở được lúc mất mạng, và để lần mở sau chỉ tải phần mới. */
const recent = () => { if (__WEB__ && state.user) void remember({ user: state.user, seq, db: base, others: state.others, version: __VERSION__, full }); };
let full = 0; // lần gần nhất tải đủ từ đầu
const FULL_MS = 24 * 60 * 60_000; // mỗi ngày tải lại đủ một lần, để chỗ lệch nếu có không ở lại mãi
async function pull() {
  const mine = turn, b = await backend, from = seq, first = from < 0, ask = () => (partial ? b.surveys() : []);
  const [r, early] = await Promise.all([b.load(from, base), first ? ask() : null]);
  /** Số thứ tự lùi lại là database vừa được phục hồi từ bản sao lưu. Khi đó máy chủ trả lại toàn bộ, nhận bản đó, trừ khi lượt khác đã nhận trước. */
  const back = r.seq < from, old = () => mine !== turn || (r.seq < seq && !(back && seq === from));
  if (old()) return;
  const wait = sitesAt + SITES_MS - Date.now(), late = first || r.db.projects !== base.projects || r.db.settings !== base.settings || wait <= 0;
  // Quản lý hỏi phần đổi mà nhận cả bản: quyền có thể vừa bị hạ, bản này chỉ có phần của nhân viên.
  if (r.whole && !first && !partial && !(await same())) return;
  const next = early ?? (late ? await ask() : sites);
  if (old()) return;
  if (back) landed = [];
  if (first || back) full = Date.now();
  clearTimeout(sitesDue);
  if (late) { sites = next; sitesAt = Date.now(); } else if (partial) sitesDue = setTimeout(() => void pull().catch(() => {}), wait);
  base = r.db;
  seq = r.seq;
  const seen = new Set(base.projects.map(p => p.id));
  rebase({ online: true, others: sites.filter(p => !seen.has(p.id)) });
  recent();
}

/** Máy chủ còn coi mình là người và quyền đang theo không. Khác thì nối lại từ đầu. */
async function same() {
  const mine = turn, { user, upgrade, other } = await (await backend).me();
  if (mine !== turn) return false;
  if (user && !user.mustChange && !upgrade && !other && sightOf(user) === sight) return true;
  await connect();
  return false;
}

/** Mất mạng thì thử lại thưa dần, tối đa 30 giây. Mỗi việc chỉ một lần hẹn, dù trong lúc mất mạng người dùng sửa bao nhiêu mục. */
function retrier(job: () => Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined, fails = 0;
  return {
    later() { clearTimeout(timer); timer = setTimeout(() => void job(), Math.min(3000 * 2 ** fails++, 30_000) * (0.8 + Math.random() * 0.4)); },
    /** Bỏ lần hẹn đang chờ, nhịp thưa dần thì giữ. */
    hold() { clearTimeout(timer); },
    done() { clearTimeout(timer); fails = 0; },
  };
}
const flushing = retrier(() => flush()), connecting = retrier(() => connect());

let looked = 0;
/** Mất kết nối thì xem có phải Supabase tạm dừng không, tối đa mỗi phút hỏi một lần. */
function offline(next: Partial<State> = { online: false }) {
  set(next);
  if (Date.now() - looked < 60_000) return;
  looked = Date.now();
  void backend.then(b => b.asleep()).then(asleep => { if (!state.online || state.phase === 'unreachable') set({ asleep }); }, () => {});
}

const signedOut = (other = '', own = false) => {
  turn++;
  clearTimeout(sitesDue);
  stop?.();
  stop = null;
  void forget();
  // Bị đăng xuất từ nơi khác thì nhớ là ai, để phần họ đang gõ còn nằm dưới màn hình Đăng nhập. Xem Gate.
  set({ phase: 'login', user: own || __WEB__ ? null : state.user, other, ended: !own && !!state.user });
  if (!other) void backend.then(b => { const by = b.takenBy?.(); if (by && state.phase === 'login') set({ other: by }); });
};

/** Một thay đổi lẻ mà quá giờ là do database đang bận việc khác, nên thử lại chừng này lần rồi mới bỏ. */
const PATIENCE = 5;
let late = 0;
async function flush() {
  if (sending) return;
  sending = true;
  while (queue.length && state.phase === 'ready' && !state.user?.mustChange) {
    const batch = queue[0], mine = turn;
    redo = false;
    try {
      const r = await (await backend).save(batch);
      flushing.done();
      late = 0;
      const ours = queue[0] === batch; // người khác đã đăng nhập thì hàng chờ là của họ
      if (ours) line(queue.slice(1));
      if (ours && goal) {
        again = TRIES;
        if (size < CHUNK) { size = Math.min(CHUNK, size * 2); line(chunks(queue.flat(), size)); }
      }
      if (mine !== turn) { if (ours) { landed.push({ seq: r.seq, batch }); rebase(); } continue; }
      if (r.from === seq) {
        base = apply(base, r.saved);
        seq = r.seq;
        rebase({ online: true });
      } else {
        landed.push({ seq: r.seq, batch });
        // Đã ghi xong rồi, tải bản mới hỏng thì chỉ là chưa thấy phần của người khác.
        try { await pull(); } catch (e) {
          if (mine !== turn) continue;
          if (e instanceof ApiError && e.status === 401) { signedOut(); break; }
          offline();
          flushing.later();
          break;
        }
      }
    } catch (e) {
      if (mine !== turn) continue;
      const status = e instanceof ApiError ? e.status : -1, code = e instanceof ApiError ? e.code : '';
      if (status === 401) { signedOut(); break; }
      // Database đầy chỉ cho đọc: giữ hàng chờ, báo rõ, thử lại sau. Không coi là mất mạng.
      if (code === '25006') { set({ notice: (e as Error).message }); flushing.later(); break; }
      // Chạy quá lâu: chia đôi nhóm này rồi gửi tiếp, thay vì thử lại mãi đúng nhóm đó.
      if (code === '57014' && batch.length > 1 && queue[0] === batch) {
        const list = ordered(batch), half = Math.ceil(list.length / 2);
        line([list.slice(0, half), list.slice(half), ...queue.slice(1)]);
        continue;
      }
      if (code === '57014' && late++ < PATIENCE) { flushing.later(); break; }
      late = 0;
      if ((status === 0 || status >= 500) && code !== '57014') {
        // Giữ nguyên hàng chờ. Gửi lại nhóm đã ghi rồi cũng không sao, máy chủ thấy giống nhau thì bỏ qua.
        offline();
        flushing.later();
        break;
      }
      // Phiên vừa bị đóng từ nơi khác thì database cũng trả lời là không có quyền. Khi đó giữ hàng chờ, đăng nhập lại rồi gửi.
      if (status === 403) {
        try {
          const { user, other } = await (await backend).me();
          if (mine !== turn) continue;
          if (!user) { signedOut(other); break; }
        } catch {
          if (mine !== turn) continue;
          offline();
          flushing.later();
          break;
        }
      }
      if (goal && (status === 409 || status === 422) && queue[0] === batch && again-- > 0) {
        redo = true;
        size = Math.max(1, size >> 1);
        try { await pull(); continue; } catch (e) {
          if (mine !== turn) continue;
          if (e instanceof ApiError && e.status === 401) { signedOut(); break; }
          offline();
          flushing.later();
          break;
        }
      }
      if (queue[0] === batch) line(queue.slice(1));
      drop(batch);
      set({ history: state.history.filter(h => h !== batch), notice: hushed.has(batch) ? state.notice : e instanceof Error ? e.message : 'Không lưu được.' });
      try { await pull(); } catch { rebase({ online: false }); }
    }
  }
  sending = false;
  if (!queue.length) goal = null;
}

/** Phần hồ sơ (src/docs.ts) nghe ở đây. */
export const filesHeard = new Set<(kind: 'goi' | 'ho-so') => void>();

async function listen(me: User) {
  stop?.();
  stop = null;
  const mine = turn, refresh = () => void pull().catch(e => { if (mine !== turn) return; if (e instanceof ApiError && e.status === 401) signedOut(); else offline(); });
  stop = (await backend).listen({
    version: n => {
      if (!state.online) { set({ online: true }); void flush(); }
      if (n !== seq && !sending) refresh();
      else if (sending) setTimeout(() => { if (n > seq) refresh(); }, 500);
    },
    account: id => { if (!id || id === state.user?.id) void connect(); },
    files: kind => filesHeard.forEach(f => f(kind)),
    down: () => offline(),
  }, me);
}

/** Bản đã giữ còn dùng làm gốc để chỉ tải phần mới được không. Đồng hồ máy chạy nhanh rồi chỉnh lại thì coi như quá hạn. */
const fresh = (l: { version: string; full: number }) => l.version === __VERSION__ && Math.abs(Date.now() - l.full) < FULL_MS;
/** Trình duyệt đọc bản đã giữ lâu hơn chừng này thì tải từ đầu, không bắt người dùng chờ. */
const SPARE_MS = 1000;
/** Hỏi máy chủ xem đang là ai, rồi tải dữ liệu. Gọi lúc mở trang và sau khi đăng nhập. */
/** Mới mở phần mềm mà máy chủ chưa trả lời sau chừng này thì báo mất kết nối, các lần sau vẫn tự thử và chờ tới cùng. */
const OPEN_MS = 10_000;
const inTime = <T,>(ask: Promise<T>) => new Promise<T>((ok, no) => {
  const t = setTimeout(() => no(new Error('Máy chủ không trả lời.')), OPEN_MS);
  ask.then(ok, no).finally(() => clearTimeout(t));
});
export async function connect() {
  let mine = turn;
  const spare = __WEB__ && !owner ? recall() : null; // đọc cùng lúc hỏi máy chủ, khỏi chờ nối nhau
  try {
    // Máy báo không có mạng thì khỏi hỏi: thư viện Supabase tự thử lại tới 25 giây mới chịu thôi.
    if (state.phase === 'loading' && navigator.onLine === false) throw new Error('Không có mạng.');
    const ask = (await backend).me();
    const { user, upgrade, other = '' } = await (state.phase === 'loading' ? inTime(ask) : ask);
    if (mine !== turn) return;
    connecting.hold(); // tải dữ liệu còn có thể hỏng, xong hẳn mới đặt lại nhịp
    if (upgrade) return set({ phase: 'upgrade', user });
    if (!user) return signedOut(other);
    if (other) { stop?.(); stop = null; return set({ phase: 'busy', user, other }); }
    if (owner && owner !== user.id) { mine = ++turn; queue = []; landed = []; goal = null; base = EMPTY; seq = -1; set({ user: null, db: EMPTY, others: [], history: [], unsaved: 0 }); }
    const first = owner !== user.id;
    owner = user.id;
    const now = sightOf(user);
    if (sight && sight !== now) { mine = ++turn; seq = -1; }
    sight = now;
    partial = user.role === 'nhanvien';
    sitesAt = 0; // quyền có thể vừa đổi
    if (first && !__DEMO__) queue = kept(owner); // lần trước đóng phần mềm khi chưa gửi hết. Phải nạp trước khi dừng chờ đổi mật khẩu, kẻo lần nối sau ghi đè mất
    if (user.mustChange) return set({ user, phase: 'ready' });
    const last = await Promise.race([spare, new Promise<null>(r => { setTimeout(() => r(null), SPARE_MS); })]);
    if (mine !== turn) return;
    if (last && seq < 0 && fresh(last) && JSON.stringify(last.user) === JSON.stringify(user)) ({ seq, full, db: base } = last);
    await pull();
    if (mine !== turn) return;
    connecting.done();
    set({ user, phase: 'ready', online: true, other: '' });
    recent(); // lần tải ngay lúc mở chưa biết là của ai
    await listen(user);
    void flush();
  } catch {
    if (mine !== turn) return;
    if (state.phase === 'loading' || state.phase === 'unreachable') {
      // Điện thoại mở lúc mất mạng: hiện bản lần trước, chấm công vẫn được, có mạng lại thì tự gửi.
      const last = __WEB__ ? await recall() : null;
      if (mine !== turn) return;
      if (last) {
        owner = last.user.id; sight = sightOf(last.user); partial = last.user.role === 'nhanvien'; ({ full, db: base } = last); seq = fresh(last) ? last.seq : -1; landed = []; queue = kept(owner);
        rebase({ user: last.user, others: last.others, phase: 'ready' });
        offline();
      } else offline({ phase: 'unreachable' });
    } else offline();
    connecting.later();
  }
}
/** Vừa đăng nhập, đổi mật khẩu, nối điện thoại hay nâng cấp xong: hiện "Đang mở..." trong lúc tải, tải hỏng thì ra màn hình báo mất kết nối và tự thử lại. */
export async function enter() {
  connecting.done();
  set({ phase: 'loading' });
  if (__WEB__) await forget(); // bản giữ trên máy có thể là của người dùng điện thoại này trước đó
  await connect();
}
/** Máy chủ chậm thì chỉ chờ chừng này rồi thoát luôn. Lời báo thoát vẫn được gửi tiếp. */
const GOODBYE_MS = 1000;
export async function logout() {
  await Promise.race([(await backend).logout(), new Promise(done => setTimeout(done, GOODBYE_MS))]);
  forgetSession();
  signedOut('', true);
  // Máy dùng chung: không để dữ liệu của người vừa thoát nằm lại trong bộ nhớ.
  if (!queue.length) { landed = []; goal = null; base = EMPTY; seq = -1; owner = ''; set({ db: EMPTY, others: [], history: [] }); }
  if (__WEB__) await forget(); // để sau cùng: chờ ở giữa thì người đăng nhập kế tiếp có thể bị xoá mất dữ liệu vừa tải
}

if (CLOUD?.url) {
  void connect();
  addEventListener('beforeunload', e => { if (queue.length && !state.safe) e.preventDefault(); });
}

// ---------- Dùng chung ----------

function commit(changes: Change[], history: Change[][], notice = ''): boolean {
  if (!changes.length) return true;
  if (VIEW_ONLY && !phoneOk(changes)) { set({ notice: PHONE_ONLY }); return false; }
  const find = (c: Change) => (state.db[c.table] as unknown as Item[]).find(x => x.id === c.id) ?? null;
  if (REMOTE && !(state.user && changes.every(c => mayChange(state.user as User, c, find(c), settingsOf(state.db))))) {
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
    if (goal) try { goal = apply(goal, changes); } catch { goal = null; } // sửa thêm khi đang khôi phục
    const safe = line([...queue, ...(changes.length > CHUNK ? chunks(changes, CHUNK) : [changes])]);
    set({ db, history, unsaved: queue.length, safe, notice });
    void flush();
  } else set({ db, history, persistent: writeLocal(db), notice: '' });
  return true;
}

/** Mọi thay đổi đi qua đây. `change` trả về dữ liệu mới, không sửa dữ liệu cũ. */
export function update(change: (db: Db) => Db) {
  const changes = diff(state.db, change(state.db));
  if (changes.length) commit(changes, [...state.history.slice(-29), changes]);
}
const tried = new Map<string, number>();
/** Tự chấm công theo Cài đặt công ty, xem autoFill. `opened` là hôm nay người này đã mở máy. Không vào danh sách Hoàn tác.
    Chỉ chạy khi có mạng và đã gửi hết việc khác, để thấy đúng những gì người khác đã chấm. Buổi nào bị từ chối mãi thì thôi tới lần mở sau. */
export function autoDuties(opened: boolean) {
  const { user, db, phase, online } = state;
  if (!REMOTE || VIEW_ONLY || phase !== 'ready' || !online || !user || user.mustChange || user.role === 'admin' || queue.length || sending || goal) return;
  const s = settingsOf(db), all = user.role === 'dieuphoi';
  if (!all && (!user.person || !staffMay(s, 'cong'))) return;
  const next = autoFill(db, { me: user.person, all, opened, open: all ? '' : dutyOpen(s, today()) });
  const changes = diff(db, next).filter(c => (tried.get(c.id) ?? 0) < 3);
  for (const c of changes) tried.set(c.id, (tried.get(c.id) ?? 0) + 1);
  for (const part of chunks(changes, CHUNK)) { hushed.add(part); commit(part, state.history, state.notice); }
}
export function replaceAll(db: Db) {
  const was = state.db;
  goal = null;
  update(() => db);
  if (REMOTE && state.db !== was) { goal = db; again = TRIES; size = CHUNK; redo = false; }
}
/** Như `update`, thêm dòng báo việc vừa làm kèm nút Hoàn tác. */
export function updateSaying(text: string, change: (db: Db) => Db) {
  const before = state.history.at(-1);
  update(change);
  const batch = state.history.at(-1);
  if (batch && batch !== before) set({ said: { text, batch } });
}
/** Báo việc vừa làm xong, kèm nút Hoàn tác. */
export function say(text: string) { const batch = state.history.at(-1); if (batch) set({ said: { text, batch } }); }
export const hush = () => set({ said: null });
/** Chỉ đảo lại đúng thay đổi của mình, không đụng tới những gì người khác sửa sau đó. */
/** Hoàn tác "Thêm người" mà nơi khác đã xếp người đó vào việc thì các chỗ đó sẽ trỏ tới người không còn. */
function stillUsed(back: Change[]): string {
  const gone = back.filter(c => c.table === 'people' && !c.after).map(c => c.before as unknown as { id: string; name: string });
  if (!gone.length) return '';
  const db = apply(state.db, back);
  for (const { id, name } of gone) {
    const where = db.trips.some(t => t.people.some(x => x.person === id)) ? 'chuyến đi' : db.assignments.some(a => a.person === id) ? 'lịch' : db.duties.some(d => d.person === id) ? 'chấm công'
      : db.groups.some(g => g.members.includes(id)) ? 'nhóm' : db.projects.some(p => leadsOf(p).includes(id) || p.helpers.includes(id) || p.viewers.includes(id)) ? 'dự án' : '';
    if (where) return `Không hoàn tác được: ${name} đã có trong ${where}.`;
  }
  return '';
}
export function undo() {
  const last = state.history.at(-1);
  if (!last) return;
  const rest = state.history.slice(0, -1), back = invert(last), stuck = stillUsed(back);
  if (stuck) return set({ notice: stuck, history: rest });
  if (!commit(back, rest)) set({ history: rest });
}
/** Buổi công đang chờ gửi lên, dạng "người|ngày|buổi", để đánh dấu trên màn hình. Gồm cả buổi vừa xoá. */
export const waitingShifts = () => new Set(queue.flat().filter(c => c.table === 'duties').flatMap(c => [c.before, c.after]).flatMap(x => (x ? [`${x.person}|${x.date}|${x.shift}`] : [])));
/** Chấm công cả tháng cho nhiều người tạo hàng nghìn mã cùng lúc, nên phần ngẫu nhiên phải đủ dài: hai mã trùng là cả lần chấm bị từ chối. */
export const newId = (prefix: string) =>
  prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);

export const useStore = () => useSyncExternalStore(f => {
  listeners.add(f);
  return () => { listeners.delete(f); };
}, () => state);

/** Quyền của người đang dùng. Ở chế độ trình duyệt thì được làm mọi thứ. */
export function useAccess() {
  const { user, db } = useStore();
  const edit = !REMOTE || (user?.role === 'dieuphoi' && !VIEW_ONLY);
  const admin = !REMOTE || user?.role === 'admin', s = settingsOf(db);
  const own = (p: Project) => edit || (user?.role === 'nhanvien' && !VIEW_ONLY && canWrite(s, p, user.person));
  const can = (p: Project, right: Right) => edit || (user?.role === 'nhanvien' && !VIEW_ONLY && rightsOf(s, p, user.person).includes(right));
  return {
    edit,
    admin,
    /** Nhân viên đang xem, để các trang mở phần của người đó trước. Rỗng với người quản lý và tài khoản không gắn với ai, như máy chiếu TV. */
    me: user?.role === 'nhanvien' ? user.person : '',
    /** Quản trị chỉ lo tài khoản và database, không có phần dự án. */
    projects: edit || !admin,
    /** Sửa được ít nhất một phần của dự án này, phần nào thì xem `can`. */
    own,
    /** Làm được việc này với dự án. */
    can,
    /** Lưu được dự án `before` thành `after` không, khi một thao tác đổi nhiều phần cùng lúc. */
    may: (before: Project, after: Project) => edit || (!!user && !VIEW_ONLY && mayChange(user, { table: 'projects', id: before.id, before: before as unknown as Item, after: after as unknown as Item }, before as unknown as Item, s)),
    /** Chấm công được cho người này không: nhân viên chỉ tự chấm công của mình. Có `date` thì xét cả ngày đó đã khoá chưa. */
    duty: (person: string, date = '') => edit || (user?.role === 'nhanvien' && !VIEW_ONLY && !!user.person && person === user.person && staffMay(s, 'cong') && (!date || date >= dutyOpen(s, today()))),
    /** Có đủ dữ liệu của người này không. Trên Supabase, nhân viên chỉ tải được lịch của mình,
        nên không hiện dòng trống của người khác để khỏi tưởng họ rảnh. */
    sees: (person: string) => !CLOUD || user?.role !== 'nhanvien' || person === user.person,
    /** Có chấm công của người này không: nhân viên chỉ có của mình, trừ khi quản trị cho xem của nhau. */
    seesDuty: (person: string) => !CLOUD || user?.role !== 'nhanvien' || person === user.person || openDuties(s),
  };
}
