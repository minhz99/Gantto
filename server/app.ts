import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { canEdit, mayChange, ROLES, type Role, type User } from '../src/access';
import { ConflictError, TABLES, type Change } from '../src/changes';
import { InvalidError, type Account, type Database } from './database';

/** Đánh dấu trang do máy chủ này phục vụ, để giao diện biết phải đăng nhập thay vì lưu trong trình duyệt. */
export const SERVER_META = '<meta name="qlda-server" content="1">';
const MAX_BODY = 10 * 1024 * 1024;
const COOKIE = 'qlda';
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json',
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** Đọc sẵn toàn bộ giao diện vào bộ nhớ: không có đường dẫn nào từ ngoài chạm tới ổ đĩa. */
function readStatic(dist: string) {
  const files = new Map<string, { body: Buffer; type: string }>();
  for (const e of fs.readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const file = path.join(e.parentPath, e.name);
    const url = '/' + path.relative(dist, file).split(path.sep).join('/');
    let body = fs.readFileSync(file);
    if (url === '/index.html') body = Buffer.from(body.toString('utf8').replace('<head>', `<head>${SERVER_META}`));
    files.set(url, { body, type: TYPES[path.extname(e.name)] ?? 'application/octet-stream' });
  }
  return files;
}

export interface Options { db: Database; dist: string; /** Sau proxy HTTPS: tin X-Forwarded-For/Proto. */ trustProxy?: boolean }

export function createApp({ db, dist, trustProxy = false }: Options) {
  const files = readStatic(dist);
  const listeners = new Map<ServerResponse, string>();
  const tell = (event: 'db' | 'user', data: string | number) => {
    for (const res of listeners.keys()) res.write(`event: ${event}\ndata: ${data}\n\n`);
  };

  // ---------- Chặn dò mật khẩu ----------
  const fails = new Map<string, { n: number; until: number }>();
  const WINDOW = 15 * 60_000;
  const blocked = (key: string, max: number) => {
    const f = fails.get(key);
    if (f && f.until < Date.now()) fails.delete(key);
    return (fails.get(key)?.n ?? 0) >= max;
  };
  const fail = (key: string) => {
    if (fails.size > 10_000) for (const [k, f] of fails) if (f.until < Date.now()) fails.delete(k);
    fails.set(key, { n: (fails.get(key)?.n ?? 0) + 1, until: Date.now() + WINDOW });
  };

  const ip = (req: IncomingMessage) => (trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim())
    || req.socket.remoteAddress || '';
  const token = (req: IncomingMessage) => /(?:^|;\s*)qlda=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1] ?? '';
  const setCookie = (req: IncomingMessage, res: ServerResponse, value: string, maxAge: number) => {
    const secure = trustProxy && req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`);
  };
  /** Chỉ người ngồi tại máy chủ mới tạo được tài khoản đầu tiên. Kiểm tra cả Host để chặn trang lạ trỏ tên miền về localhost. */
  const atServer = (req: IncomingMessage) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    && !req.headers['x-forwarded-for'] && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '');

  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
    if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Yêu cầu không hợp lệ.');
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of req) {
      size += (part as Buffer).length;
      if (size > MAX_BODY) throw new HttpError(413, 'Dữ liệu gửi lên quá lớn.');
      parts.push(part as Buffer);
    }
    try {
      const v: unknown = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch { /* báo lỗi bên dưới */ }
    throw new HttpError(400, 'Yêu cầu không hợp lệ.');
  }

  const text = (v: unknown, label: string, max = 100) => {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s || s.length > max) throw new HttpError(422, `${label} không hợp lệ.`);
    return s;
  };
  const username = (v: unknown) => {
    const s = text(v, 'Tên đăng nhập', 40).toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(s)) throw new HttpError(422, 'Tên đăng nhập chỉ gồm chữ không dấu, số, dấu chấm và gạch.');
    return s;
  };
  const password = (v: unknown) => {
    if (typeof v !== 'string' || v.length < 8 || v.length > 200) throw new HttpError(422, 'Mật khẩu cần ít nhất 8 ký tự.');
    return v;
  };
  const role = (v: unknown): Role => {
    if (typeof v !== 'string' || !Object.hasOwn(ROLES, v)) throw new HttpError(422, 'Quyền không hợp lệ.');
    return v as Role;
  };
  const person = (v: unknown) => {
    if (v === '' || v === undefined) return '';
    if (!db.data.people.some(p => p.id === v)) throw new HttpError(422, 'Không tìm thấy người này trong danh sách nhân sự.');
    return String(v);
  };
  // Bỏ các ký tự dễ nhầm khi đọc cho nhau: 0/o, 1/l/i.
  const temporary = () => Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('');

  const publicUser = ({ active: _, ...u }: Account): User => u;

  async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
    const route = `${req.method} ${url.pathname}`;
    if (req.method !== 'GET') {
      // Chặn trang web khác gửi lệnh thay người dùng.
      const origin = req.headers.origin;
      if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.host) throw new HttpError(403, 'Yêu cầu không đến từ phần mềm này.');
    }
    const me = db.sessionUser(token(req));

    if (route === 'GET /api/me') {
      const empty = !db.accounts().length;
      return send(res, 200, { user: me && publicUser(me), setup: empty ? (atServer(req) ? 'here' : 'elsewhere') : '' });
    }
    if (route === 'POST /api/setup') {
      if (db.accounts().length) throw new HttpError(409, 'Đã có tài khoản quản trị.');
      if (!atServer(req)) throw new HttpError(403, 'Chỉ tạo được tài khoản đầu tiên ngay trên máy chạy phần mềm.');
      const b = await body(req);
      const id = await db.createUser({ username: username(b.username), name: text(b.name, 'Họ tên'), role: 'admin', person: '', password: password(b.password), mustChange: false }, true);
      const s = db.openSession(id);
      setCookie(req, res, s.token, s.maxAge);
      return send(res, 200, {});
    }
    if (route === 'POST /api/login') {
      const b = await body(req);
      const name = typeof b.username === 'string' ? b.username.trim().toLowerCase().slice(0, 40) : '';
      const pass = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
      const byName = `u:${name}|${ip(req)}`, byIp = `ip:${ip(req)}`;
      if (blocked(byName, 10) || blocked(byIp, 60)) throw new HttpError(429, 'Sai quá nhiều lần. Hãy thử lại sau 15 phút.');
      // Tính là sai trước khi kiểm tra, để gửi dồn nhiều yêu cầu cùng lúc cũng bị đếm.
      fail(byName); fail(byIp);
      const user = await db.checkPassword(name, pass);
      if (!user) throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu.');
      fails.delete(byName); fails.delete(byIp);
      const s = db.openSession(user.id);
      setCookie(req, res, s.token, s.maxAge);
      return send(res, 200, {});
    }

    if (!me) throw new HttpError(401, 'Bạn cần đăng nhập lại.');
    if (route === 'POST /api/logout') {
      db.closeSession(token(req));
      setCookie(req, res, '', 0);
      return send(res, 200, {});
    }
    if (route === 'POST /api/password') {
      const b = await body(req);
      const key = `pw:${me.id}`;
      if (blocked(key, 10)) throw new HttpError(429, 'Sai quá nhiều lần. Hãy thử lại sau 15 phút.');
      fail(key);
      if (!await db.checkPassword(me.username, String(b.current ?? ''))) throw new HttpError(422, 'Mật khẩu hiện tại không đúng.');
      fails.delete(key);
      const next = password(b.next);
      if (next === b.current) throw new HttpError(422, 'Mật khẩu mới phải khác mật khẩu cũ.');
      await db.setPassword(me.id, next, false);
      const s = db.openSession(me.id);
      setCookie(req, res, s.token, s.maxAge);
      return send(res, 200, {});
    }
    if (me.mustChange) throw new HttpError(403, 'Bạn cần đổi mật khẩu trước.');

    if (route === 'GET /api/db') return send(res, 200, { seq: db.seq, db: db.data });
    if (route === 'GET /api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      res.write(`event: db\ndata: ${db.seq}\n\n`);
      listeners.set(res, me.id);
      res.on('close', () => listeners.delete(res));
      return;
    }
    if (route === 'POST /api/changes') {
      const { changes } = await body(req);
      const item = (v: unknown, id: unknown) => v === null || (!!v && typeof v === 'object' && !Array.isArray(v) && (v as { id?: unknown }).id === id);
      const ok = Array.isArray(changes) && changes.length > 0 && changes.every(c => c && typeof c === 'object'
        && TABLES.includes(c.table) && typeof c.id === 'string' && c.id.length > 0 && c.id.length <= 100 && (c.before || c.after) && item(c.before, c.id) && item(c.after, c.id));
      if (!ok) throw new HttpError(400, 'Yêu cầu không hợp lệ.');
      const list = changes as Change[];
      if (new Set(list.map(c => `${c.table}/${c.id}`)).size !== list.length) throw new HttpError(400, 'Yêu cầu không hợp lệ.');
      if (!list.every(c => mayChange(me, c, db.current(c)))) throw new HttpError(403, 'Bạn không có quyền sửa mục này.');
      const from = db.seq;
      const saved = db.write(list, me);
      if (saved.length) tell('db', db.seq);
      return send(res, 200, { from, seq: db.seq, saved });
    }
    if (route === 'GET /api/log') {
      if (!canEdit(me)) throw new HttpError(403, 'Bạn không có quyền xem nhật ký.');
      const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
      return send(res, 200, { log: db.log(before) });
    }

    if (url.pathname === '/api/users' || url.pathname.startsWith('/api/users/')) {
      if (me.role !== 'admin') throw new HttpError(403, 'Chỉ quản trị mới quản lý được tài khoản.');
      if (route === 'GET /api/users') return send(res, 200, { users: db.accounts() });
      const b = await body(req);
      if (route === 'POST /api/users') {
        const pass = temporary();
        await db.createUser({ username: username(b.username), name: text(b.name, 'Họ tên'), role: role(b.role), person: person(b.person), password: pass, mustChange: true });
        return send(res, 200, { password: pass });
      }
      const id = url.pathname.slice('/api/users/'.length);
      if (!db.accounts().some(a => a.id === id)) throw new HttpError(404, 'Không tìm thấy tài khoản.');
      if (req.method === 'PUT') {
        db.updateUser(id, { name: text(b.name, 'Họ tên'), role: role(b.role), person: person(b.person), active: b.active === true });
        tell('user', id);
        return send(res, 200, {});
      }
      if (req.method === 'POST' && b.reset === true) {
        if (id === me.id) throw new HttpError(422, 'Hãy dùng mục Đổi mật khẩu cho tài khoản của bạn.');
        const pass = temporary();
        await db.setPassword(id, pass, true);
        tell('user', id);
        return send(res, 200, { password: pass });
      }
    }
    throw new HttpError(404, 'Không có mục này.');
  }

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      const name = url.pathname === '/' ? '/index.html' : url.pathname;
      const file = files.get(name);
      if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Không tìm thấy trang.');
      }
      res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.body.length,
        'Cache-Control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : file.body);
    } catch (e) {
      const [status, message] = e instanceof HttpError ? [e.status, e.message]
        : e instanceof ConflictError ? [409, 'Người khác vừa sửa mục này. Đã tải bản mới nhất, hãy xem rồi sửa lại.']
          : e instanceof InvalidError ? [422, e.message] : [500, 'Máy chủ gặp lỗi.'];
      if (status === 500) console.error(e);
      if (res.headersSent) return res.destroy();
      if (status === 413) res.setHeader('Connection', 'close');
      send(res, status, { error: message });
    }
  });
  // Giữ kết nối nhận thông báo không bị proxy hay trình duyệt đóng vì im lặng.
  const beat = setInterval(() => { for (const res of listeners.keys()) res.write(':\n\n'); }, 25_000);
  beat.unref();
  server.on('close', () => clearInterval(beat));
  return Object.assign(server, { stop: () => new Promise<void>(done => { server.close(() => done()); server.closeAllConnections(); }) });
}
