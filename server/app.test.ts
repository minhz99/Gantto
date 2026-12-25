import fs from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, assert, beforeEach, test } from 'vitest';
import { diff, type Change } from '../src/changes';
import { makeSeed } from '../src/seed';
import type { Db } from '../src/types';
import { createApp, SERVER_META } from './app';
import { Database } from './database';

const EMPTY: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], groups: [], settings: [] };
const seed = makeSeed('2026-12-24');
let dir: string, db: Database, app: ReturnType<typeof createApp>, port: number;

interface Reply { status: number; body: any; cookie: string; text: string }
// Dùng http.request vì cần tự đặt Host và Origin.
const call = (method: string, url: string, body?: unknown, o: { cookie?: string; headers?: Record<string, string> } = {}) =>
  new Promise<Reply>((ok, fail) => {
    const host = `localhost:${port}`;
    const req = request({ host: '127.0.0.1', port, method, path: url, headers: { Host: host, Origin: `http://${host}`, 'Content-Type': 'application/json', Cookie: o.cookie ?? '', ...o.headers } }, res => {
      let text = '';
      res.setEncoding('utf8').on('data', d => { text += d; }).on('end', () => {
        let json: unknown = null;
        try { json = JSON.parse(text); } catch { /* không phải JSON */ }
        ok({ status: res.statusCode ?? 0, body: json, text, cookie: (res.headers['set-cookie']?.[0] ?? '').split(';')[0] });
      });
    });
    req.on('error', fail);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
const setup = async () => (await call('POST', '/api/setup', { username: 'Minh', name: 'Minh', password: 'mat-khau-1' })).cookie;
const login = (username: string, password: string) => call('POST', '/api/login', { username, password });
const send = (changes: Change[], cookie: string) => call('POST', '/api/changes', { changes }, { cookie });
/** Tạo tài khoản và đổi luôn mật khẩu tạm. */
async function member(admin: string, role: string, person = '') {
  const { body } = await call('POST', '/api/users', { username: role, name: role, role, person }, { cookie: admin });
  const { cookie } = await login(role, body.password);
  return (await call('POST', '/api/password', { current: body.password, next: 'mat-khau-2' }, { cookie })).cookie;
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qlda-'));
  fs.mkdirSync(path.join(dir, 'dist'));
  fs.writeFileSync(path.join(dir, 'dist', 'index.html'), '<html><head><title>x</title></head></html>');
  db = new Database(path.join(dir, 'qlda.db'));
  app = createApp({ db, dist: path.join(dir, 'dist') });
  await new Promise<void>(ok => { app.listen(0, '127.0.0.1', ok); });
  port = (app.address() as AddressInfo).port;
});
afterEach(async () => { await app.stop(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('tài khoản đầu tiên chỉ tạo được tại máy chủ và chỉ một lần', async () => {
  const account = { username: 'a', name: 'A', password: 'mat-khau-1' };
  assert.equal((await call('GET', '/api/me')).body.setup, 'here');
  const rebind = { Host: 'evil.example', Origin: 'http://evil.example' };
  assert.equal((await call('POST', '/api/setup', account, { headers: rebind })).status, 403);
  assert.equal((await call('POST', '/api/setup', account, { headers: { 'X-Forwarded-For': '1.2.3.4' } })).status, 403);
  const both = await Promise.all([call('POST', '/api/setup', account), call('POST', '/api/setup', { ...account, username: 'b' })]);
  assert.deepEqual(both.map(r => r.status).filter(s => s === 200).length, 1);
  assert.equal((await call('POST', '/api/setup', account)).status, 409);
});

test('không đăng nhập thì không đọc, không ghi được gì', async () => {
  await setup();
  for (const url of ['/api/db', '/api/events', '/api/log', '/api/users']) assert.equal((await call('GET', url)).status, 401, url);
  assert.equal((await send(diff(EMPTY, seed), '')).status, 401);
  assert.equal((await send(diff(EMPTY, seed), 'qlda=sai')).status, 401);
});

test('chặn yêu cầu từ trang khác, tệp ngoài giao diện', async () => {
  const cookie = await setup();
  assert.equal((await call('POST', '/api/logout', {}, { cookie, headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await call('POST', '/api/changes', {}, { cookie, headers: { 'Content-Type': 'text/plain' } })).status, 415);
  for (const url of ['/../qlda.db', '/%2e%2e/qlda.db', '/..%2fqlda.db']) assert.equal((await call('GET', url)).status, 404, url);
  assert.include((await call('GET', '/')).text, SERVER_META);
});

test('dò mật khẩu bị chặn, kể cả gửi dồn cùng lúc', async () => {
  await setup();
  const tries = await Promise.all(Array.from({ length: 14 }, () => login('minh', 'sai-mat-khau')));
  assert.equal(tries.filter(r => r.status === 401).length, 10);
  assert.equal((await login('minh', 'mat-khau-1')).status, 429);
});

test('dữ liệu ghi xuống đĩa và còn nguyên khi mở lại', async () => {
  const cookie = await setup();
  assert.equal((await send(diff(EMPTY, seed), cookie)).status, 200);
  assert.deepEqual((await call('GET', '/api/db', undefined, { cookie })).body.db, seed);
  const file = path.join(dir, 'ban-sao.db');
  db.backup(file);
  const copy = new Database(file);
  assert.deepEqual(copy.data, seed);
  copy.close();
});

test('dữ liệu lưu trước khi có quyền xem và thông tin khách hàng mới vẫn mở và sửa được', async () => {
  const cookie = await setup();
  await send(diff(EMPTY, seed), cookie);
  db.sql.exec("UPDATE records SET json = json_remove(json, '$.shared', '$.viewers', '$.helpers', '$.phone', '$.auditYear', '$.auditBy', '$.firstAudit', '$.copies') WHERE tbl = 'projects'");
  db.sql.exec("UPDATE records SET json = json_remove(json, '$.products') WHERE tbl = 'projects' AND json_array_length(json, '$.products') = 0");
  const file = path.join(dir, 'cu.db');
  db.backup(file);
  const old = new Database(file);
  assert.deepEqual(old.data, { ...seed, projects: seed.projects.map(p => ({ ...p, helpers: [], auditYear: '', firstAudit: false, copies: 0 })) });
  old.close();
});

test('hai người sửa cùng lúc', async () => {
  const admin = await setup();
  await send(diff(EMPTY, seed), admin);
  const other = await member(admin, 'dieuphoi');
  const edit = (over: object) => diff(seed, { ...seed, projects: seed.projects.map((p, i) => (i ? p : { ...p, ...over })) });
  assert.equal((await send(edit({ note: 'một' }), admin)).status, 200);
  assert.equal((await send(edit({ address: 'hai' }), other)).status, 200);
  assert.equal((await send(edit({ note: 'ba' }), other)).status, 409);
  const { db: now } = (await call('GET', '/api/db', undefined, { cookie: admin })).body;
  assert.deepEqual([now.projects[0].note, now.projects[0].address], ['một', 'hai']);
  const { log } = (await call('GET', '/api/log', undefined, { cookie: admin })).body;
  assert.deepEqual(log.slice(0, 2).map((x: { name: string }) => x.name), ['dieuphoi', 'Minh']);
});

test('không ghi nửa chừng và không nhận dữ liệu hỏng', async () => {
  const cookie = await setup();
  await send(diff(EMPTY, seed), cookie);
  const before = db.seq;
  const good = diff(seed, { ...seed, people: seed.people.map((p, i) => (i ? p : { ...p, name: 'Mới' })) });
  const orphan: Change = { table: 'assignments', id: 'z', before: null, after: { id: 'z', person: 'khong-co', date: '2026-12-24', kind: 'nghi', project: '' } };
  assert.equal((await send([...good, orphan], cookie)).status, 422);
  assert.equal((await send([{ ...orphan, id: 'khac' }], cookie)).status, 400);
  assert.equal(db.seq, before);
  assert.deepEqual(db.data, seed);
});

test('quyền nhân viên và khoá tài khoản', async () => {
  const admin = await setup();
  await send(diff(EMPTY, seed), admin);
  const cookie = await member(admin, 'nhanvien', 'kt1');
  const first = (over: object) => diff(seed, { ...seed, projects: seed.projects.map((p, i) => (i ? p : { ...p, ...over })) });
  assert.equal((await send(first({ milestones: seed.projects[0].milestones.map(m => ({ ...m, done: '2026-12-24' })) }), cookie)).status, 200);
  assert.equal((await send(first({ note: 'x' }), cookie)).status, 200);
  assert.equal((await send(first({ tech: 'kt2' }), cookie)).status, 403);
  assert.equal((await send(diff(seed, { ...seed, projects: seed.projects.slice(1) }), cookie)).status, 403);
  assert.equal((await call('GET', '/api/users', undefined, { cookie })).status, 403);
  assert.equal((await call('GET', '/api/log', undefined, { cookie })).status, 403);
  const { users } = (await call('GET', '/api/users', undefined, { cookie: admin })).body;
  assert.notInclude(JSON.stringify(users), 'password');
  const [me, staff] = users;
  assert.equal((await call('PUT', `/api/users/${me.id}`, { ...me, role: 'nhanvien' }, { cookie: admin })).status, 422, 'phải còn quản trị');
  assert.equal((await call('PUT', `/api/users/${staff.id}`, { ...staff, active: false }, { cookie: admin })).status, 200);
  assert.equal((await call('GET', '/api/db', undefined, { cookie })).status, 401);
  assert.equal((await login('nhanvien', 'mat-khau-2')).status, 401);
});

test('mật khẩu tạm buộc phải đổi, đổi xong phiên cũ hết hiệu lực', async () => {
  const admin = await setup();
  const { body } = await call('POST', '/api/users', { username: 'moi', name: 'Mới', role: 'dieuphoi', person: '' }, { cookie: admin });
  const { cookie } = await login('moi', body.password);
  assert.equal((await call('GET', '/api/db', undefined, { cookie })).status, 403);
  assert.equal((await call('POST', '/api/password', { current: 'sai', next: 'mat-khau-2' }, { cookie })).status, 422);
  const next = (await call('POST', '/api/password', { current: body.password, next: 'mat-khau-2' }, { cookie })).cookie;
  assert.equal((await call('GET', '/api/db', undefined, { cookie })).status, 401);
  assert.equal((await call('GET', '/api/db', undefined, { cookie: next })).status, 200);
});
