// Bản web giữ lại dữ liệu lần tải gần nhất, để mở lúc mất mạng vẫn thấy lịch và chấm công được, và mở lúc có mạng thì chỉ tải phần mới.
// Chỉ một bản cho người đang dùng điện thoại này. Đăng xuất hoặc bị gỡ điện thoại là xoá.
// Nằm trong IndexedDB vì dữ liệu nhiều năm vượt quá chỗ của localStorage, nơi còn phải chứa hàng chờ chưa gửi (outbox.ts) và phiên đăng nhập.
import type { User } from './access';
import { TABLES } from './changes';
import { CLOUD } from './backend';
import { sessionStore } from './personal';
import type { Db, Site } from './types';

/** Chỗ của các bản web trước đây, và là chỗ dự phòng khi trình duyệt chặn IndexedDB. Ghi được vào IndexedDB là xoá, nên còn bản nào ở đây thì bản đó mới nhất. */
const OLD = 'quan-ly-du-an/ban-gan-nhat';
/** Có dấu này là đã đăng xuất mà bản đã lưu có thể chưa kịp xoá: không được dùng bản đó. */
const GONE = 'quan-ly-du-an/ban-gan-nhat-bo';
const WAIT_MS = 4000;
/** `version`: phiên bản web đã ghi. `full`: lần gần nhất tải đủ từ đầu. */
interface Last { user: User; seq: number; db: Db; others: Site[]; version: string; full: number }
export interface Disk { get(): Promise<unknown>; put(v: unknown): Promise<void>; drop(): Promise<void> }

let opened: Promise<IDBDatabase> | null = null;
const open = () => (opened ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('gantto', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('ban-gan-nhat');
  r.onsuccess = () => {
    // Trình duyệt tự đóng, hoặc thẻ khác cần nâng cấp: lần sau mở lại.
    r.result.onclose = () => { opened = null; };
    r.result.onversionchange = () => { r.result.close(); opened = null; };
    ok(r.result);
  };
  r.onerror = () => no(r.error);
}).catch(e => { opened = null; throw e; }));
async function run(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest): Promise<unknown> {
  const t = (await open()).transaction('ban-gan-nhat', mode), r = ask(t.objectStore('ban-gan-nhat'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
}
const browser: Disk = {
  get: () => run('readonly', s => s.get('1')),
  put: async v => { await run('readwrite', s => s.put(v, '1')); },
  drop: async () => { await run('readwrite', s => s.delete('1')); },
};

const quiet = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };
const good = (x: unknown): Last | null => {
  const v = x as Partial<Last> | null | undefined, db = v?.db as Db | undefined;
  if (!v?.user || typeof v.user.id !== 'string' || typeof v.seq !== 'number' || !Array.isArray(v.others)) return null;
  return db?.version === 2 && TABLES.every(t => Array.isArray(db[t])) ? { user: v.user, seq: v.seq, db, others: v.others, version: v.version ?? '', full: v.full ?? 0 } : null;
};

/** Có trình duyệt mở IndexedDB mà không bao giờ trả lời. Quá giờ thì coi như hỏng, để việc sau, nhất là đăng xuất, không phải chờ mãi. */
const soon = <T>(p: Promise<T>) => new Promise<T>((ok, no) => {
  const t = setTimeout(() => no(new Error('IndexedDB không trả lời.')), WAIT_MS);
  p.then(ok, no).finally(() => clearTimeout(t));
});

/** `may` hỏi người đó còn đăng nhập không: thẻ khác của trình duyệt có thể vừa đăng xuất mà thẻ này chưa biết. */
export function keeper(raw: Disk, may: (user: string) => boolean = () => true) {
  const disk: Disk = { get: () => soon(raw.get()), put: v => soon(raw.put(v)), drop: () => soon(raw.drop()) };
  // Mọi lượt ghi và xoá nối đuôi nhau, nên lượt xoá luôn đến sau những lượt ghi bắt đầu trước nó.
  let line: Promise<unknown> = Promise.resolve(), next: Last | null = null, turn = 0;
  const add = (job: () => Promise<void>) => { const done = line.then(job).catch(() => {}); line = done; return done; }; // không ghi được thì thôi, lần sau mở lúc có mạng
  return {
    /** Gọi dồn dập thì chỉ ghi bản cuối. */
    remember(v: Last): Promise<void> {
      const mine = turn;
      next = v;
      return add(async () => {
        if (next !== v || !may(v.user.id)) return; // có bản mới hơn đang chờ, hoặc đã đăng xuất
        const saved = await disk.put(v).then(() => true, () => false);
        if (mine !== turn) return;
        if (!may(v.user.id)) { if (saved) await disk.drop(); return; } // đăng xuất ở thẻ khác đúng lúc đang ghi
        if (saved) quiet(() => { localStorage.removeItem(OLD); localStorage.removeItem(GONE); });
        else quiet(() => { localStorage.setItem(OLD, JSON.stringify(v)); localStorage.removeItem(GONE); });
      });
    },
    async recall(): Promise<Last | null> {
      if (quiet(() => localStorage.getItem(GONE))) return null;
      const spare = quiet(() => good(JSON.parse(localStorage.getItem(OLD) ?? 'null')));
      if (spare) return spare;
      // Lượt ghi đang chờ cũng có thể lâu, nên cả lần đọc này có giờ riêng, để màn hình không đứng.
      const late = new Promise<null>(r => { setTimeout(() => r(null), WAIT_MS); });
      return good(await Promise.race([line.then(() => disk.get()).catch(() => null), late]));
    },
    /** Từ lúc gọi là không đọc lại được nữa, kể cả khi trang bị đóng trước lúc xoá xong. */
    forget(): Promise<void> {
      turn++;
      next = null;
      quiet(() => { localStorage.removeItem(OLD); localStorage.setItem(GONE, '1'); });
      const mine = turn;
      return add(async () => { await disk.drop(); if (mine === turn) quiet(() => localStorage.removeItem(GONE)); });
    },
  };
}
/** Tên do thư viện Supabase đặt, mọi thẻ của trình duyệt dùng chung. Không đọc được phiên thì coi là còn. */
const TOKEN = CLOUD?.url ? `sb-${new URL(CLOUD.url).hostname.split('.')[0]}-auth-token` : '';
const signedIn = (user: string) => {
  const raw = TOKEN && quiet(() => sessionStore.getItem(TOKEN));
  if (!raw) return !TOKEN;
  const id = quiet(() => (JSON.parse(raw) as { user?: { id?: string } }).user?.id);
  return !id || id === user;
};
export const { remember, recall, forget } = keeper(browser, signedIn);
