// Cài và nâng cấp qua Management API giả, nhưng SQL chạy thật trên Postgres nhúng.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { assert, test } from 'vitest';
import { codeOf, inviteIn, linkOf, savedLink } from '../src/connection';
import { invite, inviteAdmin } from '../src/invite';
import { makeSeed } from '../src/seed';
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

test('chờ Supabase sẵn sàng mà mất mạng suốt: báo là mất mạng, không bảo Supabase đang tạm dừng', async () => {
  const s = await supabase(), send = ((url: string, init: RequestInit) => (String(url).includes('/health') ? Promise.reject(new TypeError('mạng')) : s.send(url, init))) as typeof fetch;
  const said = await setUp({ target: { name: 'A', organization: 'org' }, admin }, { call: apiCall('sbp_dung', send), sources, send, on: () => {}, wait: fast }, () => {}).then(() => '', (e: Error) => e.message);
  assert.equal(said, 'Không kết nối được Supabase. Kiểm tra mạng rồi thử lại.');
});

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
  await setUp({ target: { ref: REF }, admin }, tools, () => {});
  const before = s.calls.length, other = (who: object, send = s.send) => setUp({ target: { ref: REF }, admin: { ...admin, ...who } }, { ...tools, send }, () => {}).then(() => '', (e: Error) => e.message);
  assert.match(await other({ email: 'khac@vi-du.vn' }), /đã có công ty với quản trị khác/, 'không báo cài xong với một tài khoản không được tạo');
  assert.match(await other({ password: 'mat-khau-khac' }, (async (u: string, i: RequestInit) => (u.includes('/token?') ? json(400, {}) : s.send(u, i))) as typeof fetch), /mật khẩu khác/);
  assert.isFalse(s.calls.slice(before).some(c => /^(PATCH|PUT)|deploy/.test(c)), 'chưa đụng tới công ty đang chạy');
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

test('mất câu trả lời lúc tạo dự án: cài lại không ra dự án thứ hai, không nhận dự án trùng tên có từ trước', async () => {
  const A = 'Công ty A', C = 'c'.repeat(20), D = 'd'.repeat(20), E = 'e'.repeat(20);
  /** `down`: mấy lượt hỏi danh sách sau khi tạo cũng mất mạng. `made`: máy chủ có kịp tạo hay không. `names`: tên công ty ở từng lần bấm, `orgs`: nhóm đang chọn. `state`: trạng thái của dự án vừa tạo. */
  const run = async ({ down = 0, made = true, status = 0, names = [A], orgs = ['org', 'org', 'org'], state = 'COMING_UP' }) => {
    const all = [{ ref: C, name: A, status: 'ACTIVE_HEALTHY' }], got: string[] = [], said: string[] = [], tried = { current: null };
    let posts = 0, gone = 0;
    const call = (async (method, path, body: { name: string }) => {
      if (path === '/v1/projects' && method === 'POST') {
        if (made) all.push({ ref: [D, E][posts], name: body.name, status: state });
        posts++; gone = down;
        throw new InstallError(status, 'hỏng');
      }
      if (path === '/v1/projects') { if (gone-- > 0) throw new InstallError(0, 'mất mạng'); return all; }
      throw new InstallError(401, 'dừng ở đây');
    }) as Call;
    for (const [i, name] of names.entries()) await setUp({ target: { name, organization: orgs[i], tried }, admin }, { call, sources, send: fetch, on: () => {}, wait: fast }, (ref, own) => { got.push(ref, own); }).catch((e: Error) => { said.push(e.message); });
    return { posts, got, said };
  };
  assert.deepEqual(await run({}), { posts: 1, got: [D, A], said: ['dừng ở đây'] }, 'hỏi lại là thấy');
  assert.deepEqual(await run({ status: 502 }), { posts: 1, got: [D, A], said: ['dừng ở đây'] });
  assert.deepEqual(await run({ down: 4, names: [A, A] }), { posts: 1, got: [D, A], said: ['hỏng', 'dừng ở đây'] }, 'mất mạng lâu thì lần bấm sau nhận lại');
  assert.deepEqual(await run({ down: 4, names: [A, 'Tên khác'] }), { posts: 1, got: [D, A], said: ['hỏng', 'dừng ở đây'] }, 'đổi tên công ty rồi bấm lại cũng vậy');
  assert.deepEqual(await run({ down: 5, names: [A, A, A] }), { posts: 1, got: [D, A], said: ['hỏng', 'mất mạng', 'dừng ở đây'] }, 'chưa hỏi được thì chưa tạo');
  assert.deepEqual(await run({ made: false }), { posts: 1, got: [], said: ['hỏng'] }, 'không nhận dự án trùng tên có từ trước');
  assert.deepEqual(await run({ made: false, names: [A, A] }), { posts: 2, got: [], said: ['hỏng', 'hỏng'] }, 'chắc chắn chưa có thì lần sau tạo lại');
  assert.equal((await run({ down: 4, names: [A, A], orgs: ['org', 'khac'] })).posts, 2, 'đã chọn nhóm khác thì tạo ở nhóm đó');
  assert.equal((await run({ down: 4, names: [A, A], state: 'INIT_FAILED' })).posts, 2, 'dự án khởi tạo hỏng thì bỏ qua');
  for (const state of ['GOING_DOWN', 'REMOVED']) assert.equal((await run({ down: 4, names: [A, A], state })).posts, 2, 'dự án đang bị xoá thì bỏ qua');
  assert.deepEqual(await run({ made: false, status: 400 }), { posts: 1, got: [], said: ['hỏng'] });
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

test('database chưa tới file nền thì dừng, không đụng tới gì và chỉ cách lên', async () => {
  const s = await supabase();
  await s.pg.exec("create schema private; create table private.migrations (name text primary key); insert into private.migrations values ('20261227080000_thong_bao_day'); create table public.projects (id text)");
  assert.match(await upgrade(s.call, REF, sources).then(() => '', (e: InstallError) => e.message), /Cài Gantto Admin 1\.8\.18/);
  assert.deepEqual([(await s.rows('select name from private.migrations')).length, s.deployed], [1, []]);
  await s.pg.close();
});

/** Công ty đang dùng 1.8.7, database mới có file nền: đủ dữ liệu, đủ loại tài khoản. */
async function company() {
  const s = await supabase(1), db = makeSeed('2026-12-24');
  await s.pg.query('insert into private.migrations (name) values ($1)', [sources.migrations[0].name]);
  const people = [['sep', 'admin', ''], ['quanly', 'dieuphoi', ''], ['kythuat', 'nhanvien', db.projects[0].tech], ['nghi', 'nhanvien', ''], ['moi', 'nhanvien', '']];
  for (const [name, role, person] of people) {
    const { rows: [{ id }] } = await s.pg.query<{ id: string }>("insert into auth.users (email, encrypted_password) values ($1, 'x' || $1) returning id", [`${name}@vi-du.vn`]);
    await s.pg.query('insert into public.accounts (id, username, name, role, person, active, must_change) values ($1, $2, $3, $4, $5, $6, $7)', [id, `${name}@vi-du.vn`, name, role, person, name !== 'nghi', name === 'moi']);
    if (name !== 'moi') await s.pg.query('insert into auth.sessions (user_id) values ($1)', [id]);
  }
  // Loại dự án gõ tay mỗi người một kiểu.
  ['KTNL', 'ktnl', 'KTNL+KKKNK', ' KTNL  +  KKKNK ', '', 'x'.repeat(70)].forEach((type, i) => { db.projects[i].type = type; });
  for (const t of ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'customers', 'settings'] as const) for (const row of db[t]) await s.pg.query(`insert into public.${t} select * from jsonb_populate_record(null::public.${t}, $1)`, [JSON.stringify(row)]);
  await s.pg.exec("select private.snapshot('auto')");
  const all = async () => Object.fromEntries(await Promise.all(['public.people', 'public.projects', 'public.assignments', 'public.duties', 'public.trips', 'public.groups', 'public.customers', 'public.settings', 'public.accounts', 'private.log', 'private.seen', 'private.temporary', 'auth.users', 'auth.sessions']
    .map(async t => [t, (await s.rows(`select to_jsonb(x) as r from ${t} x order by to_jsonb(x)::text`)).map(r => r.r)])));
  return { ...s, all, db };
}

test('nâng cấp công ty đang dùng 1.8.7: không đổi một dòng nào, tự sao lưu trước, ai cũng vào được như cũ', async () => {
  const s = await company(), before = await s.all();
  assert.isAbove((before['public.projects'] as unknown[]).length, 20);
  assert.isAbove(await upgrade(s.call, REF, sources), 0);
  const after = await s.all();
  assert.deepEqual(after, before);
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

test('nâng cấp hỏng hoặc sẽ làm đổi dữ liệu thì database trở lại nguyên như trước', async () => {
  const s = await company(), before = await s.all();
  const schema = () => s.rows("select table_schema, table_name, column_name from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, 3");
  const was = await schema();
  for (const [sql, why] of [['select 1/0;', /division/], ["update public.projects set note = 'x' where id = (select min(id) from public.projects);", /đổi 1 dòng dữ liệu/], ['delete from public.duties;', /Đã dừng nâng cấp/],
    ['alter table public.projects drop column code;', /Đã dừng nâng cấp/], ["update public.accounts set active = false where role = 'dieuphoi';", /đổi 1 dòng/]] as const) {
    const bad = { ...sources, migrations: [...sources.migrations, { name: '20991231000000_hong', sql }] };
    assert.match(await upgrade(s.call, REF, bad).then(() => '', (e: InstallError) => e.message), why, sql);
    assert.deepEqual(await s.all(), before, sql);
    assert.deepEqual(await schema(), was, 'bảng và cột cũng như trước');
    assert.lengthOf(await s.rows(`select from private.migrations where name > '${sources.migrations[0].name}'`), 0);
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
  assert.isNull(inviteIn(codeOf(link)));
  const store = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null });
  assert.isNull(savedLink(store({})), 'máy mới chưa nối tới đâu');
  assert.deepEqual(savedLink(store({ 'quan-ly-du-an/ket-noi': JSON.stringify(link) })), link);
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
