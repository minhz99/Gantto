// Cài và nâng cấp qua Management API giả, nhưng SQL chạy thật trên Postgres nhúng.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { assert, test } from 'vitest';
import { codeOf, inviteIn, linkOf, savedLink } from '../src/connection';
import { invite, inviteAdmin } from '../src/invite';
import { makeSeed } from '../src/seed';
import { DEFAULTS, typesFrom } from '../src/settings';
import { apiCall, findCompanies, InstallError, recover, setUp, temporary, upgrade, type Call, type Sources } from '../src/install';
import { publicOf } from '../src/push/webpush';
import { STUBS } from './stubs';

const dir = new URL('./migrations/', import.meta.url);
const sources: Sources = { migrations: fs.readdirSync(dir).sort().map(f => ({ name: f.replace('.sql', ''), sql: fs.readFileSync(new URL(f, dir), 'utf8') })), accounts: 'code', mcp: 'mcp-code' };
const REF = 'abcdefghijklmnopqrst', KEY = 'sb_publishable_abcdefghijk_123';
const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status });

async function supabase(before = 0) {
  const pg = new PGlite();
  await pg.exec(STUBS);
  await pg.exec('alter table auth.users alter column id set default gen_random_uuid()');
  for (const m of sources.migrations.slice(0, before)) await pg.exec(m.sql);
  const auth: Record<string, unknown> = { disable_signup: false }, calls: string[] = [], deployed: string[] = [], secrets: Record<string, string> = {}, cron: string[] = [];
  let sick = 2;
  const send = (async (url: string, init: RequestInit) => {
    const { host, pathname, searchParams } = new URL(url), body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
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
    if (what === '/database/query' && body.query.startsWith('create extension if not exists pg_cron')) { cron.push(body.query); return json(201, []); } // PGlite không có pg_cron
    if (what === '/secrets') { if (init.method === 'POST') for (const x of body) secrets[x.name] = x.value; return json(200, Object.keys(secrets).map(name => ({ name, value: 'đã băm' }))); }
    if (what === '/database/query') try { return json(201, (await pg.transaction(tx => tx.exec(body.query))).at(-1)?.rows ?? []); } catch (e) { return json(400, { message: (e as Error).message }); }
    if (what === '/functions/deploy') {
      const slug = searchParams.get('slug')!, meta = JSON.parse(body.get('metadata'));
      assert.deepEqual([meta.name, meta.entrypoint_path, meta.verify_jwt, await body.get('file').text()], slug === 'mcp' ? ['mcp', 'index.js', false, 'mcp-code'] : slug === 'push' ? ['push', 'index.js', false, 'push-code'] : ['accounts', 'index.ts', false, 'code']);
      deployed.push(slug);
      return json(201, {});
    }
    if (what === '/api-keys') return json(200, [{ type: 'legacy', api_key: 'x' }, { type: 'secret', api_key: 'sb_secret_···' }, { type: 'publishable', api_key: KEY }]);
    if (what === '/config/auth') { Object.assign(auth, body); return json(200, {}); }
    if (what === '/config/realtime') { assert.deepEqual(body, { private_only: true }); return json(204, null); }
    return json(404, { message: what });
  }) as typeof fetch;
  const rows = async (sql: string) => (await pg.query<Record<string, unknown>>(sql)).rows;
  return { pg, send, auth, calls, deployed, secrets, cron, rows, call: apiCall('sbp_dung', send) };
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
  assert.deepEqual(s.auth, { disable_signup: true, mailer_autoconfirm: false, password_min_length: 6 });
  assert.isFalse(s.calls.some(c => /reveal/.test(c)));
  assert.deepEqual(s.deployed, ['accounts', 'mcp'], 'cài luôn hàm kết nối Claude');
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

test('quản trị mất mật khẩu: lấy lại bằng tài khoản Supabase', async () => {
  const s = await supabase();
  await setUp({ target: { ref: REF }, admin }, { call: s.call, sources, send: s.send, on: () => {}, wait: fast }, () => {});
  const [{ id }] = await s.rows('select id from auth.users');
  await s.pg.query('insert into auth.sessions (user_id) values ($1)', [id]);
  await s.pg.exec("create schema if not exists extensions; create function extensions.gen_salt(text, int) returns text language sql as $$ select 'muoi' $$; create function extensions.crypt(text, text) returns text language sql as $$ select md5($1 || $2) $$");
  const password = temporary();
  assert.match(password, /^[a-zA-Z2-9]{14}$/);
  assert.equal(await recover(s.call, REF, password), 'sep@vi-du.vn');
  assert.deepEqual(await s.rows(`select encrypted_password = md5('${password}muoi') as moi, must_change, temp_until > now() as han, (select count(*)::int from auth.sessions) as phien
    from auth.users join public.accounts using (id)`), [{ moi: true, must_change: true, han: true, phien: 0 }]);
  await s.pg.close();
}, 60_000);

test('nâng cấp nơi đã chạy SQL bằng tay ở bất kỳ bản nào', async () => {
  // Bản 0.22.0 dừng ở 20261226040000_tuy_bien, trước khi database tự nâng cấp được.
  for (const n of [2, 5, 6, sources.migrations.findIndex(m => m.name === '20261226040000_tuy_bien') + 1]) {
    const s = await supabase(n);
    // Từ khi có sổ ghi, ứng dụng ghi tên từng file đã chạy.
    if (n > 6) await s.pg.query('insert into private.migrations (name) select unnest($1::text[]) on conflict do nothing', [sources.migrations.slice(0, n).map(m => m.name)]);
    assert.equal(await upgrade(s.call, REF, sources), sources.migrations.length - n, `đã chạy ${n} file`);
    assert.equal(await upgrade(s.call, REF, sources), 0);
    assert.deepEqual(s.deployed, ['accounts', 'mcp', 'accounts', 'mcp'], 'mỗi lần dán mã đều cài lại hai hàm');
    await s.pg.close();
  }
}, 90_000);

/** Cột mới ở bảng tài khoản: không ai tự thành người chờ nhận quyền. Bỏ cột đó ra để so phần cũ. */
const oldAccounts = (rows: unknown) => (rows as Record<string, unknown>[]).map(({ heir, ...old }) => { assert.isFalse(heir); return old; });

/** Cột mới ở nhân sự, dự án và lịch theo ngày: mọi dòng cũ để trống. Bỏ các cột đó ra để so phần cũ. */
const without = (rows: unknown, col: string, empty: unknown = '') => (rows as Record<string, unknown>[]).map(({ [col]: added, ...old }) => { assert.deepEqual(added, empty); return old; });
const filled = (after: Record<string, unknown>) => ({ 'public.people': without(after['public.people'], 'team'), 'public.assignments': without(after['public.assignments'], 'work'), 'public.projects': without(without(without(after['public.projects'], 'units', []), 'phase'), 'rights', {}) });

/** Công ty đang dùng bản 0.16.0, bản đầu tiên có người dùng thật: đủ dữ liệu, đủ loại tài khoản. */
const company016 = () => companyAt('20261225100000_tu_cham_cong');
async function companyAt(last: string) {
  const at = sources.migrations.findIndex(m => m.name === last) + 1, s = await supabase(at), db = makeSeed('2026-12-24');
  for (const m of sources.migrations.slice(6, at)) await s.pg.query('insert into private.migrations (name) values ($1) on conflict do nothing', [m.name]);
  const people = [['sep', 'admin', ''], ['quanly', 'dieuphoi', ''], ['kythuat', 'nhanvien', db.projects[0].tech], ['nghi', 'nhanvien', ''], ['moi', 'nhanvien', '']];
  for (const [name, role, person] of people) {
    const { rows: [{ id }] } = await s.pg.query<{ id: string }>("insert into auth.users (email, encrypted_password) values ($1, 'x' || $1) returning id", [`${name}@vi-du.vn`]);
    await s.pg.query('insert into public.accounts (id, username, name, role, person, active, must_change) values ($1, $2, $3, $4, $5, $6, $7)', [id, `${name}@vi-du.vn`, name, role, person, name !== 'nghi', name === 'moi']);
    if (name !== 'moi') await s.pg.query('insert into auth.sessions (user_id) values ($1)', [id]);
  }
  // Loại dự án gõ tay mỗi người một kiểu.
  ['KTNL', 'ktnl', 'KTNL+KKKNK', ' KTNL  +  KKKNK ', '', 'x'.repeat(70)].forEach((type, i) => { db.projects[i].type = type; });
  for (const t of ['people', 'projects', 'assignments', 'duties', 'groups', 'settings'] as const) for (const row of db[t]) await s.pg.query(`insert into public.${t} select * from jsonb_populate_record(null::public.${t}, $1)`, [JSON.stringify(row)]);
  await s.pg.exec("select private.snapshot('auto')");
  const all = async () => Object.fromEntries(await Promise.all(['public.people', 'public.projects', 'public.assignments', 'public.duties', 'public.groups', 'public.settings', 'public.accounts', 'private.log', 'private.seen', 'private.temporary', 'auth.users', 'auth.sessions']
    .map(async t => [t, (await s.rows(`select to_jsonb(x) as r from ${t} x order by to_jsonb(x)::text`)).map(r => r.r)])));
  return { ...s, all, db };
}

test('nâng cấp công ty đang dùng 0.16.0: không đổi một dòng nào, tự sao lưu trước, ai cũng vào được như cũ', async () => {
  const s = await company016(), before = await s.all();
  assert.isAbove((before['public.projects'] as unknown[]).length, 20);
  assert.isAbove(await upgrade(s.call, REF, sources), 0);
  const after = await s.all();
  const { works, marks, jobs, types, rules, ...kept } = (after['public.settings'] as Record<string, unknown>[])[0];
  assert.deepEqual(rules, {}, 'chưa đặt quy tắc riêng nào');
  assert.deepEqual({ ...after, ...filled(after), 'public.settings': [kept], 'public.accounts': oldAccounts(after['public.accounts']) }, before);
  assert.deepEqual([works, marks, jobs], [[], [], []], 'cột mới để trống, dùng bộ có sẵn');
  assert.deepEqual(types, typesFrom(s.db.projects), 'danh sách loại hình lấy từ loại dự án đang có, giống cách ứng dụng làm');
  assert.lengthOf(await s.rows('select from public.trips'), 0);
  assert.lengthOf(await s.rows('select from public.customers'), 0);
  assert.deepEqual((await s.rows('select kind from private.snapshots order by id')).map(r => r.kind), ['auto', 'before']);
  assert.equal(await upgrade(s.call, REF, sources), 0);
  assert.lengthOf(await s.rows('select from private.snapshots'), 2, 'không còn gì để nâng cấp thì không sao lưu thêm');
  const as = async (name: string, sql: string, args: unknown[] = []) => s.pg.transaction(async tx => {
    const [{ id }] = (await tx.query<{ id: string }>('select id from auth.users where email = $1', [`${name}@vi-du.vn`])).rows;
    await tx.query("select set_config('test.uid', $1::text, true), set_config('test.jwt', jsonb_build_object('session_id', (select id from auth.sessions where user_id::text = $1::text))::text, true)", [id]);
    await tx.exec('set local role authenticated');
    return (await tx.query<Record<string, any>>(sql, args)).rows;
  });
  assert.lengthOf((await as('quanly', 'select public.pull(null) as r'))[0].r.rows.projects, s.db.projects.length);
  assert.isNotEmpty((await as('kythuat', 'select public.pull(null) as r'))[0].r.rows.projects);
  assert.lengthOf((await as('sep', 'select public.pull(null) as r'))[0].r.rows.projects, s.db.projects.length, 'quản trị vào ngay bằng phiên đang có');
  assert.lengthOf(await as('sep', 'select * from public.accounts'), 5);
  // Máy còn chạy bản cũ gửi dòng thiếu cột mới.
  const { extra: _, ...old } = { ...s.db.projects[0], id: 'tu-may-cu' };
  await as('quanly', 'select public.save($1::jsonb)', [JSON.stringify([{ table: 'projects', id: old.id, before: null, after: old }])]);
  assert.deepEqual(await s.rows("select extra from public.projects where id = 'tu-may-cu'"), [{ extra: {} }]);
  const { work: _w, ...day } = s.db.assignments[0], shift = { ...day, id: 'lich-cu', person: 'nguoi-cu' }, person = { id: 'nguoi-cu', name: 'Người Cũ', short: 'Cũ', dept: 'KT', active: true };
  await as('quanly', 'select public.save($1::jsonb)', [JSON.stringify([{ table: 'people', id: person.id, before: null, after: person }, { table: 'assignments', id: shift.id, before: null, after: shift }])]);
  assert.deepEqual(await s.rows("select p.team, a.work from public.people p join public.assignments a on a.person = p.id where p.id = 'nguoi-cu'"), [{ team: '', work: '' }]);
  // Máy mở sẵn từ trước khi nâng cấp giữ dòng thiếu cột mới, vẫn xoá được.
  await as('quanly', 'select public.save($1::jsonb)', [JSON.stringify([{ table: 'assignments', id: shift.id, before: shift, after: null }])]);
  assert.lengthOf(await s.rows("select from public.assignments where id = 'lich-cu'"), 0);
  // Quản trị đặt quy tắc riêng, rồi máy quản trị bản cũ đổi tên khối: quy tắc còn nguyên.
  const [row] = await s.rows('select to_jsonb(x) as r from public.settings x'), mine = { ...row.r as object, rules: { week: [1, 2, 3, 4, 5, 6] } };
  await as('sep', 'select public.save($1::jsonb)', [JSON.stringify([{ table: 'settings', id: 'company', before: row.r, after: mine }])]);
  const { rules: __, ...older } = mine as Record<string, unknown>;
  await as('sep', 'select public.save($1::jsonb)', [JSON.stringify([{ table: 'settings', id: 'company', before: older, after: { ...older, tech: 'Sản xuất' } }])]);
  assert.deepEqual(await s.rows('select tech, rules from public.settings'), [{ tech: 'Sản xuất', rules: { week: [1, 2, 3, 4, 5, 6] } }]);
  for (const bad of ['[]', '"x"', 'null']) await s.pg.query('update public.settings set rules = $1::jsonb', [bad]).then(() => assert.fail(bad), () => {});
  await s.pg.close();
}, 60_000);

test.each([['0.22.0', '20261226040000_tuy_bien', 5], ['1.0.0', '20261226160000_dien_thoai', 3]] as const)('máy quản trị ở %s lên thẳng bản này: một lần nâng cấp, không đổi dòng nào, phiên đang mở vẫn dùng được', async (_, last, files) => {
  const s = await companyAt(last), before = await s.all();
  assert.isAtLeast(await upgrade(s.call, REF, sources), files);
  const after = await s.all(), settings = after['public.settings'] as Record<string, unknown>[], was = before['public.settings'] as Record<string, unknown>[];
  assert.deepEqual({ ...after, ...filled(after), 'public.settings': settings.map((x, i) => Object.fromEntries(Object.keys(was[i]).map(k => [k, x[k]]))), 'public.accounts': oldAccounts(after['public.accounts']) }, before);
  const [{ id, phien }] = await s.rows("select a.id, s.id as phien from public.accounts a join auth.sessions s on s.user_id = a.id where a.role = 'admin'");
  const seen = await s.pg.transaction(async tx => {
    await tx.query("select set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [id, JSON.stringify({ session_id: phien, amr: [{ method: 'password', timestamp: 1 }] })]);
    await tx.exec('set local role authenticated');
    return (await tx.query<{ r: string; v: string }>('select public.my_role() as r, public.site_address() as v')).rows;
  });
  assert.deepEqual(seen, [{ r: 'admin', v: '' }]);
  await s.pg.close();
}, 60_000);

test('nâng cấp công ty chưa lưu cài đặt lần nào: giữ tên và mức công cũ, không nhận bộ mặc định mới', async () => {
  const s = await company016();
  await s.pg.exec('delete from public.settings');
  await upgrade(s.call, REF, sources);
  const [{ r }] = await s.rows('select to_jsonb(x) as r from public.settings x');
  assert.deepEqual(r, { ...DEFAULTS, marks: [], types: typesFrom(s.db.projects) });
  await s.pg.close();
}, 60_000);

test('nâng cấp hỏng hoặc sẽ làm đổi dữ liệu thì database trở lại nguyên như trước', async () => {
  const s = await company016(), before = await s.all();
  const schema = () => s.rows("select table_schema, table_name, column_name from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, 3");
  const was = await schema();
  for (const [sql, why] of [['select 1/0;', /division/], ["update public.projects set note = 'x' where id = (select min(id) from public.projects);", /đổi 1 dòng dữ liệu/], ['delete from public.duties;', /Đã dừng nâng cấp/],
    ['alter table public.projects drop column code;', /Đã dừng nâng cấp/], ["update public.accounts set active = false where role = 'dieuphoi';", /đổi 1 dòng/]] as const) {
    const bad = { ...sources, migrations: [...sources.migrations, { name: '20991231000000_hong', sql }] };
    assert.match(await upgrade(s.call, REF, bad).then(() => '', (e: InstallError) => e.message), why, sql);
    assert.deepEqual(await s.all(), before, sql);
    assert.deepEqual(await schema(), was, 'bảng và cột cũng như trước');
    assert.lengthOf(await s.rows("select from private.migrations where name > '20261225100000_tu_cham_cong'"), 0);
  }
  await s.pg.close();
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

test('quản trị còn sót từ lần cài hỏng: mật khẩu khác thì tạo lại, đúng mật khẩu thì dùng tiếp', async () => {
  for (const same of [false, true]) {
    const s = await supabase(), asked: string[] = [];
    await s.pg.query("insert into auth.users (email, encrypted_password) values ('sep@vi-du.vn', 'cu')");
    const send = (async (u: string, i: RequestInit) => {
      if (u.includes('/auth/v1/')) asked.push(new URL(u).pathname);
      return u.includes('/auth/v1/token') ? json(same ? 200 : 400, {}) : s.send(u, i);
    }) as typeof fetch;
    await setUp({ target: { ref: REF }, admin }, { call: s.call, sources, send, on: () => {}, wait: fast }, () => {});
    assert.deepEqual(asked, same ? ['/auth/v1/token'] : ['/auth/v1/token', '/auth/v1/signup']);
    assert.deepEqual(await s.rows('select u.encrypted_password as p, a.role from auth.users u join public.accounts a on a.id = u.id'), [{ p: same ? 'cu' : null, role: 'admin' }]);
    await s.pg.close();
  }
}, 60_000);

test('mã công ty và kết nối đã lưu', () => {
  const link = { url: `https://${REF}.supabase.co`, key: KEY };
  assert.deepEqual(linkOf(` ${codeOf(link)}\n`), link);
  for (const bad of ['', 'QLDA-abc', codeOf(link).replace(REF, 'ke-xau.example.com/abc'), 'https://a.b']) assert.isNull(linkOf(bad), bad);
  const text = invite({ name: 'Trần Văn A', username: 'A.Tran@vi-du.vn' }, 'abcDEF23456789', codeOf(link)), wanted = { email: 'a.tran@vi-du.vn', password: 'abcDEF23456789' };
  for (const t of [text, text.replaceAll('\n', '\r\n'), text.replaceAll('\n', ' '), text.normalize('NFD'), `Sếp gửi em:\n${text}\nem cài nhé`]) {
    assert.deepEqual(linkOf(t), link);
    assert.deepEqual(inviteIn(t), wanted);
  }
  const key = inviteAdmin({ name: 'Trần Văn A', username: 'A.Tran@vi-du.vn' }, 'abcDEF23456789', codeOf(link)).replaceAll('\n', ' ');
  assert.deepEqual([linkOf(key), inviteIn(key)], [link, wanted], 'lời mời nhận quyền quản trị');
  // Lời mời gửi từ bản cũ.
  assert.deepEqual(inviteIn(`3. Đăng nhập bằng email a.tran@vi-du.vn, mật khẩu tạm abcDEF23456789\n4. Đặt mật khẩu mới khi được hỏi.`), wanted);
  assert.isNull(inviteIn(codeOf(link)));
  const store = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v; } });
  assert.isNull(savedLink(link, store({})), 'máy mới chưa nối tới đâu');
  const old: Record<string, string> = { [`sb-${REF}-auth-token`]: '{}' };
  assert.deepEqual(savedLink(link, store(old)), link, 'máy đang dùng bản cũ giữ kết nối');
  assert.deepEqual(savedLink({ url: '', key: '' }, store(old)), link, 'lần sau đọc từ máy');
});

test('bật thông báo đẩy: khoá riêng chỉ nằm trong biến bí mật, chạy lại giữ khoá cũ, chỉ đổi mã của lịch chạy', async () => {
  const s = await supabase(), tools = { call: s.call, sources: { ...sources, push: 'push-code' }, send: s.send, on: () => {}, wait: fast };
  await setUp({ target: { ref: REF }, admin }, tools, () => {});
  assert.deepEqual(s.deployed, ['accounts', 'mcp', 'push']);
  const [{ public: key }] = await s.rows('select public from private.push_key');
  assert.equal(publicOf(s.secrets.GANTTO_PUSH_KEY), key, 'hai nửa của cặp khoá khớp nhau');
  assert.notInclude(JSON.stringify(await s.rows('select * from private.push_key')), JSON.parse(s.secrets.GANTTO_PUSH_KEY).d, 'khoá riêng không nằm trong database');
  assert.lengthOf(s.cron, 1);
  assert.include(s.cron[0], `https://${REF}.supabase.co/functions/v1/push/run`);
  assert.include(s.cron[0], s.secrets.GANTTO_PUSH_CRON);
  const first = s.secrets.GANTTO_PUSH_CRON;
  await upgrade(s.call, REF, tools.sources);
  assert.equal((await s.rows('select public from private.push_key'))[0].public, key, 'không đổi khoá, điện thoại khỏi phải bật lại');
  assert.notEqual(s.secrets.GANTTO_PUSH_CRON, first);
  assert.include(s.cron[1], s.secrets.GANTTO_PUSH_CRON);
  // Mất biến bí mật thì tạo cặp khoá mới.
  delete s.secrets.GANTTO_PUSH_KEY;
  await upgrade(s.call, REF, tools.sources);
  assert.notEqual((await s.rows('select public from private.push_key'))[0].public, key);
  assert.equal(publicOf(s.secrets.GANTTO_PUSH_KEY), (await s.rows('select public from private.push_key'))[0].public);
  await s.pg.close();
}, 60_000);
