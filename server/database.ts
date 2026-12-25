import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { Role, User } from '../src/access';
import { apply, TABLES, type Change, type Item } from '../src/changes';
import { validate } from '../src/logic';
import { upgrade, upgradeSettings } from '../src/migrate';
import { EARLIER } from '../src/settings';
import type { Db } from '../src/types';

const SESSION_DAYS = 30;
export interface Account extends User { active: boolean }
export class InvalidError extends Error {}

type Row = Record<string, string | number | null>;
const account = (r: Row): Account => ({
  id: String(r.id), username: String(r.username), name: String(r.name), role: r.role as Role,
  person: String(r.person), mustChange: r.must_change === 1, active: r.active === 1,
});

// ---------- Mật khẩu ----------

const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, fail) =>
  scrypt(password.normalize('NFC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key))));
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}.${(await derive(password, salt)).toString('base64')}`;
}
async function verify(password: string, stored: string) {
  const [salt, key] = stored.split('.').map(x => Buffer.from(x, 'base64'));
  return timingSafeEqual(await derive(password, salt), key);
}
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export class Database {
  readonly sql: DatabaseSync;
  /** Bản trong bộ nhớ, luôn khớp với đĩa vì chỉ một tiến trình ghi. */
  data: Db;
  seq: number;
  #dummy = hashPassword(randomUUID());

  constructor(file: string) {
    this.sql = new DatabaseSync(file);
    this.sql.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS records (tbl TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, UNIQUE (tbl, id));
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL,
        person TEXT NOT NULL DEFAULT '', password TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS log (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user TEXT NOT NULL, name TEXT NOT NULL,
        tbl TEXT NOT NULL, id TEXT NOT NULL, before TEXT, after TEXT);
    `);
    this.data = this.#load();
    this.seq = Number(this.sql.prepare('SELECT coalesce(max(seq), 0) AS n FROM log').get()?.n);
  }

  #load(): Db {
    const db: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], groups: [], settings: [] };
    for (const r of this.sql.prepare('SELECT tbl, json FROM records ORDER BY rowid').all()) {
      const table = TABLES.find(t => t === r.tbl);
      if (table) {
        const x = JSON.parse(String(r.json));
        (db[table] as unknown[]).push(table === 'projects' ? upgrade(x) : table === 'settings' ? upgradeSettings(x) : x);
      }
    }
    if (db.projects.length && !db.settings.length) db.settings.push(EARLIER); // máy chủ này chỉ có công ty dùng từ trước
    return db;
  }

  #transaction<T>(work: () => T): T {
    this.sql.exec('BEGIN IMMEDIATE');
    try {
      const out = work();
      this.sql.exec('COMMIT');
      return out;
    } catch (e) {
      this.sql.exec('ROLLBACK');
      throw e;
    }
  }

  // ---------- Dữ liệu ----------

  current = (c: Change): Item | null =>
    (this.data[c.table] as unknown as Item[]).find(x => x.id === c.id) ?? null;

  /** Ghi cả nhóm thay đổi hoặc không ghi gì. Trả về các bản ghi sau khi ghép. */
  write(changes: Change[], user: User) {
    const next = apply(this.data, changes);
    const error = validate(next);
    if (error) throw new InvalidError(error);
    const old = new Map(TABLES.map(t => [t, new Map((this.data[t] as unknown as Item[]).map(x => [x.id, x]))]));
    const fresh = new Map(TABLES.map(t => [t, new Map((next[t] as unknown as Item[]).map(x => [x.id, x]))]));
    const put = this.sql.prepare('INSERT INTO records (tbl, id, json) VALUES (?, ?, ?) ON CONFLICT (tbl, id) DO UPDATE SET json = excluded.json');
    const drop = this.sql.prepare('DELETE FROM records WHERE tbl = ? AND id = ?');
    const note = this.sql.prepare('INSERT INTO log (at, user, name, tbl, id, before, after) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const at = new Date().toISOString();
    let seq = this.seq;
    const saved: Change[] = this.#transaction(() => changes.flatMap(({ table, id }) => {
      const before = old.get(table)?.get(id) ?? null, after = fresh.get(table)?.get(id) ?? null;
      if (before === after) return [];
      if (after) put.run(table, id, JSON.stringify(after)); else drop.run(table, id);
      seq = Number(note.run(at, user.id, user.name, table, id, before && JSON.stringify(before), after && JSON.stringify(after)).lastInsertRowid);
      return [{ table, id, before, after }];
    }));
    this.data = next;
    this.seq = seq;
    return saved;
  }

  log(before: number, limit = 100) {
    return this.sql.prepare('SELECT * FROM log WHERE seq < ? ORDER BY seq DESC LIMIT ?').all(before, limit).map(r => ({
      seq: Number(r.seq), at: String(r.at), name: String(r.name), table: String(r.tbl), id: String(r.id),
      before: r.before ? JSON.parse(String(r.before)) as Item : null, after: r.after ? JSON.parse(String(r.after)) as Item : null,
    }));
  }

  backup(file: string) { this.sql.prepare('VACUUM INTO ?').run(file); }
  close() { this.sql.close(); }

  // ---------- Tài khoản ----------

  accounts = () => this.sql.prepare('SELECT * FROM users ORDER BY rowid').all().map(r => account(r as Row));

  async createUser(u: { username: string; name: string; role: Role; person: string; password: string; mustChange: boolean }, onlyFirst = false) {
    const password = await hashPassword(u.password);
    // Kiểm tra lại sau khi băm mật khẩu, vì trong lúc chờ có thể đã có người khác tạo xong.
    if (onlyFirst && this.accounts().length) throw new InvalidError('Đã có tài khoản quản trị.');
    if (this.accounts().some(a => a.username === u.username)) throw new InvalidError('Tên đăng nhập này đã có.');
    const id = randomUUID();
    this.sql.prepare('INSERT INTO users (id, username, name, role, person, password, must_change) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, u.username, u.name, u.role, u.person, password, u.mustChange ? 1 : 0);
    return id;
  }

  updateUser(id: string, v: { name: string; role: Role; person: string; active: boolean }) {
    this.#transaction(() => {
      this.sql.prepare('UPDATE users SET name = ?, role = ?, person = ?, active = ? WHERE id = ?').run(v.name, v.role, v.person, v.active ? 1 : 0, id);
      if (!this.accounts().some(a => a.active && a.role === 'admin')) throw new InvalidError('Phải còn ít nhất một tài khoản quản trị đang hoạt động.');
      if (!v.active) this.sql.prepare('DELETE FROM sessions WHERE user = ?').run(id);
    });
  }

  /** Đổi mật khẩu và đăng xuất mọi thiết bị của người này. */
  async setPassword(id: string, password: string, mustChange: boolean) {
    const hash = await hashPassword(password);
    this.#transaction(() => {
      this.sql.prepare('UPDATE users SET password = ?, must_change = ? WHERE id = ?').run(hash, mustChange ? 1 : 0, id);
      this.sql.prepare('DELETE FROM sessions WHERE user = ?').run(id);
    });
  }

  async checkPassword(username: string, password: string): Promise<Account | null> {
    const r = this.sql.prepare('SELECT * FROM users WHERE username = ?').get(username) as Row | undefined;
    // Không có tài khoản vẫn băm một lần, để thời gian trả lời không lộ tên nào có thật.
    const ok = await verify(password, r ? String(r.password) : await this.#dummy);
    return ok && r?.active === 1 ? account(r) : null;
  }

  openSession(user: string) {
    const token = randomBytes(32).toString('base64url');
    this.sql.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    this.sql.prepare('INSERT INTO sessions (token, user, expires) VALUES (?, ?, ?)').run(tokenHash(token), user, Date.now() + SESSION_DAYS * 864e5);
    return { token, maxAge: SESSION_DAYS * 86400 };
  }
  closeSession(token: string) { this.sql.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash(token)); }
  sessionUser(token: string): Account | null {
    const r = this.sql.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user WHERE s.token = ? AND s.expires > ? AND u.active = 1')
      .get(tokenHash(token), Date.now()) as Row | undefined;
    return r ? account(r) : null;
  }
}
