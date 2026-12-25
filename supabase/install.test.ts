// Cài và nâng cấp qua Management API giả, nhưng SQL chạy thật trên Postgres nhúng.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { assert, test } from 'vitest';
import { codeOf, linkOf, savedLink } from '../src/connection';
import { apiCall, closeDoor, findCompanies, InstallError, openDoor, recover, setUp, temporary, upgrade, type Call, type Sources } from '../src/install';
import { STUBS } from './stubs';

const dir = new URL('./migrations/', import.meta.url);
const sources: Sources = { migrations: fs.readdirSync(dir).sort().map(f => ({ name: f.replace('.sql', ''), sql: fs.readFileSync(new URL(f, dir), 'utf8') })), accounts: 'code' };
const REF = 'abcdefghijklmnopqrst', KEY = 'sb_publishable_abcdefghijk_123';
const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status });

async function supabase(before = 0) {
  const pg = new PGlite();
  await pg.exec(STUBS);
  await pg.exec('alter table auth.users alter column id set default gen_random_uuid()');
  for (const m of sources.migrations.slice(0, before)) await pg.exec(m.sql);
  const auth: Record<string, unknown> = { disable_signup: false }, calls: string[] = [];
  let sick = 2;
  const send = (async (url: string, init: RequestInit) => {
    const { host, pathname } = new URL(url), body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push(`${init.method} ${pathname}`);
    if (host === `${REF}.supabase.co`) {
      if (auth.disable_signup) return json(422, { error_code: 'signup_disabled' });
      await pg.query('insert into auth.users (email) values ($1)', [body.email]);
      return json(200, {});
    }
    assert.equal(host, 'api.supabase.com');
    if ((init.headers as Record<string, string>).Authorization !== 'Bearer sbp_dung') return json(401, { message: 'Unauthorized' });
    if (pathname === '/v1/projects') return init.method === 'POST' ? json(201, { ref: REF }) : json(200, [{ ref: REF, name: 'x', status: 'ACTIVE_HEALTHY' }]);
    const what = pathname.replace(`/v1/projects/${REF}`, '');
    if (what === '/health') return json(200, ['db', 'auth'].map(name => ({ name, status: sick-- > 0 ? 'COMING_UP' : 'ACTIVE_HEALTHY' })));
    if (what === '/database/query') try { return json(201, (await pg.transaction(tx => tx.exec(body.query))).at(-1)?.rows ?? []); } catch (e) { return json(400, { message: (e as Error).message }); }
    if (what === '/functions/deploy') { assert.equal(JSON.parse(body.get('metadata')).entrypoint_path, 'index.ts'); assert.equal(await body.get('file').text(), 'code'); return json(201, {}); }
    if (what === '/api-keys') return json(200, [{ type: 'legacy', api_key: 'x' }, { type: 'secret', api_key: 'sb_secret_···' }, { type: 'publishable', api_key: KEY }]);
    if (what === '/config/auth') { Object.assign(auth, body); return json(200, {}); }
    if (what === '/config/realtime') { assert.deepEqual(body, { private_only: true }); return json(204, null); }
    return json(404, { message: what });
  }) as typeof fetch;
  const rows = async (sql: string) => (await pg.query<Record<string, unknown>>(sql)).rows;
  return { pg, send, auth, calls, rows, call: apiCall('sbp_dung', send) };
}
const admin = { name: "Người 'Quản' Trị", email: 'Sep@Vi-Du.vn', password: 'mat-khau-dai' };
const fast = async () => {};

test('cài mới từ đầu đến cuối, chạy lại không làm gì thêm', async () => {
  const s = await supabase(), seen: string[] = [];
  let made = '';
  const tools = { call: s.call, sources, send: s.send, on: (x: string) => seen.push(x), wait: fast };
  const link = await setUp({ target: { name: 'Công ty A', organization: 'org' }, admin }, tools, r => { made = r; });
  assert.deepEqual([link, made], [{ url: `https://${REF}.supabase.co`, key: KEY }, REF]);
  assert.deepEqual(seen, ['project', 'health', 'tables', 'accounts', 'admin', 'lock']);
  assert.deepEqual(await s.rows('select username, name, role, active from public.accounts'), [{ username: 'sep@vi-du.vn', name: "Người 'Quản' Trị", role: 'admin', active: true }]);
  assert.deepEqual((await s.rows('select name from private.migrations order by name')).map(r => r.name), sources.migrations.map(m => m.name));
  assert.deepEqual(s.auth, { disable_signup: true, mailer_autoconfirm: false, password_min_length: 10, mfa_totp_enroll_enabled: true, mfa_totp_verify_enabled: true });
  assert.isFalse(s.calls.some(c => /reveal/.test(c)));
  await setUp({ target: { ref: REF }, admin: { ...admin, email: 'khac@vi-du.vn' } }, tools, () => {});
  assert.lengthOf(await s.rows('select 1 from public.accounts'), 1, 'đã có quản trị thì không tạo thêm');
  await s.pg.close();
}, 60_000);

test('quên mã công ty: tìm đúng dự án đã cài, bỏ qua dự án khác', async () => {
  const s = await supabase(), other = 'z'.repeat(20);
  await setUp({ target: { ref: REF }, admin }, { call: s.call, sources, send: s.send, on: () => {}, wait: fast }, () => {});
  const list = (projects: object[]) => (async (m, p, b) => {
    if (p === '/v1/projects') return projects;
    if (p.includes(other)) return [{ there: false }];
    return s.call(m, p, b);
  }) as Call;
  const mine = { ref: REF, name: 'Công ty A', status: 'ACTIVE_HEALTHY' }, foreign = { ref: other, name: 'Khác', status: 'ACTIVE_HEALTHY' };
  assert.deepEqual(await findCompanies(list([foreign, mine])), [{ name: 'Công ty A', link: { url: `https://${REF}.supabase.co`, key: KEY } }]);
  const message = (p: object[]) => findCompanies(list(p)).then(() => '', (e: InstallError) => e.message);
  assert.match(await message([foreign]), /chưa có công ty nào/);
  assert.match(await message([{ ...mine, status: 'INACTIVE' }]), /"Công ty A" đang tạm dừng/);
  assert.match(await findCompanies(apiCall('sbp_sai', s.send)).then(() => '', (e: InstallError) => e.message), /không đúng hoặc đã hết hạn/);
  await s.pg.close();
}, 60_000);

test('tài khoản Supabase vừa đăng ký chưa có tổ chức thì tự tạo, hết suất miễn phí thì nói rõ', async () => {
  const asked: [string, any][] = [];
  const full = (async (u: string, i: RequestInit) => {
    const path = new URL(u).pathname;
    if (i.method === 'POST') asked.push([path, JSON.parse(String(i.body))]);
    if (path === '/v1/organizations') return i.method === 'POST' ? json(201, { id: 'moi', slug: 'moi' }) : json(200, []);
    return json(400, { message: 'The following members have reached their maximum limits for the number of active free projects' });
  }) as typeof fetch;
  const message = await setUp({ target: { name: 'Công ty A', organization: '' }, admin }, { call: apiCall('sbp_dung', full), sources, send: full, on: () => {}, wait: fast }, () => {}).then(() => '', (e: InstallError) => e.message);
  assert.match(message, /hết số dự án miễn phí/);
  assert.deepEqual(asked.map(([p, b]) => [p, b.name, b.organization_slug]), [['/v1/organizations', 'Công ty A', undefined], ['/v1/projects', 'Công ty A', 'moi']]);
});

test('quản trị mất mật khẩu và điện thoại: lấy lại bằng tài khoản Supabase', async () => {
  const s = await supabase();
  await setUp({ target: { ref: REF }, admin }, { call: s.call, sources, send: s.send, on: () => {}, wait: fast }, () => {});
  const [{ id }] = await s.rows('select id from auth.users');
  await s.pg.query("insert into auth.mfa_factors (user_id, status) values ($1, 'verified')", [id]);
  await s.pg.query('insert into auth.sessions (user_id) values ($1)', [id]);
  await s.pg.exec("create schema if not exists extensions; create function extensions.gen_salt(text, int) returns text language sql as $$ select 'muoi' $$; create function extensions.crypt(text, text) returns text language sql as $$ select md5($1 || $2) $$");
  const password = temporary();
  assert.match(password, /^[a-zA-Z2-9]{14}$/);
  assert.equal(await recover(s.call, REF, password), 'sep@vi-du.vn');
  assert.deepEqual(await s.rows(`select encrypted_password = md5('${password}muoi') as moi, must_change, temp_until > now() as han, (select count(*)::int from auth.mfa_factors) as may, (select count(*)::int from auth.sessions) as phien
    from auth.users join public.accounts using (id)`), [{ moi: true, must_change: true, han: true, may: 0, phien: 0 }]);
  await openDoor(s.call, REF); await openDoor(s.call, REF);
  assert.lengthOf(await s.rows("select from private.opening where until < now() + interval '31 minutes'"), 1);
  await closeDoor(s.call, REF);
  assert.lengthOf(await s.rows('select from private.opening'), 0);
  await s.pg.close();
}, 60_000);

test('nâng cấp nơi đã chạy SQL bằng tay ở bất kỳ bản nào', async () => {
  for (const n of [2, 5, 6]) {
    const s = await supabase(n);
    assert.equal(await upgrade(s.call, REF, sources), sources.migrations.length - n, `đã chạy ${n} file`);
    assert.equal(await upgrade(s.call, REF, sources), 0);
    await s.pg.close();
  }
}, 90_000);

test('không ghi vào dự án của phần mềm khác, báo rõ khi mã sai, hỏng giữa chừng vẫn khoá đăng ký', async () => {
  const s = await supabase();
  await s.pg.exec('create table public.don_hang (id int)');
  const fails = (p: Promise<unknown>) => p.then(() => '', (e: InstallError) => e.message);
  assert.match(await fails(upgrade(s.call, REF, sources)), /phần mềm khác/);
  assert.match(await fails(upgrade(apiCall('sai', s.send), REF, sources)), /Mã truy cập không đúng/);
  await s.pg.exec('drop table public.don_hang');
  const broken = (async (u: string, i: RequestInit) => (u.includes('/auth/v1/signup') ? json(500, {}) : s.send(u, i))) as typeof fetch;
  assert.match(await fails(setUp({ target: { ref: REF }, admin }, { call: s.call, sources, send: broken, on: () => {}, wait: fast }, () => {})), /Không tạo được tài khoản quản trị/);
  assert.isTrue(s.auth.disable_signup);
  await s.pg.close();
}, 60_000);

test('mã công ty và kết nối đã lưu', () => {
  const link = { url: `https://${REF}.supabase.co`, key: KEY };
  assert.deepEqual(linkOf(` ${codeOf(link)}\n`), link);
  for (const bad of ['', 'QLDA-abc', codeOf(link).replace(REF, 'ke-xau.example.com/abc'), 'https://a.b']) assert.isNull(linkOf(bad), bad);
  const store = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v; } });
  assert.isNull(savedLink(link, store({})), 'máy mới chưa nối tới đâu');
  const old: Record<string, string> = { [`sb-${REF}-auth-token`]: '{}' };
  assert.deepEqual(savedLink(link, store(old)), link, 'máy đang dùng bản cũ giữ kết nối');
  assert.deepEqual(savedLink({ url: '', key: '' }, store(old)), link, 'lần sau đọc từ máy');
});
