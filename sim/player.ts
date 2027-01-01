// Một người dùng với một máy: chạy ứng dụng thật trong môi trường riêng, có bộ nhớ máy, mạng và đồng hồ riêng.
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build, type Rollup } from 'vite';
import type { Change, Item } from '../src/changes';
import type { Db } from '../src/types';
import type { App } from './client';
import { fakeIndexedDB } from './idb';
import { until, USER_PASSWORD, type Stack } from './stack';

const HOST = 'https://bo-thu.invalid', here = (f: string) => fileURLToPath(new URL(f, import.meta.url));
/** Ứng dụng hẹn giờ tính bằng phút, bộ thử cho đồng hồ hẹn chạy nhanh chừng này lần. */
const FASTER = 60;

const bundles = new Map<string, Promise<vm.Script>>();
/** 'admin' là Gantto Admin, không kèm bản web để khỏi phải dựng trước. */
type Mode = 'app' | 'admin' | 'web';
function bundle(mode: Mode) {
  const make = async () => {
    process.env.QLDA_SUPABASE_URL = HOST;
    process.env.QLDA_SUPABASE_KEY = 'sb_publishable_bo_thu_tu_dong';
    const [out] = await build({
      mode: mode === 'admin' ? 'app' : mode, ...(mode === 'admin' ? { define: { __EDITION__: '"admin"' } } : {}), configFile: here('../vite.config.ts'), logLevel: 'error', resolve: { alias: [{ find: /^react$/, replacement: here('./react.ts') }] },
      build: { write: false, minify: false, lib: { entry: here('./client.ts'), name: 'GANTTO', formats: ['iife'] } },
    }) as Rollup.RollupOutput[];
    const code = out.output.find(f => f.type === 'chunk')!.code;
    return new vm.Script(`${code}\n;globalThis.GANTTO = GANTTO;`, { filename: `gantto-${mode}.js` });
  };
  const made = bundles.get(mode) ?? make();
  bundles.set(mode, made);
  return made;
}

/** Bộ nhớ của một máy, còn nguyên khi phần mềm bị tắt ngang. */
class Disk {
  items = new Map<string, string>();
  onWrite = (_key: string, _value: string | null) => {};
  getItem = (k: string) => this.items.get(k) ?? null;
  setItem = (k: string, v: string) => { this.items.set(k, String(v)); this.onWrite(k, String(v)); };
  removeItem = (k: string) => { this.items.delete(k); this.onWrite(k, null); };
}

const WAITING = 'quan-ly-du-an/cho-gui/';
/** Chuyện xảy ra với hàng chờ gửi của một máy, theo đúng thứ tự: thêm một nhóm thay đổi, một nhóm rời hàng chờ, màn hình vẽ lại. */
export type Entry = { /** Hai chuyện cùng số thì xảy ra liền nhau trong cùng một lượt chạy. */ turn: number } & ({ kind: 'add' | 'gone'; user: string; batch: Change[] } | { kind: 'screen'; notice: string });
type Bare<T> = T extends unknown ? Omit<T, 'turn'> : never;

export interface Net {
  /** Mất mạng hẳn. */
  down: boolean;
  /** Tỉ lệ yêu cầu không tới được máy chủ, máy chủ làm xong mà câu trả lời không về, và máy chủ báo lỗi tạm thời. */
  lost: number; mute: number; sick: number;
  /** Chậm tối đa bao nhiêu mili giây mỗi chiều. */
  slow: number;
}
export const GOOD: Net = { down: false, lost: 0, mute: 0, sick: 0, slow: 0 };
export type State = ReturnType<App['useStore']>;
/** Việc sẽ xảy ra với lần gọi máy chủ kế tiếp có tên này. */
type Fault = { name: string; kind: 'lost' | 'mute' | 'hold' | 'full'; gate?: Promise<void>; hit: () => void };

export class Player {
  disk = new Disk(); net: Net = { ...GOOD };
  /** null là trình duyệt chặn IndexedDB. */
  idb: ReturnType<typeof fakeIndexedDB> | null = fakeIndexedDB();
  /** Mọi thông báo đã hiện trên màn hình. */
  notices: string[] = [];
  /** Sổ ghi mọi thay đổi đã đi qua hàng chờ của máy này, để cuối cùng đối chiếu với máy chủ. */
  book: Entry[] = [];
  /** Số thay đổi gửi trong mỗi lần lưu. */
  sent: number[] = [];
  app!: App;
  private faults: Fault[] = [];
  private life = 0;
  private wake: (() => void)[] = [];
  private get!: () => State;
  readonly name: string; readonly email: string;
  private stack: Stack; private rnd: () => number; private mode: Mode;
  constructor(stack: Stack, email: string, { rnd = Math.random, mode = 'app' as Mode, name = email } = {}) {
    this.stack = stack; this.email = email; this.rnd = rnd; this.mode = mode; this.name = name;
    const seen = new Map<string, Change[][]>();
    this.disk.onWrite = (key, value) => {
      if (!key.startsWith(WAITING)) return;
      const user = key.slice(WAITING.length), was = seen.get(user) ?? [], now = JSON.parse(value ?? '[]') as Change[][], left = now.map(b => JSON.stringify(b));
      const gone = was.filter(b => { const at = left.indexOf(JSON.stringify(b)); if (at >= 0) left.splice(at, 1); return at < 0; });
      const added = left.map(b => JSON.parse(b) as Change[]);
      seen.set(user, now);
      // Nhóm quá lớn được chia đôi rồi gửi tiếp: vẫn là những thay đổi đó.
      const parts = new Set(added.flat().map(c => JSON.stringify(c)));
      for (const batch of gone) if (!batch.every(c => parts.has(JSON.stringify(c)))) this.write({ kind: 'gone', user, batch });
      for (const batch of added) this.write({ kind: 'add', user, batch });
    };
  }

  private turn = 0;
  private write(e: Bare<Entry>) {
    this.book.push({ ...e, turn: this.turn } as Entry);
    queueMicrotask(() => { this.turn++; });
  }

  /** Mở phần mềm. Đang mở thì tắt ngang trước, như mất điện. */
  async open() {
    this.kill();
    const life = this.life, alive = () => life === this.life, timers = new Set<NodeJS.Timeout>();
    const hear = (_: string, f: () => void) => { this.wake.push(f); };
    this.wake = [];
    // Hẹn giờ dài thì rút ngắn, hẹn giờ ngắn thì giữ để không quay vòng liên tục. Phần mềm đã tắt thì mọi hẹn giờ của nó cũng hết.
    const short = (ms = 0) => (ms <= 20 ? ms : Math.max(20, ms / FASTER));
    const later = (every: boolean) => (f: () => void, ms?: number) => {
      const go = () => { if (!alive()) return clearInterval(t); if (!every) timers.delete(t); f(); }, t = every ? setInterval(go, short(ms)) : setTimeout(go, short(ms));
      timers.add(t);
      return t;
    };
    const cancel = (t?: NodeJS.Timeout) => { if (t) { clearTimeout(t); timers.delete(t); } };
    let heard = false;
    const seat = { disk: this.disk, session: new Disk() };
    const world: Record<string, unknown> = {
      console: { ...console, warn() {}, info() {}, debug() {} },
      setTimeout: later(false), setInterval: later(true), clearTimeout: cancel, clearInterval: cancel, queueMicrotask,
      fetch: (url: string | URL | Request, init?: RequestInit) => this.call(url, init, alive),
      URL, URLSearchParams, Headers, Request, Response, Blob, FormData, AbortController, AbortSignal, DOMException, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, ReadableStream, Event, EventTarget, crypto, atob, btoa, structuredClone, performance,
      WebSocket: class { readyState = 0; close() {} send() {} addEventListener() {} removeEventListener() {} }, // kênh báo thay đổi không nối được, chỉ còn cách hỏi định kỳ và nudge()
      ...(this.idb ? { indexedDB: this.idb } : {}), localStorage: seat.disk, sessionStorage: seat.session, navigator: { userAgent: 'bo-thu' }, location: new URL(`${HOST}/`),
      document: { documentElement: { dataset: {}, style: {} }, hidden: false, addEventListener: hear, removeEventListener() {}, querySelector: () => null },
      addEventListener: (kind: string, f: () => void) => { if (kind === 'online') hear(kind, f); }, removeEventListener() {},
      onStore: (listen: (f: () => void) => unknown, get: () => unknown) => {
        if (heard) return;
        heard = true;
        this.get = get as () => State;
        listen(() => { if (!alive()) return; const { notice } = this.state; this.write({ kind: 'screen', notice }); if (!notice) return; this.notices.push(notice); this.app.dismiss(); }); // người dùng đọc rồi đóng thông báo ngay
      },
    };
    world.window = world.self = world;
    const context = vm.createContext(world);
    (await bundle(this.mode)).runInContext(context);
    this.app = (world as { GANTTO: App }).GANTTO;
    this.app.useStore();
    await until(`${this.name} mở phần mềm`, () => this.state.phase !== 'loading');
  }
  /** Tắt ngang: việc đang làm dở mất hết, chỉ còn những gì đã ghi trên máy. */
  kill() { this.life++; }

  get state(): State { return this.get(); }
  get db(): Db { return this.state.db; }

  async login(email = this.email) {
    await (await this.app.backend).login(email, USER_PASSWORD);
    await this.app.connect();
    await until(`${this.name} đăng nhập`, () => this.state.phase === 'ready' && this.state.user);
  }
  /** Điện thoại vào bằng mã đã được cho phép, thay phần quét mã QR. */
  async pair(owner: Player) {
    const secret = (c: string) => c.repeat(43), code = secret('m') + this.rnd(), phone = secret('p') + this.rnd(), b = await owner.app.backend;
    const id = await b.pairStart(code);
    const [{ number }] = await this.stack.sql<{ number: string }>(`select public.pair_scan('${code}', '${phone}', 'Điện thoại thử') as number`);
    await b.pairAnswer(id, number, true);
    if (await (await this.app.backend).pairEnter(code, phone) !== 'in') throw new Error('Điện thoại không vào được.');
    await this.app.connect();
    await until(`${this.name} vào bằng điện thoại`, () => this.state.phase === 'ready' && this.state.user);
  }

  /** Kênh báo thay đổi vừa kêu, hoặc máy vừa có mạng lại. */
  nudge() { for (const f of this.wake) f(); }
  /** Lần gọi `name` kế tiếp: không tới nơi (lost), tới nơi mà không có trả lời (mute), bị giữ lại tới khi thả (hold), hoặc bị từ chối vì database đầy (full). `hit` xong khi việc đó đã xảy ra. */
  next(name: string, kind: Fault['kind']) {
    let hit!: () => void, release!: () => void;
    const done = new Promise<void>(r => { hit = r; }), gate = new Promise<void>(r => { release = r; });
    this.faults.push({ name, kind, gate, hit });
    return { hit: done, release };
  }

  private async call(input: string | URL | Request, init: RequestInit | undefined, alive: () => boolean): Promise<Response> {
    const url = new URL(input instanceof Request ? input.url : String(input)), name = url.pathname.split('/').at(-1)!, net = this.net;
    const cut = () => new TypeError('fetch failed'), wait = () => (net.slow ? new Promise(r => setTimeout(r, this.rnd() * net.slow)) : null);
    const over = () => (alive() ? null : new Promise<never>(() => {})); // phần mềm đã tắt thì không ai nhận câu trả lời nữa
    const at = this.faults.findIndex(f => f.name === name), fault = at < 0 ? null : this.faults.splice(at, 1)[0];
    await over();
    await wait();
    if (net.down || this.rnd() < net.lost || fault?.kind === 'lost') { fault?.hit(); throw cut(); }
    if (fault?.kind === 'hold') { fault.hit(); await fault.gate; }
    if (fault?.kind === 'full') { fault.hit(); return Response.json({ code: '25006', message: 'cannot execute INSERT in a read-only transaction' }, { status: 405 }); }
    if (this.rnd() < net.sick) return new Response('{"message":"upstream"}', { status: 503, headers: { 'Content-Type': 'application/json' } });
    const [, kind, ...rest] = url.pathname.split('/');
    if (kind === 'functions') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { pair?: string; phone?: string };
      const [{ r }] = await this.stack.sql<{ r: { state: string; email?: string } }>(`select public.pair_claim('${body.pair}', '${body.phone}') as r`);
      return Response.json(r.email ? { state: r.state, ticket: await this.stack.ticket(r.email) } : r);
    }
    const headers = new Headers(init?.headers), body = init?.body;
    // Cổng của Supabase bỏ khoá công khai khỏi phần xác thực, chỉ chuyển token của người đăng nhập.
    if (headers.get('Authorization')?.includes('sb_publishable_')) headers.delete('Authorization');
    if (name === 'save') this.sent.push((JSON.parse(String(body)) as { changes: Change[] }).changes.length);
    const target = `${kind === 'auth' ? this.stack.auth : this.stack.rest}/${rest.slice(1).join('/')}${url.search}`;
    const answer = await fetch(target, { method: init?.method, headers, body }), text = await answer.text();
    await wait();
    await over();
    if (net.down || this.rnd() < net.mute || fault?.kind === 'mute') { fault?.hit(); throw cut(); }
    return new Response([204, 304].includes(answer.status) ? null : text, { status: answer.status, headers: answer.headers });
  }

  /** Sửa một dòng như biểu mẫu trên màn hình. */
  edit<T extends 'projects' | 'people' | 'trips' | 'customers' | 'assignments' | 'duties' | 'groups' | 'settings'>(table: T, id: string, over: Partial<Db[T][number]>) {
    this.app.update(db => ({ ...db, [table]: (db[table] as unknown as Item[]).map(x => (x.id === id ? { ...x, ...over } : x)) }));
  }
  find<T extends 'projects' | 'people' | 'trips' | 'customers' | 'assignments' | 'duties'>(table: T, id: string) { return (db => (db[table] as unknown as Item[]).find(x => x.id === id) as unknown as Db[T][number] | undefined)(this.db); }
  /** Chờ gửi xong hết và thấy đúng bản mới nhất. Máy chạy thử chậm thì hàng chờ vẫn vơi dần, nên chỉ coi là hỏng khi nó đứng yên 20 giây. */
  async settled() {
    let why = '';
    const check = async () => {
      this.nudge();
      const { unsaved, online, phase } = this.state;
      if (unsaved || !online || phase !== 'ready') { why = `còn ${unsaved} nhóm chưa gửi, ${online ? 'có' : 'mất'} mạng, đang ở ${phase}`; return false; }
      const [{ n }] = await this.stack.sql<{ n: number }>('select coalesce(max(seq), 0)::int as n from private.log'), fresh = await (await this.app.backend).load(-1, this.db);
      const mine = table(this.db), theirs = table(fresh.db), off = TABLES.flatMap(t => [...new Set([...Object.keys(mine[t]), ...Object.keys(theirs[t])])].filter(id => JSON.stringify(mine[t][id]) !== JSON.stringify(theirs[t][id])).map(id => `${t} ${id}`));
      why = `lệch máy chủ ở ${off.slice(0, 5).join(', ') || 'phiên bản'}`;
      return fresh.seq === n && !this.state.unsaved && !off.length;
    };
    for (let left = Infinity; ;) {
      try { return await until('khớp máy chủ', check, 20_000); } catch (e) {
        if (this.state.unsaved >= left || !this.state.unsaved) throw new Error(`${this.name}: ${why || (e as Error).message}`);
        left = this.state.unsaved;
      }
    }
  }
}

const TABLES = ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] as const;
const stable = (v: unknown): unknown => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, stable(x)])) : v);
/** Nội dung của cả bộ dữ liệu, không kể thứ tự dòng và thứ tự cột. */
export const table = (db: Db): Record<string, Record<string, unknown>> => Object.fromEntries(TABLES.map(t => [t, Object.fromEntries((db[t] as unknown as Item[]).map(x => [x.id, stable(x)] as const).sort(([a], [b]) => (a < b ? -1 : 1)))]));
export const text = (db: Db) => JSON.stringify(table(db));
