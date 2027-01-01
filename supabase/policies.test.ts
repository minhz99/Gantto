// Chạy file SQL thật trên Postgres nhúng (PGlite), với phần auth và realtime của Supabase được giả lập tối thiểu.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, assert, beforeAll, beforeEach, test } from 'vitest';
import { DEFAULTS, dutyOpen, EARLIER, settingsError } from '../src/settings';
import { chunks, diff, same, type Change, type Item } from '../src/changes';
import { ACCOUNTS, demoData, noticesFor, surveysOf, visible } from '../src/demo';
import { mayChange } from '../src/access';
import { addDays } from '../src/logic';
import { makeSeed } from '../src/seed';
import { rightsOf } from '../src/units';
import { revive } from '../src/revive';
import { MAX_A_DAY } from '../src/push/plan';
import { newKey } from '../src/vault';
import type { Db, Project, Right, Settings } from '../src/types';
import { STUBS } from './stubs';

const EMPTY: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };
const seed = makeSeed('2026-12-24');
const ids = { admin: 1, dieuphoi: 2, nhanvien: 3, xem: 4, khoa: 5, la: 6 } as const;
type Who = keyof typeof ids | 'anon';
const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const TABLES = ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] as const;

const SESSION = '00000000-0000-4000-9000-000000000001';
/** Mỗi người một phiên đang mở. Phiên của quản trị là SESSION. */
const sessionOf = (who: keyof typeof ids) => `00000000-0000-4000-9000-00000000000${ids[who]}`;
const openSessions = () => pg.query(`insert into auth.sessions (id, user_id) select ('00000000-0000-4000-9000-00000000000' || n)::uuid, ('00000000-0000-4000-8000-00000000000' || n)::uuid
  from unnest($1::int[]) n on conflict do nothing`, [Object.values(ids)]);

let pg: PGlite;
const me = seed.projects.find(p => p.tech)!.tech;
/** Chạy một câu lệnh dưới quyền của một người, như khi gọi qua API. */
async function as<T = any>(who: Who, sql: string, args: unknown[] = [], jwt: object = { session_id: SESSION }): Promise<T[]> {
  return pg.transaction(async tx => {
    // Lời gọi không nói rõ phiên nào thì dùng phiên đang mở của chính người đó.
    const mine = who !== 'anon' && (jwt as { session_id?: string }).session_id === SESSION ? { ...jwt, session_id: sessionOf(who) } : jwt;
    await tx.query("select set_config('test.uid', $1, true), set_config('test.topic', 'qlda', true), set_config('test.jwt', $2, true)", [who === 'anon' ? '' : uuid(ids[who]), JSON.stringify(mine)]);
    await tx.exec(`set local role ${who === 'anon' ? 'anon' : 'authenticated'}`);
    return (await tx.query<T>(sql, args)).rows;
  });
}
const code = async (p: Promise<unknown>) => { try { await p; return ''; } catch (e) { return (e as { code?: string }).code ?? String(e); } };
const save = async (who: Who, changes: Change[]) => (await as(who, 'select public.save($1::jsonb) as r', [JSON.stringify(changes)]))[0].r as { from: number; seq: number; saved: Change[] };
const pull = async (who: Who, since: number | null = null) => (await as(who, 'select public.pull($1) as r', [since]))[0].r;
const edit = (id: string, over: object, from = seed) => diff(from, { ...from, projects: from.projects.map(p => (p.id === id ? { ...p, ...over } : p)) });
const byId = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(STUBS);
  const dir = new URL('./migrations/', import.meta.url);
  const files = fs.readdirSync(dir).sort().map(f => fs.readFileSync(new URL(f, dir), 'utf8'));
  for (const f of files) await pg.exec(f);
  for (const [k, n] of Object.entries(ids)) await pg.query('insert into auth.users values ($1, $2)', [uuid(n), `${k}@vi-du.test`]);
  await pg.query("select private.make_admin('admin@vi-du.test')");
  for (const [k, role, person] of [['dieuphoi', 'dieuphoi', ''], ['nhanvien', 'nhanvien', me], ['xem', 'nhanvien', ''], ['khoa', 'admin', '']] as const) {
    await pg.query('insert into public.accounts (id, username, name, role, person, active) values ($1, $2, $2, $3, $4, $5)', [uuid(ids[k]), k, role, person, k !== 'khoa']);
  }
  assert.lengthOf((await pg.query('select from public.accounts where must_change and temp_until > now()')).rows, 4, 'mật khẩu tạm dùng được 7 ngày');
  await pg.exec('update public.accounts set must_change = false, temp_until = null; delete from private.temporary');
  assert.lengthOf((await pg.query('select from public.settings')).rows, 0, 'cài mới thì cài đặt để trống');
}, 60_000);
afterAll(() => pg.close());
beforeEach(async () => {
  await openSessions();
  await pg.exec('truncate public.people, public.projects, public.assignments, public.duties, public.trips, public.groups, public.settings, public.customers, private.log restart identity cascade');
  await save('admin', diff(EMPTY, seed));
});

test('khôi phục lớn gửi thành nhiều lần nhỏ: lần nào cũng không trỏ tới mục chưa có hay đã xoá', async () => {
  const person = { ...seed.people[0], id: 'kt-moi', name: 'Người mới' }, project = { ...seed.projects[0], id: 'p-moi', tech: 'kt-moi', sales: '', helpers: [], viewers: [] };
  const target = { ...seed, people: [person], projects: [project], assignments: [{ id: 'a-moi', person: 'kt-moi', date: '2026-12-28', kind: 'hientruong' as const, project: 'p-moi', work: '' }],
    duties: [], trips: [{ ...seed.trips[1], id: 'c-moi', project: 'p-moi', people: [{ person: 'kt-moi', role: '' }] }], groups: [], customers: [] };
  const all = diff(seed, target);
  assert.isAbove(all.length, 100);
  for (const batch of chunks(all, 3)) assert.equal(await code(save('admin', batch)), '', JSON.stringify(batch.map(c => `${c.table} ${c.id} ${c.after ? 'ghi' : 'xoá'}`)));
  const r = await pull('admin');
  for (const t of TABLES) assert.deepEqual(r.rows[t], byId<{ id: string }>(target[t]), t);
});

test('đổi loại công hàng loạt gửi thành nhiều lần nhỏ: không lần nào thấy một buổi có hai dòng', async () => {
  const target = { ...seed, duties: seed.duties.map(d => ({ ...d, id: `moi-${d.id}` })) }, all = diff(seed, target);
  assert.isAbove(all.length, 20);
  for (const batch of chunks(all, 3)) assert.equal(await code(save('admin', batch)), '', JSON.stringify(batch.map(c => `${c.id} ${c.after ? 'ghi' : 'xoá'}`)));
  assert.deepEqual((await pull('admin')).rows.duties, byId<{ id: string }>(target.duties));
});

test('ghi rồi đọc lại đúng nguyên dữ liệu', async () => {
  const r = await pull('dieuphoi');
  for (const t of TABLES) assert.deepEqual(r.rows[t], byId<{ id: string }>(seed[t]), t);
});

test('không đăng nhập, bị khoá hoặc không có dòng tài khoản thì không đọc, không ghi được gì', async () => {
  for (const who of ['anon', 'khoa', 'la'] as const) {
    for (const t of [...TABLES, 'accounts']) {
      const rows = await as(who, `select * from public.${t}`).catch(() => []);
      // Người bị khoá vẫn thấy dòng tài khoản của mình để ứng dụng báo đúng lý do.
      assert.lengthOf(rows, who === 'khoa' && t === 'accounts' ? 1 : 0, `${who} ${t}`);
    }
    for (const f of ['public.version()', 'public.pull()', 'public.board()', "public.save('[]')"]) assert.equal(await code(as(who, `select ${f}`)), '42501', `${who} ${f}`);
    assert.notEqual(await code(as(who, "insert into public.people values ('z', 'z', 'z', 'KT', true)")), '', who);
    assert.lengthOf(await as(who, 'select * from realtime.messages').catch(() => []), 0, who);
  }
  for (const who of ['anon', 'admin', 'nhanvien'] as const) {
    assert.equal(await code(as(who, 'select * from private.log')), '42501', who);
    assert.equal(await code(as(who, "select private.make_admin('nhanvien@vi-du.test')")), '42501', who);
  }
});

test('nhân viên chỉ thấy dự án của mình và lịch liên quan', async () => {
  const mine = new Set([...seed.projects.filter(p => [p.tech, p.sales, ...p.helpers].includes(me)).map(p => p.id), ...seed.assignments.filter(a => a.person === me && a.project).map(a => a.project)]);
  assert.isBelow(mine.size, seed.projects.length, 'dữ liệu mẫu phải có dự án của người khác');
  const { rows } = await pull('nhanvien');
  assert.deepEqual(rows.projects.map((p: { id: string }) => p.id), [...mine].sort());
  assert.deepEqual(rows.assignments, byId(seed.assignments.filter(a => a.person === me || mine.has(a.project))));
  assert.deepEqual(rows.duties, byId(seed.duties.filter(d => d.person === me)));
  assert.lengthOf(await as('nhanvien', 'select * from public.projects'), mine.size, 'đọc thẳng bảng cũng vậy');
  assert.lengthOf(await as('nhanvien', 'select * from public.accounts'), 1);
});

test('nhân viên sửa dự án mình phụ trách, không sửa được gì khác', async () => {
  const own = seed.projects.find(p => p.tech === me)!, other = seed.projects.find(p => p.tech !== me && p.sales !== me)!;
  await save('nhanvien', edit(own.id, { note: 'mới' }));
  assert.equal(await code(save('nhanvien', edit(own.id, { deadline: '2027-05-01' }))), '42501', 'thời hạn');
  assert.equal(await code(save('nhanvien', edit(own.id, { signed: '2025-05-01' }))), '42501', 'ngày ký');
  const s1 = { id: 's1', name: 'KTNL', deadline: own.deadline, copies: 0 }, withOne = { ...own, note: 'mới', products: [s1] };
  await save('nhanvien', [{ table: 'projects', id: own.id, before: { ...own, note: 'mới' }, after: withOne }]);
  assert.equal(await code(save('nhanvien', [{ table: 'projects', id: own.id, before: withOne, after: { ...withOne, products: [{ ...s1, deadline: '2029-01-01' }] } }])), '42501', 'hạn của sản phẩm');
  assert.equal((await pull('admin')).rows.projects.find((p: { id: string }) => p.id === own.id).note, 'mới');
  assert.equal(await code(save('nhanvien', edit(own.id, { sales: '' }))), '42501', 'đổi người phụ trách');
  assert.notEqual(await code(save('nhanvien', edit(other.id, { note: 'x' }))), '', 'dự án của người khác');
  assert.equal(await code(save('nhanvien', diff(seed, { ...seed, projects: [...seed.projects, { ...own, id: 'moi' }] }))), '42501', 'thêm dự án');
  const a = seed.assignments.find(x => x.person === me)!;
  assert.equal(await code(save('nhanvien', [{ table: 'assignments', id: a.id, before: { ...a }, after: null }])), '42501', 'xoá lịch');
  // Ghi thẳng vào bảng, không qua save().
  assert.lengthOf(await as('nhanvien', "update public.projects set note = 'x' where id = $1 returning id", [other.id]), 0);
  assert.equal(await code(as('nhanvien', "update public.projects set tech = '' where id = $1", [own.id])), '42501');
  assert.lengthOf(await as('nhanvien', 'delete from public.projects returning id'), 0);
  assert.equal(await code(as('nhanvien', "update public.accounts set role = 'admin' returning id")), '', 'RLS lọc hết dòng');
  assert.deepEqual((await pg.query("select count(*)::int as n from public.accounts where role = 'admin'")).rows, [{ n: 2 }]);
});

test('hạn đã đặt chỉ người quản lý dự án đổi hay bỏ được, ứng dụng và database xét như nhau', async () => {
  const own = seed.projects.find(p => p.tech === me)!, D = '2027-03-01', E = '2029-01-01';
  const s = (id: string, deadline: string) => ({ id, name: id, deadline, copies: 0 });
  type Side = [string, ReturnType<typeof s>[]];
  const cases: [string, Side, Side, boolean][] = [
    ['hạn chung giữ nguyên', [D, []], [D, []], true],
    ['đổi hạn chung', [D, []], [E, []], false],
    ['chuyển hạn chung vào sản phẩm', [D, []], ['', [s('p1', D), s('p2', '')]], true],
    ['chuyển hạn chung, kèm bản năm sau', [D, []], ['', [s('p1', D), s('p2', E)]], true],
    ['sản phẩm đầu tiên mang hạn khác', [D, []], ['', [s('p1', E)]], false],
    ['hạn chung biến mất', [D, []], ['', [s('p1', '')]], false],
    ['chưa có hạn thì không tự đặt', ['', []], ['', [s('p1', E)]], false],
    ['chưa có hạn, thêm sản phẩm trống', ['', []], ['', [s('p1', '')]], true],
    ['thay sản phẩm có hạn bằng sản phẩm khác', ['', [s('p1', D)]], ['', [s('p2', E)]], false],
    ['bỏ sản phẩm có hạn', ['', [s('p1', D), s('p2', E)]], ['', [s('p2', E)]], false],
    ['bỏ sản phẩm chưa có hạn', ['', [s('p1', D), s('p2', '')]], [D, []], true],
    ['về hạn chung với ngày khác', ['', [s('p1', D)]], [E, []], false],
    ['đặt hạn cho sản phẩm đang trống', ['', [s('p1', D), s('p2', '')]], ['', [s('p1', D), s('p2', E)]], false],
    ['thêm bản năm sau', ['', [s('p1', D), s('p2', '')]], ['', [s('p1', D), s('p3', E), s('p2', '')]], true],
    ['hạn chung cũ cạnh sản phẩm', [D, [s('p1', D)]], ['', [s('p1', D)]], false],
  ];
  const at = async () => (await pull('admin')).rows.projects.find((p: { id: string }) => p.id === own.id);
  for (const [name, from, to, ok] of cases) {
    await pg.query('update public.projects set deadline = $1, products = $2 where id = $3', [from[0], JSON.stringify(from[1]), own.id]);
    const before = await at(), change: Change = { table: 'projects', id: own.id, before, after: { ...before, deadline: to[0], products: to[1], note: name } };
    assert.equal(mayChange({ role: 'nhanvien', person: me }, change, before), ok, `ứng dụng: ${name}`);
    assert.equal(await code(save('nhanvien', [change])), ok ? '' : '42501', `database: ${name}`);
    if (!ok) assert.equal(await code(save('dieuphoi', [change])), '', `người quản lý: ${name}`);
  }
});

test('lịch công tác: ai cũng xem, chỉ người quản lý xếp, có tên trong chuyến thì xem được dự án', async () => {
  const expected = byId(visible(seed, { role: 'nhanvien', person: me } as Parameters<typeof visible>[1]).trips);
  assert.lengthOf(expected, seed.trips.length);
  assert.deepEqual(byId((await pull('nhanvien')).rows.trips), expected);
  assert.deepEqual(byId((await as('nhanvien', 'select public.board() as r'))[0].r.trips), expected);
  assert.deepEqual((await pull('dieuphoi')).rows.trips, byId(seed.trips));
  const hidden = seed.projects.find(x => ![x.tech, x.sales, ...x.helpers].includes(me) && !seed.assignments.some(a => a.person === me && a.project === x.id) && !seed.trips.some(t => t.project === x.id && t.people.some(c => c.person === me)))!;
  const trip = { ...seed.trips[0], id: 'c-moi', project: hidden.id, title: hidden.company, people: [{ person: me, role: 'Trưởng nhóm' }] };
  const add = diff(seed, { ...seed, trips: [...seed.trips, trip] });
  assert.equal(await code(save('nhanvien', add)), '42501');
  assert.isFalse(mayChange({ role: 'nhanvien', person: me }, add[0], null));
  assert.lengthOf(await as('nhanvien', "update public.trips set title = 'x' returning id"), 0);
  assert.lengthOf(await as('nhanvien', 'delete from public.trips returning id'), 0);
  const sees = async () => (await pull('nhanvien')).rows.projects.some((p: { id: string }) => p.id === hidden.id);
  assert.isFalse(await sees());
  await save('dieuphoi', add);
  assert.isTrue(await sees());
  for (const bad of [{ title: ' ' }, { from: '2027-02-01', to: '2027-01-01' }, { from: '', to: '', month: '' }, { month: '2027-01' }, { people: [{ role: '' }] }, { works: [1] }, { gear: [{ name: ' ', count: 1 }] }, { gear: [{ name: 'Ampe kìm', count: 0 }] }, { gear: [{ name: 'Ampe kìm', count: 1.5 }] }, { gear: [{ name: 'x'.repeat(101), count: 1 }] }, { gear: {} }])
    assert.equal(await code(save('dieuphoi', diff(seed, { ...seed, trips: [...seed.trips, { ...trip, id: 'c-hong', ...bad } as typeof trip] }))), '23514', JSON.stringify(bad));
  // Máy chưa cập nhật không biết bảng này vẫn xoá được dự án.
  const free = seed.projects.find(p => seed.trips.some(t => t.project === p.id))!;
  await save('dieuphoi', diff({ ...seed, trips: [] }, { ...seed, trips: [], projects: seed.projects.filter(p => p !== free), assignments: seed.assignments.filter(a => a.project !== free.id) }));
  assert.isNotEmpty((await pull('nhanvien')).rows.trips);
});

test('chuyến của dự án bị hạn chế: người ngoài chỉ thấy tên dự án, người đi, ngày', async () => {
  const p = seed.projects.find(x => ![x.tech, x.sales, ...x.helpers].includes(me) && !seed.assignments.some(a => a.person === me && a.project === x.id) && !seed.trips.some(t => t.project === x.id))!;
  const trip = { ...seed.trips[0], id: 'c-kin', project: p.id, survey: false, title: 'BÍ MẬT', place: 'BÍ MẬT', works: ['BÍ MẬT'], gear: [{ name: 'BÍ MẬT', count: 2 }], people: [{ person: 'kt9', role: 'BÍ MẬT' }] };
  await save('dieuphoi', diff(seed, { ...seed, trips: [...seed.trips, trip] }));
  const board = async () => (await as('nhanvien', 'select public.board() as r'))[0].r;
  const seen = async () => [(await pull('nhanvien')).rows, await board()].map(r => r.trips.find((t: { id: string }) => t.id === trip.id));
  for (const t of await seen()) assert.deepEqual(t, { ...trip, title: p.company, place: '', works: [], gear: [], people: [{ person: 'kt9', role: '' }] });
  assert.lengthOf(await as('nhanvien', 'select from public.trips where id = $1', [trip.id]), 0, 'đọc thẳng vào bảng');
  await save('dieuphoi', edit(p.id, { shared: true }));
  for (const t of await seen()) assert.deepEqual(t, trip);
  for (const who of ['khoa', 'la'] as const) assert.deepEqual((await as(who, 'select private.hidden_trips() as r'))[0].r, [], who);
});

test('nhân viên tự chấm công của mình, không đụng được công của người khác', async () => {
  const other = seed.people.find(p => p.id !== me)!.id;
  const duty = (person: string, id = 'd-moi') => ({ id, person, date: '2027-03-01', place: 'VP' as const, shift: 'S' as const });
  const add = (d: ReturnType<typeof duty>) => diff(seed, { ...seed, duties: [...seed.duties, d] });
  await save('nhanvien', add(duty(me)));
  assert.equal(await code(save('nhanvien', add(duty(other, 'd-khac')))), '42501');
  assert.equal(await code(as('nhanvien', 'update public.duties set person = $1 where id = $2', [other, 'd-moi'])), '42501', 'không gán sang người khác');
  await save('dieuphoi', add(duty(other, 'd-khac')));
  assert.lengthOf(await as('nhanvien', "update public.duties set place = 'CT' where id = 'd-khac' returning id"), 0);
  assert.lengthOf(await as('nhanvien', "delete from public.duties where id = 'd-khac' returning id"), 0);
  assert.lengthOf(await as('nhanvien', "delete from public.duties where id = 'd-moi' returning id"), 1);
});

test('quản trị cho nhân viên xem chấm công của nhau: chỉ thêm quyền đọc, tắt là mất ngay', async () => {
  const other = seed.people.find(p => p.id !== me)!.id, base = seed.settings[0], open = { ...base, rules: { ...base.rules, openDuties: true } };
  const theirs = { id: 'd-ho', person: other, date: '2027-03-01', place: 'VP' as const, shift: 'S' as const }, own = byId(seed.duties.filter(d => d.person === me));
  const set = (who: Who, before: object, after: object) => save(who, [{ table: 'settings', id: base.id, before, after } as Change]);
  for (const who of ['nhanvien', 'dieuphoi'] as const) assert.equal(await code(set(who, base, open)), '42501', `${who} không tự bật được`);
  let at = (await pull('nhanvien')).seq;
  await set('admin', base, open);
  const on = await pull('nhanvien', at);
  assert.isTrue(on.whole);
  assert.deepEqual(on.rows.duties, byId(seed.duties));
  await save('dieuphoi', diff(seed, { ...seed, duties: [...seed.duties, theirs] }));
  const next = await pull('nhanvien', on.seq);
  assert.isFalse(next.whole, 'chấm thêm một buổi thì chỉ tải buổi đó');
  assert.deepEqual([next.rows.duties, next.touched], [[theirs], [['duties', 'd-ho']]]);
  assert.lengthOf(await as('nhanvien', "update public.duties set place = 'CT' where id = 'd-ho' returning id"), 0, 'xem được nhưng không sửa được');
  assert.equal(await code(save('nhanvien', [{ table: 'duties', id: 'd-ho', before: theirs, after: null }])), '42501');
  assert.lengthOf((await pull('nhanvien')).rows.projects, (await as('nhanvien', 'select from public.projects')).length);
  const phone = { session_id: SESSION, amr: [{ method: 'otp' }] };
  assert.isEmpty((await as('nhanvien', 'select person from public.duties', [], phone)).filter(d => d.person !== me), 'điện thoại không tải công của người khác');
  for (const who of ['anon', 'khoa', 'la'] as const) assert.isEmpty(await as(who, 'select * from public.duties').catch(() => []), who);
  at = next.seq;
  await set('admin', open, base);
  const off = await pull('nhanvien', at);
  assert.isTrue(off.whole);
  assert.deepEqual(off.rows.duties, own);
  assert.deepEqual(byId(await as('nhanvien', 'select * from public.duties')), own, 'đọc thẳng bảng cũng vậy');
});

test('quyền của nhân viên do quản trị đặt: ứng dụng và database xét như nhau, người quản lý không bị ảnh hưởng', async () => {
  const base = seed.settings[0], own = seed.projects.find(p => p.tech === me && p.milestones.length > 1)!, user = { role: 'nhanvien' as const, person: me };
  const rules = async (r: Settings['rules']) => { await pg.query("update public.settings set rules = $1", [JSON.stringify(r)]); return { ...base, rules: r }; };
  // Dự án có sản phẩm, ngày ký, mốc đã xong, người hỗ trợ, để mỗi phần đều có thứ để sửa.
  const third = seed.people.find(p => p.id !== me && p.id !== own.tech)!.id;
  const base0 = { ...own, id: 'q1', company: 'Quyền', sales: '', units: [], rights: {}, shared: false, viewers: [], signed: '2026-01-05', deadline: '2027-03-01', products: [{ id: 's1', name: 'A', deadline: '2027-02-01', copies: 0 }],
    milestones: [{ key: 'm1', name: 'Một', plan: '2026-12-01', done: '2026-12-02' }, { key: 'm2', name: 'Hai', plan: '2027-01-05', done: '' }] };
  const RIGHT = ['thongtin', 'moc', 'xong', 'han', 'khach', 'hotro', 'hoso'] as Right[], [m1, m2] = base0.milestones, [s1] = base0.products;
  const cases: [string, object, Right[]][] = [
    ['ngày của mốc', { milestones: [m1, { ...m2, plan: '2027-01-09' }] }, ['moc']], ['tên mốc', { milestones: [m1, { ...m2, name: 'Khác' }] }, ['moc']], ['bớt mốc đã xong', { milestones: [m2] }, ['moc']],
    ['thêm mốc', { milestones: [m1, m2, { key: 'm3', name: 'Ba', plan: '', done: '' }] }, ['moc']], ['thêm mốc đã xong', { milestones: [m1, m2, { key: 'm3', name: 'Ba', plan: '', done: '2026-12-01' }] }, ['moc', 'xong']],
    ['đánh dấu xong', { milestones: [m1, { ...m2, done: '2026-12-20' }] }, ['xong']], ['bỏ đánh dấu xong', { milestones: [{ ...m1, done: '' }, m2] }, ['xong']],
    ['ghi lại ngày đầu trùng ngày cuối', { milestones: [m1, { ...m2, from: m2.plan }] }, []], ['thêm sản phẩm', { products: [s1, { id: 's2', name: 'B', deadline: '', copies: 0 }] }, ['moc']],
    ['hạn của sản phẩm', { products: [{ ...s1, deadline: '2027-02-09' }] }, ['han']], ['bỏ sản phẩm có hạn', { products: [] }, ['moc', 'han']], ['ngày ký', { signed: '2026-01-06' }, ['han']], ['thời hạn', { deadline: '2027-04-01' }, ['han']],
    ['địa chỉ', { address: 'Nơi khác' }, ['khach']], ['điện thoại', { phone: '0900' }, ['khach']], ['người hỗ trợ', { helpers: [...base0.helpers.filter(x => x !== me), third] }, ['hotro']],
    ['ghi chú', { note: 'khác' }, ['thongtin']], ['giai đoạn', { status: 'viet' }, ['thongtin']], ['giai đoạn tự đặt', { status: 'lam', phase: 'g1' }, ['thongtin']], ['thông tin thêm', { extra: { a: 'b' } }, ['thongtin']], ['số liệu', { data: [{ name: 'x', state: 'co' }] }, ['thongtin']],
    ['tên khách hàng', { company: 'Khác' }, ['không ai']] as never, ['tự nới quyền', { rights: { KT: RIGHT } }, ['không ai']] as never, ['cho mọi người xem', { shared: true }, ['không ai']] as never,
  ];
  const KT = (can?: Right[]) => ({ roles: [{ key: 'KT', n: 1, ...(can ? { can } : {}) }] }), usual = RIGHT.filter(k => k !== 'han');
  const lead = { tech: me, helpers: [] as string[] }, help = { tech: third, helpers: [me] };
  // [cài đặt của công ty, dự án, những việc được làm]
  const setups: [string, Settings['rules'], object, Right[]][] = [
    ['chưa đặt gì', {}, lead, usual], ['công ty cho hết', KT(RIGHT), lead, RIGHT], ['công ty chỉ cho xem', KT([]), lead, []],
    ...RIGHT.map((k): [string, Settings['rules'], object, Right[]] => [`chỉ ${k}`, KT([k]), lead, [k]]), ...RIGHT.map((k): [string, Settings['rules'], object, Right[]] => [`trừ ${k}`, KT(RIGHT.filter(x => x !== k)), lead, RIGHT.filter(x => x !== k)]),
    ['dự án nới hơn công ty', KT([]), { ...lead, rights: { KT: ['moc', 'xong'] } }, ['moc', 'xong']], ['dự án chặt hơn công ty', KT(RIGHT), { ...lead, rights: { KT: [] } }, []], ['quyền riêng của vai trò khác', KT(['khach']), { ...lead, rights: { KD: RIGHT } }, ['khach']],
    ['người hỗ trợ', {}, help, []], ['người hỗ trợ được dự án cho tích xong', {}, { ...help, rights: { helpers: ['xong'] } }, ['xong']],
    ['phụ trách bị chặn thì không lấy quyền người hỗ trợ', KT([]), { tech: me, helpers: [me], rights: { helpers: RIGHT } }, []],
    ['giữ hai vai trò thì gộp', KT(['moc']), { ...lead, units: [{ key: 'KT', n: 1, people: [] }, { key: 'tk', n: 1, people: [me] }], rights: { tk: ['khach'] } }, ['moc', 'khach']],
    ['dự án cũ, vai trò kỹ thuật đã mở cho mọi bộ phận', { roles: [{ key: 'KT', n: 1, unit: '', can: ['moc'] }, { key: 'KD', n: 1, unit: 'KT', can: ['khach'] }] }, { tech: me, sales: '', units: [] }, ['moc']],
    ['người ngoài', {}, { tech: third, helpers: [], shared: true }, []],
  ];
  for (const [who, r, over, can] of setups) {
    const s = await rules(r), p = { ...base0, ...over } as unknown as Item;
    await save('dieuphoi', [{ table: 'projects', id: p.id, before: null, after: p }]);
    assert.sameMembers(rightsOf(s, p as unknown as Project, me), can, who);
    for (const [name, part, needs] of cases) {
      const c: Change = { table: 'projects', id: p.id, before: p, after: { ...p, ...part } }, ok = can.some(k => k !== 'hoso') && needs.every(k => can.includes(k));
      if (same(c.before, c.after)) continue;
      assert.equal(mayChange(user, c, p, s), ok, `ứng dụng: ${who}, ${name}`);
      const got = await code(save('nhanvien', [c]));
      assert.equal(!got, ok, `database: ${who}, ${name}: ${got}`);
      if (ok) await save('dieuphoi', [{ ...c, before: c.after, after: c.before }]);
    }
    assert.equal(!(await code(as('nhanvien', "select public.offer_file('q1', 'a.pdf', 5)"))), can.includes('hoso'), `nộp hồ sơ: ${who}`);
    await pg.query("delete from private.files where project = 'q1'");
    await pg.query("delete from public.projects where id = 'q1'");
  }
  await rules(base.rules);
}, 60_000);

test('vai trò phụ trách: người thêm vào xem và sửa được, quản trị chọn được vai trò chỉ xem, máy bản cũ vẫn ghi được', async () => {
  const base = seed.settings[0], user = { role: 'nhanvien' as const, person: me }, other = seed.people.find(p => p.id !== me)!.id;
  const rules = async (r: Settings['rules']) => { await pg.query("update public.settings set rules = $1", [JSON.stringify(r)]); return { ...base, rules: r }; };
  const teams = [{ key: 'tk', name: 'Thiết kế', base: 'KT' as const }, { key: 'bl', name: 'Bán lẻ', base: 'KD' as const }];
  const blank = { ...seed.projects[0], tech: '', sales: '', helpers: [], viewers: [], shared: false, milestones: [], products: [] };
  const u = (key: string, ...people: string[]) => ({ key, n: 1, people });
  const cases: [string, object, string][] = [
    ['kỹ thuật, dự án cũ', { tech: me, units: [] }, 'KT'], ['kinh doanh, dự án cũ', { sales: me, units: [] }, 'KD'],
    ['người thứ hai của kỹ thuật', { tech: other, units: [u('KT', me)] }, 'KT'], ['đứng đầu Thiết kế', { tech: me, units: [u('KD'), u('tk')] }, 'tk'],
    ['thêm vào Thiết kế', { tech: other, units: [u('KT'), u('tk', me)] }, 'tk'], ['đứng đầu Bán lẻ', { sales: me, units: [u('KT'), u('bl')] }, 'bl'],
    ['giám sát của mọi bộ phận', { tech: other, units: [u('gs', me), u('KT')] }, 'gs'], ['kỹ thuật đứng sau giám sát', { tech: me, units: [u('gs', other), u('KT')] }, 'KT'],
    ['vai trò thứ hai của kinh doanh', { sales: other, units: [u('KD'), u('kt2', me)] }, 'kt2'], ['đứng đầu vai trò tự đặt của kinh doanh', { sales: me, units: [u('kt2'), u('KT')] }, 'kt2'],
  ];
  const roles = (readers: string[]) => [...['KT', 'KD', 'tk', 'bl'].map(key => ({ key, n: 1 })), { key: 'gs', name: 'Giám sát', unit: '', n: 1 }, { key: 'kt2', name: 'Kế toán', unit: 'KD', n: 1 }].map(r => (readers.includes(r.key) ? { ...r, can: [] as Right[] } : r));
  for (const [i, [name, over, unit]] of cases.entries()) {
    const p = { ...blank, ...over, id: `bp${i}`, company: `Bộ phận ${i}` } as unknown as Item, add: Change = { table: 'projects', id: p.id, before: null, after: p };
    await rules({ teams, roles: roles([]) });
    await save('dieuphoi', [add]);
    for (const readers of [undefined, [unit], ['KT', 'KD', 'tk', 'bl', 'gs', 'kt2'].filter(k => k !== unit)]) {
      const s = await rules({ teams, ...(readers ? { roles: roles(readers) } : {}) }), ok = !readers?.includes(unit), c: Change = { table: 'projects', id: p.id, before: p, after: { ...p, note: 'mới' } };
      assert.isTrue((await as('nhanvien', 'select id from public.projects')).some(x => x.id === p.id), `xem được: ${name}`);
      assert.equal(mayChange(user, c, p, s), ok, `ứng dụng: ${name} ${readers}`);
      assert.equal(!(await code(save('nhanvien', [c]))), ok, `database: ${name} ${readers}`);
      if (ok) await save('dieuphoi', [{ ...c, before: c.after, after: c.before }]);
    }
    const s = await rules({ teams }), grab: Change = { table: 'projects', id: p.id, before: p, after: { ...p, units: [u('KT', me, other)] } };
    assert.isFalse(mayChange(user, grab, p, s));
    assert.equal(await code(save('nhanvien', [grab])), '42501', `không tự đổi người phụ trách: ${name}`);
    const { units: _, ...old } = p;
    await save('dieuphoi', [{ table: 'projects', id: p.id, before: old as Item, after: { ...old, note: 'máy cũ' } as Item }]);
    assert.deepEqual((await pg.query<any>('select note, units from public.projects where id = $1', [p.id])).rows[0], { note: 'máy cũ', units: p.units });
    await pg.query('delete from public.projects where id = $1', [p.id]);
  }
  const { units: _, ...old } = { ...blank, id: 'bpc', units: [] };
  await save('dieuphoi', [{ table: 'projects', id: 'bpc', before: null, after: old as unknown as Item }]);
  assert.deepEqual((await pg.query<any>("select units from public.projects where id = 'bpc'")).rows[0].units, []);
  assert.equal(await code(save('dieuphoi', [{ table: 'projects', id: 'bpd', before: null, after: { ...blank, id: 'bpd', units: [u('KT', 'không-có')] } as unknown as Item }])), '23503');
  await pg.query("delete from public.projects where id = 'bpc'");
  await rules(base.rules);
});

test('khoá công: nhân viên không thêm, sửa, xoá được công đã khoá, người quản lý vẫn sửa được', async () => {
  const user = { role: 'nhanvien' as const, person: me }, was = (await pg.query<{ d: string }>("select pg_get_functiondef('private.vn_today()'::regprocedure) as d")).rows[0].d;
  const rules = async (r: Settings['rules']) => { await pg.query("update public.settings set rules = $1", [JSON.stringify(r)]); return { ...seed.settings[0], rules: r }; };
  const locks = [undefined, { by: 'ngay', n: 1 }, { by: 'ngay', n: 45 }, { by: 'thang', n: 1 }, { by: 'thang', n: 5 }, { by: 'thang', n: 28 }] as const;
  try {
    for (const now of ['2027-01-01', '2027-01-04', '2027-01-05', '2027-02-28', '2028-03-31']) {
      await pg.exec(`create or replace function private.vn_today() returns date language sql stable set search_path = '' as $$ select date '${now}' $$`);
      for (const lock of locks) {
        const s = await rules(lock ? { lock } : {}), open = dutyOpen(s, now);
        assert.equal((await pg.query<{ r: string | null }>('select private.duty_open()::text as r')).rows[0].r ?? '', open, `${now} ${JSON.stringify(lock)}`);
      }
    }
    const now = '2027-01-05', s = await rules({ lock: { by: 'thang', n: 5 } });
    await pg.exec(`create or replace function private.vn_today() returns date language sql stable set search_path = '' as $$ select date '${now}' $$`);
    const duty = (date: string, place = 'VP') => ({ id: `d-${date}`, person: me, date, place, shift: 'S' as const });
    for (const [date, ok] of [['2026-01-02', false], ['2027-01-01', true]] as const) {
      const a = duty(date), b = duty(date, 'CT'), add: Change = { table: 'duties', id: a.id, before: null, after: a }, turn: Change = { ...add, before: a, after: b }, drop: Change = { ...add, before: b, after: null };
      for (const c of [add, turn, drop]) {
        assert.equal(mayChange(user, c, c.before, s, now), ok, `ứng dụng ${date}`);
        assert.equal(await code(save('nhanvien', [c])), ok ? '' : '42501', `database ${date}`);
        if (!ok) await save('dieuphoi', [c]);
      }
    }
    const move: Change = { table: 'duties', id: 'd-doi', before: { ...duty('2027-01-03'), id: 'd-doi' }, after: { ...duty('2026-01-03'), id: 'd-doi' } };
    await save('nhanvien', [{ ...move, before: null, after: move.before }]);
    assert.isFalse(mayChange(user, move, move.before, s, now));
    assert.equal(await code(save('nhanvien', [move])), '42501', 'dời công sang ngày đã khoá');
    const none = await rules({ deny: ['cong'] }), add: Change = { table: 'duties', id: 'd-x', before: null, after: { ...duty('2027-01-05'), id: 'd-x' } };
    assert.isFalse(mayChange(user, add, null, none, now));
    assert.equal(await code(save('nhanvien', [add])), '42501', 'không cho tự chấm');
    await save('dieuphoi', [add]);
  } finally { await pg.exec(was); }
});

test('có tên trong lịch thì xem được dự án nhưng không sửa được', async () => {
  const p = seed.projects.find(x => ![x.tech, x.sales, ...x.helpers].includes(me) && !seed.assignments.some(a => a.person === me && a.project === x.id))!;
  const a = { id: 'a-moi', person: me, date: '2026-12-25', kind: 'hientruong' as const, project: p.id };
  await save('dieuphoi', diff(seed, { ...seed, assignments: [...seed.assignments, a] }));
  assert.include((await pull('nhanvien')).rows.projects.map((x: { id: string }) => x.id), p.id);
  assert.equal(await code(save('nhanvien', edit(p.id, { note: 'x' }))), '42501');
});

test('quản lý đặt quyền xem từng dự án: công khai hoặc chọn người', async () => {
  const [p, q] = seed.projects.filter(x => ![x.tech, x.sales, ...x.helpers].includes(me) && !seed.assignments.some(a => a.person === me && a.project === x.id)
    && seed.assignments.some(a => a.project === x.id));
  const seen = async () => { const { rows } = await pull('nhanvien'); return [p, q].map(x => [rows.projects.some((r: { id: string }) => r.id === x.id), rows.assignments.some((a: { project: string }) => a.project === x.id)]); };
  assert.deepEqual(await seen(), [[false, false], [false, false]]);
  await save('dieuphoi', edit(p.id, { shared: true }));
  await save('dieuphoi', edit(q.id, { viewers: [me] }));
  assert.deepEqual(await seen(), [[true, true], [true, true]], 'thấy cả lịch của dự án');
  assert.equal(await code(save('nhanvien', edit(p.id, { note: 'x' }))), '42501', 'xem được nhưng không sửa được');
  await save('dieuphoi', [{ table: 'projects', id: p.id, before: { ...p, shared: true }, after: { ...p } }]);
  await save('dieuphoi', [{ table: 'projects', id: q.id, before: { ...q, viewers: [me] }, after: { ...q, viewers: ['nguoi-khac'] } }]);
  assert.deepEqual(await seen(), [[false, false], [false, false]], 'rút quyền có hiệu lực ngay');
  const own = seed.projects.find(x => x.tech === me)!;
  for (const over of [{ shared: true }, { viewers: ['kt2'] }, { company: 'Tên khác' }]) assert.equal(await code(save('nhanvien', edit(own.id, over))), '42501', 'nhân viên không tự đổi quyền xem, tên dự án');
  await save('nhanvien', edit(own.id, { helpers: ['kt9', 'kt10'], status: 'duyet' }));
  await save('admin', [{ table: 'projects', id: own.id, before: { ...own, helpers: ['kt9', 'kt10'], status: 'duyet' }, after: { ...own } }]);
  assert.equal(await code(save('nhanvien', [{ table: 'projects', id: own.id, before: { ...own }, after: null }])), '42501', 'nhân viên không xoá được');
  assert.equal(await code(as('nhanvien', 'update public.projects set shared = true where id = $1', [own.id])), '42501');
  assert.equal(await code(save('admin', edit(own.id, { viewers: 'kt2' }))), '23514');
});

test('người hỗ trợ thấy mọi thông tin dự án nhưng không sửa được', async () => {
  const p = seed.projects.find(x => ![x.tech, x.sales, ...x.helpers].includes(me) && !seed.assignments.some(a => a.person === me && a.project === x.id) && seed.assignments.some(a => a.project === x.id))!;
  const full = { ...p, helpers: [me], contact: 'Anh Mẫu', phone: '0900', auditYear: '2023', auditBy: 'Công ty khác', copies: 4 };
  await save('dieuphoi', edit(p.id, full));
  const { rows } = await pull('nhanvien');
  assert.deepEqual(rows.projects.find((x: { id: string }) => x.id === p.id), full);
  assert.deepEqual(rows.assignments.filter((a: { project: string }) => a.project === p.id), byId(seed.assignments.filter(a => a.project === p.id)));
  const change = (over: object): Change[] => [{ table: 'projects', id: p.id, before: { ...full }, after: { ...full, ...over } }];
  for (const over of [{ note: 'x' }, { helpers: [] }, { tech: me }]) assert.equal(await code(save('nhanvien', change(over))), '42501');
  assert.lengthOf(await as('nhanvien', "update public.projects set note = 'x' where id = $1 returning id", [p.id]), 0, 'ghi thẳng vào bảng');
  await save('dieuphoi', change({ helpers: [] }));
  assert.notInclude((await pull('nhanvien')).rows.projects.map((x: { id: string }) => x.id), p.id, 'rút tên là hết thấy');
});

test('nhiều sản phẩm: người hỗ trợ xem được nhưng không sửa được, dữ liệu hỏng bị từ chối', async () => {
  const p = seed.projects.find(x => x.products.length === 0)!;
  const products = [{ id: 's1', name: 'KTNL', deadline: '2026-08-01', copies: 5 }, { id: 's2', name: 'KKKNK', deadline: '2027-03-31', copies: 4 }];
  const full = { ...p, tech: '', sales: '', helpers: [me], status: 'duyet', products };
  await save('dieuphoi', edit(p.id, full));
  assert.deepEqual((await pull('nhanvien')).rows.projects.find((x: { id: string }) => x.id === p.id), full);
  const change = (over: object): Change[] => [{ table: 'projects', id: p.id, before: { ...full }, after: { ...full, ...over } }];
  assert.equal(await code(save('nhanvien', change({ products: [] }))), '42501');
  assert.lengthOf(await as('nhanvien', "update public.projects set products = '[]' where id = $1 returning id", [p.id]), 0);
  for (const bad of [{}, [{ id: 's1' }], [products[0], products[0]], [{ ...products[0], deadline: 'mai' }], [{ ...products[0], copies: -1 }], [{ ...products[0], copies: 1.5 }], [{ ...products[0], id: '' }]]) {
    assert.equal(await code(save('admin', change({ products: bad }))), '23514', JSON.stringify(bad));
  }
});

test('thông tin thêm: chỉ nhận chữ, nhân viên sửa được ở dự án của mình', async () => {
  const own = seed.projects.find(x => x.tech === me)!;
  await save('nhanvien', edit(own.id, { extra: { t1: 'giá trị' } }));
  assert.deepEqual((await pull('admin')).rows.projects.find((x: { id: string }) => x.id === own.id).extra, { t1: 'giá trị' });
  for (const extra of [[], { a: 1 }, { a: 'x'.repeat(2001) }, 'x']) assert.equal(await code(as('admin', 'update public.projects set extra = $1 where id = $2', [JSON.stringify(extra), own.id])), '23514');
  for (const fields of [{}, [{ key: 'a', name: '', kind: 'chu' }], [{ key: 'a', name: 'x' }], [EARLIER.fields[0], EARLIER.fields[0]]]) assert.equal(await code(as('admin', 'update public.settings set fields = $1', [JSON.stringify(fields)])), '23514');
  assert.notInclude(JSON.stringify((await as('admin', 'select public.board() as r'))[0].r.projects), 'giá trị', 'trang chỉ xem không có thông tin thêm');
});

test('đang chờ ai và danh sách số liệu: chỉ nhận giá trị đúng', async () => {
  const p = seed.projects[0], ok = { waiting: 'khach', waitingSince: '2026-12-01', data: [{ name: 'Sản lượng', state: 'thieu' }] };
  await save('admin', edit(p.id, ok));
  assert.deepEqual((await pull('admin')).rows.projects.find((x: { id: string }) => x.id === p.id).data, ok.data);
  for (const bad of [{ waiting: 'x'.repeat(61) }, { waitingSince: 'mai' }, { data: {} }, { data: [{ name: 'x', state: 'khác' }] }, { data: [{ state: 'co' }] }]) assert.equal(await code(as('admin', `update public.projects set "${Object.keys(bad)[0]}" = $1 where id = $2`, [typeof Object.values(bad)[0] === 'string' ? Object.values(bad)[0] : JSON.stringify(Object.values(bad)[0]), p.id])), '23514', JSON.stringify(bad));
});

test('thông báo chỉ tới người phụ trách và người hỗ trợ, chỉ về dự án của họ', async () => {
  const p = seed.projects.find(x => ![x.tech, x.sales, ...x.helpers].includes(me))!, other = seed.projects.find(x => x.id !== p.id && x.tech !== me && x.sales !== me && !x.helpers.includes(me))!;
  const notices = async (who: Who) => (await as(who, 'select public.notices() as r'))[0].r as { seen: number; list: { seq: number; who: string; project: string; added: boolean; before: object | null; after: { deadline: string } | null }[] };
  const step = async (who: Who, from: object, to: object) => { await save(who, [{ table: 'projects', id: p.id, before: { ...p, ...from }, after: { ...p, ...to } }]); };
  const start = await notices('nhanvien'), old = new Set(start.list.map(n => n.seq));
  const fresh = async () => (await notices('nhanvien')).list.filter(n => !old.has(n.seq));
  await save('dieuphoi', edit(other.id, { deadline: '2030-01-01' }));
  assert.deepEqual(await fresh(), [], 'dự án của người khác');

  await step('dieuphoi', {}, { helpers: [me] });
  assert.deepEqual((await fresh()).map(n => [n.project, n.who, n.added, n.before]), [[p.id, 'dieuphoi', true, null]]);
  await step('dieuphoi', { helpers: [me] }, { helpers: [me], note: 'ghi chú kín' });
  assert.lengthOf(await fresh(), 1, 'đổi ghi chú thì không báo');
  await step('dieuphoi', { helpers: [me], note: 'ghi chú kín' }, { helpers: [me], note: 'ghi chú kín', deadline: '2030-02-02' });
  const [last] = await fresh();
  assert.deepEqual([last.added, last.after?.deadline], [false, '2030-02-02']);
  assert.notInclude(JSON.stringify(await notices('nhanvien')), 'ghi chú kín', 'chỉ gửi ngày và mốc');
  assert.deepEqual((await notices('xem')).list, [], 'tài khoản không gắn với ai');

  await as('nhanvien', 'select public.seen($1)', [last.seq]);
  assert.equal((await notices('nhanvien')).seen, last.seq);
  await as('nhanvien', 'select public.seen(1)');
  assert.equal((await notices('nhanvien')).seen, last.seq, 'không lùi lại');
  await as('nhanvien', 'select public.seen(9223372036854775807)');
  assert.isBelow((await notices('nhanvien')).seen, 1e9, 'không đánh dấu trước cho tương lai');
  assert.equal((await notices('dieuphoi')).seen, 0, 'mỗi người đánh dấu riêng');
  // Nhịp hằng ngày (src/awake.ts): có ghi thật, nhưng không đổi chỗ đã xem, không thêm dòng, không vào lịch sử.
  const trace = async () => (await pg.query<{ rows: number; log: number; ver: string }>("select (select count(*) from private.seen)::int as rows, (select count(*) from private.log)::int as log, (select max(xmin::text::bigint) from private.seen)::text as ver")).rows[0];
  const was = await trace();
  await as('nhanvien', 'select public.seen(0)');
  const now = await trace();
  assert.deepEqual([now.rows, now.log, (await notices('nhanvien')).seen], [was.rows, was.log, last.seq]);
  assert.notEqual(now.ver, was.ver, 'dòng đã được ghi lại');

  await step('dieuphoi', { helpers: [me], note: 'ghi chú kín', deadline: '2030-02-02' }, { note: 'ghi chú kín', deadline: '2030-02-02' });
  assert.deepEqual(await fresh(), [], 'rút tên là hết thấy cả thông báo cũ');
  for (const who of ['anon', 'khoa', 'la'] as const) for (const sql of ['select public.notices()', 'select public.seen(1)', 'select * from private.seen', 'select * from private.log']) assert.equal(await code(as(who, sql)), '42501', `${who}: ${sql}`);
  assert.equal(await code(as('nhanvien', 'select * from private.log')), '42501');
});

test('bản cài mới: tài khoản đang hoạt động tải được, chỉ quản trị đăng được', async () => {
  const put = "insert into storage.objects values ('ban-cai', 'latest.json')";
  for (const who of ['nhanvien', 'dieuphoi', 'xem', 'khoa', 'la', 'anon'] as const) assert.equal(await code(as(who, put)), '42501', who);
  await as('admin', put);
  assert.equal(await code(as('admin', "insert into storage.objects values ('kho-khac', 'a')")), '42501', 'chỉ đúng một kho');
  for (const who of ['nhanvien', 'xem', 'dieuphoi'] as const) {
    assert.lengthOf(await as(who, 'select * from storage.objects'), 1, who);
    assert.lengthOf(await as(who, "update storage.objects set name = 'x' returning name"), 0, who);
    assert.lengthOf(await as(who, 'delete from storage.objects returning name'), 0, who);
  }
  for (const who of ['khoa', 'la', 'anon'] as const) assert.lengthOf(await as(who, 'select * from storage.objects'), 0, who);
  assert.deepEqual((await pg.query("select public from storage.buckets where id = 'ban-cai'")).rows, [{ public: false }]);
});

test('không tự báo cho mình về việc mình làm', async () => {
  const p = seed.projects.find(x => x.tech === me)!;
  const count = async () => (await as('nhanvien', 'select public.notices() as r'))[0].r.list.length;
  const n = await count();
  await save('nhanvien', edit(p.id, { milestones: p.milestones.map((m, i) => (i ? m : { ...m, plan: '2031-01-01' })) }));
  assert.equal(await count(), n);
});

test('nhóm người xem chỉ quản lý đọc và sửa được', async () => {
  const g = { id: 'g1', name: 'Tổ một', members: [me] }, add = diff(seed, { ...seed, groups: [g] });
  assert.equal(await code(save('nhanvien', add)), '42501');
  await save('dieuphoi', add);
  assert.deepEqual((await pull('admin')).rows.groups, [g]);
  assert.deepEqual((await pull('nhanvien')).rows.groups, []);
  assert.lengthOf(await as('nhanvien', 'delete from public.groups returning id'), 0);
  assert.equal(await code(as('anon', 'select * from public.groups')), '42501');
});

test('khách hàng: quản lý sửa, nhân viên chỉ thấy khách hàng của dự án mình được xem', async () => {
  const mine = seed.projects.find(x => x.tech === me)!, other = seed.projects.find(x => !(visible(seed, { id: '', username: '', name: '', role: 'nhanvien', person: me, mustChange: false }).projects.includes(x)))!;
  const list = [{ id: 'k1', name: 'Công ty của tôi', short: mine.company }, { id: 'k2', name: 'BÍ MẬT', short: other.company }], add = diff(seed, { ...seed, customers: [...seed.customers, ...list] });
  assert.equal(await code(save('nhanvien', add)), '42501');
  assert.lengthOf((await save('dieuphoi', add)).saved, 2);
  const got = (await pull('nhanvien')).rows.customers as { id: string }[];
  assert.include(got.map(c => c.id), 'k1');
  assert.notInclude(JSON.stringify(got), 'BÍ MẬT');
  assert.lengthOf(await as('nhanvien', "delete from public.customers where id = 'k1' returning id"), 0);
  assert.equal(await code(as('anon', 'select * from public.customers')), '42501');
  assert.equal(await code(save('dieuphoi', [{ table: 'customers', id: 'k3', before: null, after: { id: 'k3', name: ' ', short: '' } }])), '23514');
  const now = seed.settings[0], types = (list: unknown) => save('admin', [{ table: 'settings', id: 'company', before: { ...now }, after: { ...now, types: list } } as Change]);
  for (const bad of [{}, [{ key: 'a', name: 'A+B' }], [{ key: 'a', name: 'A' }, { key: 'b', name: 'a' }], [{ key: 'a' }]]) assert.equal(await code(types(bad)), '23514', JSON.stringify(bad));
  await types([{ key: 'a', name: 'KTNL' }]);
});

test('mốc nhận một ngày hoặc một khoảng hợp lệ', async () => {
  const p = seed.projects[0], step = (over: object) => edit(p.id, { milestones: [{ key: 'a', name: 'A', plan: '2026-12-20', done: '', ...over }] });
  for (const from of ['2026-12-21', 'mai', '', null]) assert.equal(await code(save('admin', step({ from }))), '23514', String(from));
  await save('admin', step({ from: '2026-12-18' }));
});

test('tài khoản "Chỉ xem" cũ thành nhân viên không gắn với ai, chỉ thấy dự án công khai', async () => {
  assert.equal(await code(pg.query("update public.accounts set role = 'xem'")), '23514');
  assert.lengthOf((await pull('xem')).rows.projects, 0);
  const p = seed.projects.find(x => seed.assignments.some(a => a.project === x.id))!;
  await save('dieuphoi', edit(p.id, { shared: true }));
  const { rows } = await pull('xem');
  assert.deepEqual([rows.projects.map((x: { id: string }) => x.id), rows.duties], [[p.id], []]);
  assert.equal(await code(save('xem', edit(p.id, { shared: true, note: 'x' }))), '42501');
});

test('trang chỉ xem nhận đủ biểu đồ và lịch, không nhận thông tin khách hàng', async () => {
  const board = async (who: Who) => (await as(who, 'select public.board() as r'))[0].r;
  const b = await board('dieuphoi');
  assert.lengthOf(b.projects, seed.projects.length);
  assert.lengthOf(b.assignments, seed.assignments.length);
  assert.sameMembers(Object.keys(b.projects[0]), ['id', 'company', 'type', 'status', 'tech', 'sales', 'signed', 'deadline', 'milestones', 'products']);
  assert.notProperty(b, 'duties');
  const ids = (list: { id: string }[]) => list.map(p => p.id);
  assert.deepEqual(ids((await board('nhanvien')).projects), ids((await pull('nhanvien')).rows.projects));
  assert.lengthOf((await board('xem')).projects, 0);
});

test('mốc tự đặt được gán loại chấm công thì ai cũng thấy ngày, chuyến và chấm công nhận mã mới', async () => {
  const p = seed.projects.find(x => x.tech !== me && x.sales !== me && !x.helpers.includes(me) && x.milestones.some(m => m.key === 'mem' && m.plan && !m.done))!, now = seed.settings[0];
  const surveys = async () => ((await as('nhanvien', 'select public.surveys() as r'))[0].r as { id: string; milestones: { key: string }[] }[]).find(x => x.id === p.id)?.milestones.map(m => m.key) ?? [];
  assert.notInclude(await surveys(), 'mem');
  const next = { ...now, marks: [...DEFAULTS.marks, { key: 'l1', name: 'VP1', short: 'V1', base: 'lam', day: 1, sat: 0.5 }], jobs: [{ key: 'dihoc', name: 'Đào tạo', mark: 'l1' }], steps: now.steps.map(x => (x.key === 'mem' ? { ...x, mark: 'l1', color: 2 } : { ...x, mark: '' })) };
  assert.equal(settingsError(next as Settings), '');
  await save('admin', [{ table: 'settings', id: 'company', before: { ...now }, after: next }]);
  assert.deepEqual(await surveys(), ['mem'], 'khảo sát bỏ gán thì thôi');
  const all = (await as('nhanvien', 'select public.surveys() as r'))[0].r;
  const order = (list: { id: string }[]) => byId(list.map(x => ({ ...x, milestones: [...(x as unknown as { milestones: object[] }).milestones].map(m => JSON.stringify(Object.entries(m).sort())).sort() })));
  assert.deepEqual(order(all), order(surveysOf((await pull('dieuphoi')).rows as Db)), 'bản xem thử giống database');
  const bad = (over: object) => save('admin', [{ table: 'settings', id: 'company', before: next, after: { ...next, ...over } }]);
  for (const over of [{ marks: {} }, { marks: [{ ...next.marks[0], day: 11 }] }, { marks: [{ ...next.marks[0], day: '1' }] }, { marks: [{ ...next.marks[0], base: 'x' }] }, { marks: [next.marks[0], next.marks[0]] }, { jobs: [{ key: 'la', name: 'x' }] }]) assert.equal(await code(bad(over)), '23514', JSON.stringify(over));
  const duty = (place: string) => diff(seed, { ...seed, duties: [...seed.duties, { id: 'd-l1', person: me, date: '2026-12-26', place, shift: 'S' as const }] });
  assert.equal(await code(save('nhanvien', duty(''))), '23514');
  await save('nhanvien', duty('l1'));
  // Máy chưa cập nhật gửi chuyến thiếu cột mới.
  const { step: _, gear: __, ...old } = { ...seed.trips[0], id: 'c-cu' };
  await save('dieuphoi', [{ table: 'trips', id: 'c-cu', before: null, after: old }]);
  assert.deepEqual((await as('dieuphoi', "select step, gear from public.trips where id = 'c-cu'")), [{ step: '', gear: [] }]);
  // Sửa chuyến có thiết bị từ máy chưa cập nhật thì thiết bị vẫn còn.
  const full = { ...seed.trips[0], id: 'c-cu', step: '', gear: [{ name: 'Camera nhiệt', count: 1 }] };
  await save('dieuphoi', [{ table: 'trips', id: 'c-cu', before: { ...old, step: '', gear: [] }, after: full }]);
  await save('dieuphoi', [{ table: 'trips', id: 'c-cu', before: old, after: { ...old, title: 'Đổi tên' } }]);
  assert.deepEqual((await as('dieuphoi', "select title, gear from public.trips where id = 'c-cu'")), [{ title: 'Đổi tên', gear: full.gear }]);
});

test('ngày khảo sát ai cũng thấy, nhưng không lộ gì khác của dự án không được xem', async () => {
  const p = seed.projects.find(x => x.tech !== me && x.sales !== me && x.milestones.some(m => m.key === 'khaosat' && m.plan && !m.done))!;
  await save('dieuphoi', edit(p.id, { note: 'BÍ MẬT', address: 'BÍ MẬT', contact: 'BÍ MẬT', shared: false, viewers: [], helpers: ['kt9'] }));
  await save('dieuphoi', seed.assignments.filter(a => a.project === p.id).map(a => ({ table: 'assignments', id: a.id, before: a, after: null }) as unknown as Change));
  const surveys = async (who: Who) => (await as(who, 'select public.surveys() as r'))[0].r as { id: string; milestones: object[] }[];
  const mine = await surveys('nhanvien'), one = mine.find(x => x.id === p.id)!;
  assert.notInclude((await pull('nhanvien')).rows.projects.map((x: { id: string }) => x.id), p.id, 'vẫn không xem được dự án');
  assert.sameMembers(Object.keys(one), ['id', 'company', 'tech', 'helpers', 'units', 'milestones']);
  for (const x of mine) for (const m of x.milestones) assert.sameMembers(Object.keys(m), ['key', 'from', 'plan', 'done']);
  assert.notInclude(JSON.stringify(mine), 'BÍ MẬT');
  assert.deepEqual(byId(mine), byId(surveysOf((await pull('dieuphoi')).rows as Db)), 'bản xem thử giống database');
  for (const who of ['khoa', 'la', 'anon'] as const) assert.equal(await code(surveys(who as Who)), '42501', who);
});

test('hai người sửa cùng lúc: khác trường thì giữ cả hai, cùng trường thì báo', async () => {
  const id = seed.projects[0].id;
  await save('admin', edit(id, { note: 'một' }));
  const r = await save('dieuphoi', edit(id, { address: 'hai' }));
  assert.deepInclude(r.saved[0].after, { note: 'một', address: 'hai' });
  assert.equal(await code(save('dieuphoi', edit(id, { note: 'ba' }))), 'PT409');
  const same = await save('dieuphoi', edit(id, { note: 'một' }));
  assert.deepEqual([same.saved, same.from], [[], same.seq], 'gửi lại nhóm đã ghi thì bỏ qua');
});

test('ghi cả nhóm hoặc không gì cả, và không nhận dữ liệu hỏng', async () => {
  const p = seed.projects[0];
  const bad = (table: Change['table'], after: object): Change => ({ table, id: 'z', before: null, after: { id: 'z', ...after } as Change['after'] });
  const good = edit(p.id, { note: 'không được giữ' });
  for (const [c, why] of [
    [bad('assignments', { person: 'khong-co', date: '2026-12-24', kind: 'nghi', project: '' }), '23503'],
    [bad('assignments', { person: me, date: '2026-12-24', kind: 'nghi', project: 'khong-co' }), '23503'],
    [bad('duties', { person: me, date: '24/12', place: 'CT', shift: 'S' }), '23514'],
    [bad('projects', { ...p, id: 'z', milestones: [{ key: 'a', name: 'a', plan: 'mai', done: '' }] }), '23514'],
    [bad('projects', { ...p, id: 'z', milestones: [{ key: 'a' }] }), '23514'],
    [bad('people', { name: 'thiếu trường' }), '23502'],
    [{ ...bad('people', {}), table: 'accounts' as 'people' }, '22023'],
    [{ ...bad('people', {}), id: 'khac' }, '22023'],
    [{ table: 'people', id: me, before: { ...seed.people.find(x => x.id === me)! }, after: null }, '23503'],
  ] as [Change, string][]) assert.equal(await code(save('admin', [...good, c])), why, JSON.stringify(c).slice(0, 80));
  assert.equal((await pull('admin')).rows.projects.find((x: { id: string }) => x.id === p.id).note, p.note);
});

test('chỉ tải phần đổi, và xoá dự án kèm lịch trong một lần', async () => {
  const { seq } = await pull('admin');
  assert.deepInclude(await pull('admin', seq), { whole: false, touched: [] });
  const p = seed.projects.find(x => seed.assignments.some(a => a.project === x.id))!;
  const gone = seed.assignments.filter(a => a.project === p.id);
  await save('dieuphoi', diff(seed, { ...seed, projects: seed.projects.filter(x => x !== p), assignments: seed.assignments.filter(a => a.project !== p.id) }));
  const r = await pull('admin', seq);
  assert.isFalse(r.whole);
  assert.deepEqual(r.rows, { people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] });
  assert.sameDeepMembers(r.touched, [['projects', p.id], ...gone.map(a => ['assignments', a.id])]);
  assert.isTrue((await pull('nhanvien', seq)).whole);
});

test('chỉ quản trị sửa tài khoản, và phải còn một quản trị', async () => {
  const role = (who: Who, target: Who, value: string) => as(who, 'update public.accounts set role = $1 where id = $2 returning id', [value, uuid(ids[target as 'admin'])]);
  assert.lengthOf(await role('dieuphoi', 'dieuphoi', 'admin'), 0);
  assert.equal(await code(role('admin', 'admin', 'nhanvien')), '23514');
  assert.equal(await code(as('admin', 'delete from public.accounts')), '42501');
  assert.equal(await code(as('admin', "update public.accounts set username = 'x'")), '42501');
});

test('xoá một người thì tài khoản của người đó được gỡ ra, tài khoản khác giữ nguyên', async () => {
  const linked = async () => Object.fromEntries((await pg.query<{ username: string; person: string }>('select username, person from public.accounts')).rows.map(r => [r.username, r.person]));
  const person = { ...seed.people[0], id: 'vua-them', name: 'Vừa thêm' }, more = { ...seed, people: [...seed.people, person] };
  await save('dieuphoi', diff(seed, more));
  await pg.query('update public.accounts set person = $2 where id = $1', [uuid(ids.xem), person.id]);
  const before = await linked(), { seq } = await pull('xem');
  await save('dieuphoi', diff(more, seed)); // hoàn tác, do người quản lý làm chứ không phải quản trị
  assert.deepEqual(await linked(), { ...before, xem: '' });
  assert.deepEqual((await pg.query('select role, active from public.accounts where id = $1', [uuid(ids.xem)])).rows, [{ role: 'nhanvien', active: true }]);
  assert.isTrue((await pull('xem', seq)).whole, 'quyền xem vừa đổi nên máy đó tải lại đủ');
  // Khôi phục nhầm bản rồi khôi phục lại đúng bản: người đó trở lại thì tài khoản nối lại.
  await save('dieuphoi', diff(seed, more));
  assert.deepEqual(await linked(), before);
  // Trong lúc đó quản trị gắn tài khoản với người khác thì giữ theo quản trị.
  await save('dieuphoi', diff(more, seed));
  await pg.query('update public.accounts set person = $2 where id = $1', [uuid(ids.xem), seed.people[1].id]);
  await save('dieuphoi', diff(seed, more));
  assert.equal((await linked()).xem, seed.people[1].id);
  await pg.query("update public.accounts set person = '' where id = $1", [uuid(ids.xem)]);
  await save('dieuphoi', diff(more, seed));
  // Người không gắn với tài khoản nào thì không báo cho các máy là tài khoản vừa đổi.
  await save('dieuphoi', diff(seed, more));
  const noted = async () => (await pg.query('select * from private.viewer_changed order by id')).rows, was = await noted();
  await save('dieuphoi', diff(more, seed));
  assert.deepEqual(await noted(), was);
});

test('mật khẩu tạm chưa đổi hoặc quá hạn thì không vào được dữ liệu', async () => {
  const id = uuid(ids.nhanvien);
  const issue = async (hash: string) => { // như hàm accounts khi cấp lại
    await pg.query('update auth.users set encrypted_password = $1 where id = $2', [hash, id]);
    await pg.query('update public.accounts set must_change = true where id = $1', [id]);
  };
  const blocked = async () => {
    for (const f of ['public.version()', 'public.pull()', 'public.board()', "public.save('[]')"]) assert.equal(await code(as('nhanvien', `select ${f}`)), '42501', f);
    for (const t of TABLES) assert.lengthOf(await as('nhanvien', `select * from public.${t}`), 0, t);
  };
  await pg.query('insert into auth.sessions (user_id) values ($1), ($2)', [id, uuid(ids.admin)]);
  await issue('tam-1');
  assert.isEmpty((await pg.query('select from auth.sessions where user_id = $1', [id])).rows, 'phiên cũ của người này bị đóng');
  assert.isNotEmpty((await pg.query('select from auth.sessions where user_id = $1', [uuid(ids.admin)])).rows, 'phiên của người khác còn nguyên');
  await openSessions(); // người này đăng nhập lại bằng mật khẩu tạm
  await blocked();
  assert.equal(await code(as('nhanvien', 'select public.password_changed()')), '42501', 'chưa đổi thật');
  assert.equal(await code(as('nhanvien', 'update public.accounts set must_change = false')), '42501');
  await blocked();
  await pg.query("update public.accounts set temp_until = now() - interval '1 minute' where id = $1", [id]);
  await pg.query("update auth.users set encrypted_password = 'moi' where id = $1", [id]);
  assert.equal(await code(as('nhanvien', 'select public.password_changed()')), '42501', 'quá hạn');
  await blocked();
  await issue('tam-2'); // cấp lại khi vẫn đang giữ mật khẩu tạm
  await openSessions();
  assert.equal(await code(as('nhanvien', 'select public.password_changed()')), '42501');
  await pg.query("update auth.users set encrypted_password = 'moi-2' where id = $1", [id]);
  await as('nhanvien', 'select public.password_changed()');
  assert.isAbove((await pull('nhanvien')).rows.projects.length, 0);
  assert.deepEqual((await pg.query('select must_change, temp_until from public.accounts where id = $1', [id])).rows, [{ must_change: false, temp_until: null }]);
  await pg.exec('delete from auth.sessions');
});

test('mỗi lần lưu báo một lần, chỉ người đang hoạt động nghe được', async () => {
  await pg.exec('truncate realtime.messages');
  await save('admin', edit(seed.projects[0].id, { note: 'n' }));
  assert.deepEqual(await as('nhanvien', 'select event, topic, private from realtime.messages'), [{ event: 'db', topic: 'qlda', private: true }]);
});

test('mọi bảng và hàm mở ra API đều có khoá', async () => {
  const names = async (sql: string) => (await pg.query<{ n: string }>(sql)).rows.map(r => r.n);
  assert.deepEqual(await names("select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity"), [], 'bảng thiếu RLS');
  assert.deepEqual(await names("select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')"), [], 'view bỏ qua RLS');
  for (const p of ['select', 'insert', 'update', 'delete', 'truncate']) assert.deepEqual(await names(`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('anon', oid, '${p}')`), [], `anon ${p}`);
  assert.deepEqual(await names("select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('authenticated', oid, 'truncate')"), [], 'truncate không qua RLS');
  assert.deepEqual(await names("select proname as n from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', oid, 'execute')"), [], 'anon gọi được hàm');
  assert.deepEqual(await names("select proname as n from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and (proconfig is null or not proconfig @> array['search_path=\"\"'])"), [], 'hàm chưa khoá search_path');
  assert.isFalse((await pg.query<{ b: boolean }>("select has_schema_privilege('anon', 'private', 'usage') as b")).rows[0].b);
});

test('không tự nâng quyền, không đọc tài khoản người khác, không tạo tài khoản qua bảng', async () => {
  for (const who of ['nhanvien', 'dieuphoi', 'xem'] as const) {
    const mine = uuid(ids[who]);
    assert.lengthOf(await as(who, "update public.accounts set role = 'admin', person = 'kt2', active = true where id = $1 returning id", [mine]), 0, who);
    assert.deepEqual((await as(who, 'select id from public.accounts')).map(r => r.id), [mine], who);
    assert.equal(await code(as(who, "insert into public.accounts (id, username, name, role) values ($1, 'x', 'x', 'admin')", [uuid(ids.la)])), '42501', who);
    assert.notEqual(await code(as(who, "insert into realtime.messages (extension, event, topic, private) values ('broadcast', 'db', 'qlda', true)")), '', 'không giả được thông báo');
  }
});

test('sao lưu: chỉ quản trị chụp, xem và đọc được, bản tự động bỏ qua khi không có gì đổi', async () => {
  await pg.exec('truncate private.snapshots restart identity');
  const id = Number((await as('admin', 'select public.take_snapshot() as r'))[0].r);
  const [{ r: data }] = await as('admin', 'select public.read_snapshot($1) as r', [id]);
  for (const t of TABLES) assert.deepEqual(data[t], byId<{ id: string }>(seed[t]), t);
  assert.isNull((await pg.query<{ r: unknown }>("select private.snapshot('auto') as r")).rows[0].r);
  await save('admin', edit(seed.projects[0].id, { note: 'đổi' }));
  for (let i = 0; i < 33; i++) { await pg.exec("update private.snapshots set seq = -1; select private.snapshot('auto')"); }
  const [{ r: list }] = await as('admin', 'select public.snapshots() as r');
  assert.deepEqual([list.filter((x: { kind: string }) => x.kind === 'auto').length, list.at(-1).kind, list.at(-1).projects], [30, 'manual', seed.projects.length]);
  for (const who of ['anon', 'dieuphoi', 'nhanvien', 'khoa', 'la'] as const) {
    for (const f of ['public.snapshots()', 'public.take_snapshot()', `public.read_snapshot(${id})`, "private.snapshot('manual')"]) assert.equal(await code(as(who, `select ${f}`)), '42501', `${who} ${f}`);
    assert.equal(await code(as(who, 'select * from private.snapshots')), '42501', who);
  }
});

test('ai cũng đọc, chỉ quản trị đổi được cài đặt', async () => {
  const change = diff(seed, { ...seed, settings: [{ ...seed.settings[0], trip: 1.25, steps: [{ key: 'm1', name: 'Chạy thử', range: true }] }] });
  for (const who of ['dieuphoi', 'nhanvien'] as const) assert.equal(await code(save(who, change)), '42501', who);
  await save('admin', change);
  for (const who of ['dieuphoi', 'nhanvien'] as const) {
    assert.deepEqual((await pull(who)).rows.settings, [change[0].after]);
    assert.deepEqual((await as(who, 'select public.board() as r'))[0].r.settings, [change[0].after]);
  }
  const bad = (over: object) => save('admin', [{ table: 'settings', id: 'company', before: change[0].after, after: { ...change[0].after!, ...over } }]);
  for (const over of [{ tech: ' ' }, { max: -1 }, { trip: 11 }, { steps: [{ key: 'a@b', name: 'x', range: true }] }, { steps: [{ key: 'a', name: 'x' }] }, { steps: {} }]) assert.equal(await code(bad(over)), '23514', JSON.stringify(over));
  assert.notEqual(await code(save('admin', [{ table: 'settings', id: 'khac', before: null, after: { ...DEFAULTS, id: 'khac' } }])), '');
  await as('admin', 'select public.take_snapshot()');
  assert.deepEqual((await pg.query<{ s: unknown }>("select data -> 'settings' as s from private.snapshots order by id desc limit 1")).rows[0].s, [change[0].after]);
});

test('bản xem thử theo tài khoản thấy và sửa được đúng như database thật', async () => {
  const db = demoData('2026-12-24');
  await pg.exec('truncate public.people, public.projects, public.assignments, public.duties, public.trips, public.groups, public.settings, public.customers, private.log restart identity cascade');
  await save('admin', diff(EMPTY, db));
  for (const { user } of ACCOUNTS) {
    const who = user.role;
    await pg.query('update public.accounts set person = $1 where id = $2', [user.person, uuid(ids[who])]);
    const rows = (await pull(who)).rows, mine = visible(db, user);
    for (const t of TABLES) assert.deepEqual(byId(rows[t]), byId<{ id: string }>(mine[t]), `${user.id} ${t}`);
    for (const p of mine.projects) for (const over of [{ note: 'x' }, { tech: 'kt5' }, { company: 'Tên khác' }, { helpers: ['kt6'] }, { shared: !p.shared }]) {
      const [c] = edit(p.id, over, db);
      if (!c) continue;
      const real = await code(save(who, [c]));
      assert.equal(real === '', mayChange(user, c, c.before), `${user.id} ${p.id} ${Object.keys(over)}`);
      if (!real) await save('admin', [{ ...c, before: c.after, after: c.before }]);
    }
  }
  await pg.query('update public.accounts set person = case when role in ($1, $2) then $3 else person end', ['admin', 'dieuphoi', '']);
  await pg.query('update public.accounts set person = $1 where id = $2', [me, uuid(ids.nhanvien)]);
}, 60_000);
test('bản xem thử báo cho đúng người', () => {
  const db = demoData('2026-12-24'), p = db.projects.find(x => x.id === 'p14')!, at = '';
  const log = [{ seq: 1, at, who: 'quan-ly', before: { ...p, helpers: [] }, after: p }, { seq: 2, at, who: 'quan-ly', before: p, after: { ...p, note: 'x' } }];
  assert.deepEqual(ACCOUNTS.map(a => noticesFor(log, db, a.user).map(n => n.added)), [[], [], [true]]);
});

test('dung lượng: chỉ quản trị xem và chọn gói, các phần cộng lại đúng bằng tổng', async () => {
  const use = async (who: Who) => (await as(who, 'select public.storage_use() as r'))[0].r;
  const u = await use('admin');
  assert.isNull(u.quota);
  assert.sameMembers(Object.keys(u.parts), ['history', 'snapshots', 'projects', 'duties', 'other']);
  assert.equal(Object.values(u.parts as Record<string, number>).reduce((a, b) => a + b), u.total);
  assert.isAbove(u.parts.history, 0);
  await as('admin', 'select public.set_quota(8000000000)');
  assert.equal((await use('admin')).quota, 8e9);
  assert.equal(await code(as('admin', 'select public.set_quota(5)')), '23514');
  for (const who of ['anon', 'dieuphoi', 'nhanvien', 'khoa', 'la'] as const) {
    assert.equal(await code(use(who)), '42501', who);
    assert.equal(await code(as(who, 'select public.set_quota(500000000)')), '42501', who);
    assert.equal(await code(as(who, 'select * from private.quota')), '42501', who);
  }
  await pg.exec('delete from private.quota');
});

test('khoá khôi phục: quản trị đặt, người quản lý dự án dùng để mã hoá, nhân viên không thấy', async () => {
  const { stored } = await newKey(), get = async (who: Who) => (await as(who, 'select public.backup_key() as r'))[0].r;
  assert.isNull(await get('admin'));
  assert.equal(await code(as('dieuphoi', 'select public.set_backup_key($1, $2)', [stored.pub, stored.wrapped])), '42501');
  const put = (k: typeof stored, age?: number) => code(as('admin', 'select public.set_backup_key($1, $2)', [k.pub, k.wrapped],
    { session_id: SESSION, ...(age === undefined ? {} : { amr: [{ method: 'password', timestamp: Math.round(Date.now() / 1000) - age }] }) }));
  assert.equal(await put(stored), '', 'lần đầu không hỏi mật khẩu');
  assert.equal(await put(stored), '', 'đặt lại đúng khoá đang có');
  const other = (await newKey()).stored;
  assert.deepEqual([await put(other), await put(other, 400)], ['42501', '42501'], 'đổi khoá phải vừa nhập mật khẩu');
  assert.deepEqual(await get('dieuphoi'), stored);
  assert.equal(await put(other, 10), '');
  assert.deepEqual(await get('dieuphoi'), other);
  assert.deepEqual((await pg.query('select who, pub from private.backup_key_log order by id')).rows, [stored, other].map(k => ({ who: uuid(ids.admin), pub: k.pub })));
  for (const who of ['nhanvien', 'khoa', 'la', 'anon'] as const) {
    assert.equal(await code(get(who)), '42501', who);
    assert.equal(await code(as(who, 'select public.backup_accounts()')), '42501', who);
    assert.equal(await code(as(who, 'select * from private.backup_key')), '42501', who);
  }
  const staff = (await as('dieuphoi', 'select public.backup_accounts() as r'))[0].r as { username: string }[];
  assert.notInclude(staff.map(x => x.username), 'khoa', 'không kèm tài khoản đã khoá');
  assert.sameMembers(Object.keys(staff[0]), ['username', 'name', 'role', 'person']);
  await pg.exec('delete from private.backup_key');
});

test('dựng lại công ty từ file: đủ dữ liệu, chạy lại lần hai không nhân đôi', async () => {
  await pg.exec('truncate public.people, public.projects, public.assignments, public.duties, public.trips, public.groups, public.settings, public.customers, private.log restart identity cascade');
  const { stored } = await newKey(), asked: Record<string, string>[] = [];
  let broken = true;
  const send = (async (url: string, init: { body?: string }) => {
    const path = url.replace('https://x', ''), body = JSON.parse(init.body ?? '{}');
    if (path.startsWith('/auth/v1/token')) return Response.json({ access_token: 't' });
    if (path.endsWith('/rpc/pull')) return Response.json(await pull('admin'));
    if (path.endsWith('/rpc/save')) return Response.json(await save('admin', body.changes));
    if (path.endsWith('/rpc/set_backup_key')) { await as('admin', 'select public.set_backup_key($1, $2)', [body.pub, body.wrapped]); return Response.json(null); }
    if (path.startsWith('/rest/v1/accounts')) return Response.json([{ id: 'cu', username: 'da-co@vi-du.test', role: 'nhanvien' }]);
    if (broken) { broken = false; return Response.json({ message: 'chưa sẵn sàng' }, { status: 404 }); }
    asked.push(body);
    return body.username === 'loi@vi-du.test' ? Response.json({ error: 'Email không hợp lệ.' }, { status: 422 }) : Response.json({ password: 'tam' });
  }) as unknown as typeof fetch;
  const person = (username: string, role: 'admin' | 'nhanvien' = 'nhanvien') => ({ username, name: username, role, person: '' });
  const from = { db: seed, key: stored, staff: [person('sep@vi-du.test', 'admin'), person('da-co@vi-du.test'), person('moi@vi-du.test'), person('loi@vi-du.test')] };
  const go = () => revive({ url: 'https://x', key: 'k' }, { email: 'admin@vi-du.test', password: 'p' }, from, send, () => {}, async () => {});
  const out = await go();
  assert.deepEqual(out.map(x => [x.staff.username, x.password, x.error]), [['da-co@vi-du.test', 'tam', ''], ['moi@vi-du.test', 'tam', ''], ['loi@vi-du.test', '', 'Email không hợp lệ.']]);
  assert.deepEqual(asked[0], { reset: 'cu' });
  const check = async () => { const { rows } = await pull('admin'); for (const t of TABLES) assert.deepEqual(rows[t], byId<{ id: string }>(seed[t]), t); };
  await check();
  await go();
  await check();
  await pg.exec('delete from private.backup_key');
});

test('phiên bị đóng thì token cũ hết quyền ngay, của quản trị cũng như của người khác', async () => {
  const gone = { session_id: uuid(9) };
  assert.equal((await as('admin', 'select public.my_role() as r'))[0].r, 'admin', 'chỉ cần mật khẩu');
  assert.isNull((await as('admin', 'select public.my_role() as r', [], gone))[0].r);
  for (const t of TABLES) assert.lengthOf(await as('admin', `select * from public.${t}`, [], gone), 0, t);
  for (const sql of ['select public.pull(null)', 'select public.snapshots()', 'select public.take_snapshot()', 'select public.backup_key()', 'select public.backup_accounts()', `select public.hand_over('${uuid(ids.dieuphoi)}')`]) assert.equal(await code(as('admin', sql, [], gone)), '42501', sql);
  assert.lengthOf(await as('admin', 'select * from public.accounts', [], gone), 1, 'chỉ thấy dòng của mình');
  assert.lengthOf(await as('admin', "update public.accounts set role = 'admin' where role = 'nhanvien' returning id", [], gone), 0);
  for (const who of ['nhanvien', 'dieuphoi'] as const) {
    assert.isNull((await as(who, 'select public.my_role() as r', [], gone))[0].r, who);
    assert.equal(await code(as(who, 'select public.pull(null)', [], gone)), '42501', who);
    assert.equal((await as(who, 'select public.my_role() as r'))[0].r, who, 'phiên đang mở vẫn dùng được');
  }
  const role = async () => (await as('admin', 'select public.my_role() as r'))[0].r;
  await pg.query("update auth.sessions set not_after = now() - interval '1 minute' where id = $1", [SESSION]);
  assert.isNull(await role(), 'phiên hết hạn');
  await pg.query('update auth.sessions set not_after = null, user_id = $2 where id = $1', [SESSION, uuid(ids.nhanvien)]);
  assert.isNull(await role(), 'phiên của người khác');
  // Khoá tài khoản thì các phiên của đúng người đó bị đóng.
  await as('dieuphoi', 'select 1');
  await pg.query('update public.accounts set active = false where id = $1', [uuid(ids.nhanvien)]);
  assert.lengthOf((await pg.query('select from auth.sessions where user_id = $1', [uuid(ids.nhanvien)])).rows, 0);
  await pg.query('update public.accounts set active = true where id = $1', [uuid(ids.nhanvien)]);
});

test('hai điều kiện cùng có hiệu lực: phiên phải còn mở với mọi tài khoản, và quản trị phải ở đúng máy', async () => {
  const other = '00000000-0000-4000-9000-000000000120', closed = '00000000-0000-4000-9000-000000000121';
  const role = async (who: Who, session: string) => (await as(who, 'select public.my_role() as r', [], { session_id: session }))[0].r;
  await as('admin', "select public.admin_seat('ma-rieng-cua-may-van-phong', 'VAN-PHONG', 'claim')");
  for (const who of ['admin', 'dieuphoi', 'nhanvien'] as const) {
    await pg.query('insert into auth.sessions (id, user_id) values ($1, $2)', [other, uuid(ids[who])]);
    assert.deepEqual([await role(who, sessionOf(who)), await role(who, other), await role(who, closed)], [who, who === 'admin' ? null : who, null], who);
    await pg.query('delete from auth.sessions where id = $1', [other]);
  }
  await pg.exec('delete from private.admin_machine');
});

test('quản trị chỉ dùng được trên một máy: máy thứ hai bị chặn, chuyển sang thì máy trước bị đăng xuất', async () => {
  const s = (n: number) => `00000000-0000-4000-9000-00000000010${n}`, jwt = (n: number) => ({ session_id: s(n), amr: [{ method: 'password', timestamp: Math.round(Date.now() / 1000) }] });
  const open = (n: number, who: keyof typeof ids = 'admin') => pg.query('insert into auth.sessions values ($1, $2) on conflict do nothing', [s(n), uuid(ids[who])]);
  const seat = async (n: number, op: string, pc = n) => (await as('admin', 'select public.admin_seat($1, $2, $3) as r', [`ma-rieng-cua-may-so-${pc}`, `MAY-${pc}`, op], jwt(n)))[0].r;
  const role = async (n: number) => (await as('admin', 'select public.my_role() as r', [], jwt(n)))[0].r;
  const live = async () => (await pg.query<{ id: string }>('select id from auth.sessions where user_id = $1 order by id', [uuid(ids.admin)])).rows.map(r => r.id);
  const IN = { state: 'in', name: '' };
  await pg.exec('delete from auth.sessions');
  await open(1);
  assert.deepEqual([await role(1), await seat(1, 'look')], ['admin', IN], 'chưa máy nào nhận chỗ thì như trước');
  assert.deepEqual([await seat(1, 'claim'), await seat(1, 'claim'), await role(1)], [IN, IN, 'admin']);

  await open(2);
  assert.deepEqual([await seat(2, 'look'), await seat(2, 'claim'), await role(2)], [{ state: 'busy', name: 'MAY-1' }, { state: 'busy', name: 'MAY-1' }, null]);
  for (const sql of ['select public.pull(null)', 'select public.snapshots()', 'select public.upgrade($$[]$$::jsonb)', 'select public.storage_use()']) assert.equal(await code(as('admin', sql, [], jwt(2))), '42501', sql);
  assert.lengthOf(await as('admin', "update public.accounts set name = 'x' where role = 'nhanvien' returning id", [], jwt(2)), 0);
  assert.equal(await role(1), 'admin', 'máy đang dùng không bị ảnh hưởng');

  // Nhập lại mật khẩu trên chính máy đang giữ thì mở thêm một phiên phụ. Máy khác không nhận phiên phụ được.
  assert.equal((await seat(2, 'join')).state, 'busy');
  assert.deepEqual([await seat(2, 'join', 1), await role(2), await role(1)], [IN, 'admin', 'admin']);
  await pg.query('delete from auth.sessions where id = $1', [s(2)]);

  await open(3);
  await pg.exec('truncate realtime.messages');
  assert.deepEqual([await seat(3, 'take'), await role(3), await role(1), await live()], [IN, 'admin', null, [s(3)]]);
  assert.lengthOf((await pg.query("select from realtime.messages where event = 'db'")).rows, 1, 'máy trước biết ngay');
  assert.deepEqual(await seat(1, 'claim'), { state: 'gone', name: 'MAY-3' });
  assert.equal((await seat(1, 'take')).state, 'gone', 'phiên đã đóng không giành lại được');

  // Cùng một máy đăng nhập lại thì vào thẳng, phiên cũ bị đóng. Máy đang giữ đăng xuất rồi thì máy khác vào thẳng.
  await open(4);
  assert.deepEqual([await seat(4, 'claim', 3), await live()], [IN, [s(4)]]);
  await pg.query('delete from auth.sessions where id = $1', [s(4)]);
  await open(5);
  assert.deepEqual([await role(5), await seat(5, 'claim'), await role(5)], ['admin', IN, 'admin']);

  await open(6, 'dieuphoi');
  const ask = "select public.admin_seat('ma-rieng-cua-may-so-6', 'MAY-6', 'take')";
  for (const who of ['dieuphoi', 'nhanvien', 'anon'] as const) assert.equal(await code(as(who, ask, [], jwt(6))), '42501', who);
  assert.equal(await code(as('admin', ask.replace('take', 'khac'), [], jwt(5))), '22023');
  assert.equal((await as('dieuphoi', 'select public.my_role() as r', [], jwt(6)))[0].r, 'dieuphoi', 'tài khoản khác dùng được nhiều máy');
  await pg.exec('delete from private.admin_machine; delete from auth.sessions');
});

test('chuyển quyền quản trị: chỉ sang tài khoản mới, và chỉ khi người đó đặt xong mật khẩu', async () => {
  const jwt = (age: number) => ({ session_id: SESSION, amr: [{ method: 'password', timestamp: Math.round(Date.now() / 1000) - age }] });
  const uid = (who: Who) => uuid(ids[who as 'admin']);
  const row = async (who: Who) => (await pg.query<{ role: string; active: boolean; heir: boolean }>('select role, active, heir from public.accounts where id = $1', [uid(who)])).rows[0];
  const give = (who: Who, to: Who, age = 10) => code(as(who, 'select public.hand_over($1)', [uid(to)], jwt(age)));
  const claim = (who: Who) => code(as(who, 'select public.password_changed()'));
  const kept = (await pg.query('select * from public.accounts order by id')).rows;
  assert.equal(await code(as('admin', "update public.accounts set role = 'admin' where id = $1", [uid('dieuphoi')])), '23514');
  assert.equal(await code(as('admin', 'update public.accounts set active = true where id = $1', [uid('khoa')])), '23514', 'mở khoá quản trị cũ cũng là thêm người');
  assert.equal(await code(pg.query("insert into public.accounts (id, username, name, role) values ($1, 'x', 'x', 'admin')", [uid('la')])), '23514');
  for (const to of ['admin', 'khoa', 'la', 'dieuphoi', 'nhanvien'] as const) assert.equal(await give('admin', to), '23514', `${to} không phải tài khoản mới`);

  // Tài khoản mới, như hàm accounts tạo.
  await pg.query("update auth.users set encrypted_password = 'tam' where id = $1", [uid('la')]);
  await pg.query("insert into public.accounts (id, username, name, role) values ($1, 'la', 'Người mới', 'nhanvien')", [uid('la')]);
  assert.equal(await give('admin', 'la', 400), '42501', 'nhập mật khẩu đã lâu');
  for (const who of ['dieuphoi', 'nhanvien', 'la'] as const) assert.equal(await give(who, 'la'), '42501', who);
  assert.equal(await give('admin', 'la'), '');
  assert.equal(await give('admin', 'la'), '23514', 'mỗi lúc chỉ mời một người');
  assert.notEqual(await code(as('admin', 'update public.accounts set heir = true where id = $1', [uid('nhanvien')])), '', 'không tự ghi được cột heir');

  // Chưa đặt mật khẩu thì chưa ai mất, chưa ai được gì.
  assert.equal(await claim('la'), '42501');
  assert.deepEqual([await row('admin'), await row('la')], [{ role: 'admin', active: true, heir: false }, { role: 'nhanvien', active: true, heir: true }]);
  assert.equal(await code(as('la', 'select public.pull()')), '42501');

  // Huỷ: chỉ quản trị, và lời mời cũ hết tác dụng.
  for (const who of ['dieuphoi', 'nhanvien', 'la'] as const) assert.equal(await code(as(who, 'select public.cancel_hand_over()')), '42501', who);
  assert.equal(await code(as('admin', 'select public.cancel_hand_over()')), '');
  await pg.query("update auth.users set encrypted_password = 'moi' where id = $1", [uid('la')]);
  await claim('la');
  assert.deepEqual([await row('admin'), await row('la')], [{ role: 'admin', active: true, heir: false }, { role: 'admin', active: false, heir: false }]);

  // Mời lại đúng tài khoản đó, lần này nhận.
  await pg.query("update public.accounts set role = 'nhanvien', active = true, must_change = true where id = $1", [uid('la')]);
  assert.equal(await give('admin', 'la'), '');
  await pg.query("update auth.users set encrypted_password = 'moi nua' where id = $1", [uid('la')]);
  assert.equal(await claim('la'), '');
  assert.deepEqual([await row('admin'), await row('la')], [{ role: 'admin', active: false, heir: false }, { role: 'admin', active: true, heir: false }]);
  assert.lengthOf((await pg.query('select from auth.sessions where user_id = $1', [uid('admin')])).rows, 0, 'phiên của quản trị trước bị đóng');
  assert.equal(await code(as('admin', 'select public.pull()')), '42501');
  const own = '00000000-0000-4000-9000-000000000099';
  await pg.query('insert into auth.sessions values ($1, $2)', [own, uid('la')]);
  assert.equal((await as('la', 'select public.my_role() as r', [], { session_id: own }))[0].r, 'admin');

  await pg.query('update public.accounts set active = (id = $1) where id in ($1, $2)', [uid('admin'), uid('la')]);
  await pg.query('delete from public.accounts where id = $1', [uid('la')]);
  assert.deepEqual((await pg.query('select * from public.accounts order by id')).rows, kept, 'tài khoản của người khác không đổi');
});

test('hồ sơ: ai được nộp, tải, gắn; chỉ đúng máy lưu hồ sơ mới trả lời', async () => {
  const own = seed.projects.find(p => p.tech === me)!, other = seed.projects.find(p => p.tech !== me && p.sales !== me && !p.shared && !p.viewers.includes(me) && !p.helpers.includes(me) && !seed.assignments.some(a => a.person === me && a.project === p.id))!;
  const A = 'may-a-0000000000', B = 'may-b-0000000000';
  const rpc = async (who: Who, name: string, ...args: unknown[]) => (await as(who, `select public.${name}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as r`, args))[0].r;
  const no = (who: Who, name: string, ...args: unknown[]) => code(rpc(who, name, ...args));
  const names = async (who: Who) => (await rpc(who, 'files')).list.map((f: { name: string }) => f.name).sort();

  // Người ngoài không làm được gì, không ai đọc thẳng được bảng.
  for (const who of ['anon', 'khoa', 'la'] as const) {
    for (const [f, ...a] of [['files'], ['offer_file', own.id, 'a', 1], ['drop_file', uuid(1)], ['call_hub', uuid(1), 'tai', 'x'], ['call_answer', uuid(1)], ['set_hub', A, 'x'], ['hub_calls', A]] as [string, ...unknown[]][]) assert.equal(await no(who, f, ...a), '42501', `${who} ${f}`);
  }
  for (const t of ['files', 'hub', 'calls']) for (const who of ['admin', 'nhanvien'] as const) assert.equal(await code(as(who, `select * from private.${t}`)), '42501');

  for (const who of ['dieuphoi', 'nhanvien'] as const) assert.equal(await no(who, 'set_hub', A, 'x'), '42501');
  assert.isNull((await rpc('nhanvien', 'files')).hub);
  await rpc('admin', 'set_hub', A, 'Máy A');
  assert.deepEqual((await rpc('nhanvien', 'files')).hub, { name: 'Máy A', on: true, device: '' }, 'nhân viên không thấy mã máy');

  // Nộp: chỉ dự án mình phụ trách.
  assert.equal(await no('nhanvien', 'offer_file', other.id, 'a.zip', 5), '42501');
  assert.equal(await no('nhanvien', 'offer_file', 'khong-co', 'a.zip', 5), '42501');
  for (const bad of ['a/b.zip', 'a\\b.zip', '..', 'a:b', 'a\u0007.zip', ' ']) assert.equal(await no('nhanvien', 'offer_file', own.id, bad, 5), '22023', bad);
  const mine = await rpc('nhanvien', 'offer_file', own.id, 'nop.zip', 5);
  assert.deepEqual([await names('nhanvien'), await names('dieuphoi')], [['nop.zip'], ['nop.zip']]);
  assert.equal(await no('dieuphoi', 'call_hub', mine, 'gui', 'x'), '42501', 'không gửi thay người khác');
  assert.equal(await no('nhanvien', 'call_hub', mine, 'tai', 'x'), '22023', 'chưa gửi xong thì chưa tải được');
  const call = await rpc('nhanvien', 'call_hub', mine, 'gui', 'loi-chao');
  for (const who of ['dieuphoi', 'nhanvien'] as const) for (const [f, ...a] of [['hub_calls', A], ['answer_call', A, call, 'x'], ['file_done', A, mine, 'x'], ['link_file', A, own.id, 'x', 1, 'x']] as [string, ...unknown[]][]) assert.equal(await no(who, f, ...a), '42501', `${who} ${f}`);
  assert.isNull(await rpc('admin', 'hub_calls', B), 'máy khác của quản trị');
  assert.equal(await no('admin', 'answer_call', B, call, 'x'), '42501');
  const [got] = await rpc('admin', 'hub_calls', A);
  assert.deepInclude(got, { id: call, op: 'gui', offer: 'loi-chao', file: mine, name: 'nop.zip', size: 5, company: own.company });
  await rpc('admin', 'answer_call', A, call, 'tra-loi');
  assert.lengthOf(await rpc('admin', 'hub_calls', A), 0);
  assert.equal(await rpc('nhanvien', 'call_answer', call), 'tra-loi');
  assert.isNull(await rpc('dieuphoi', 'call_answer', call), 'chỉ người gọi đọc được câu trả lời');
  assert.equal(await no('admin', 'file_done', A, mine, ''), '22023');
  await rpc('admin', 'file_done', A, mine, 'D:\\ho-so\\nop.zip');
  assert.equal(await no('nhanvien', 'drop_file', mine), '42501', 'đã nộp thì người nộp không tự gỡ');

  // Tài liệu cũ: chỉ ai xem được dự án mới thấy và tải, không ai thấy đường dẫn trừ quản trị.
  const old = await rpc('admin', 'link_file', A, other.id, 'cu.pdf', 9, 'D:\\bi-mat\\cu.pdf'), seen = await rpc('admin', 'link_file', A, own.id, 'cu2.pdf', 9, 'D:\\bi-mat\\cu2.pdf');
  assert.deepEqual([await names('nhanvien'), (await names('dieuphoi')).length], [['cu2.pdf', 'nop.zip'], 3]);
  for (const who of ['nhanvien', 'dieuphoi'] as const) assert.notInclude(JSON.stringify(await rpc(who, 'files')), 'bi-mat');
  assert.equal(await no('nhanvien', 'call_hub', old, 'tai', 'x'), '42501');
  await rpc('nhanvien', 'call_hub', seen, 'tai', 'x');
  await rpc('nhanvien', 'call_hub', seen, 'tai', 'y');
  const calls = await rpc('admin', 'hub_calls', A);
  assert.deepEqual(calls.map((c: { offer: string; path: string; here: boolean }) => [c.offer, c.path, c.here]), [['y', 'D:\\bi-mat\\cu2.pdf', true]], 'gọi lại thì bỏ cuộc gọi trước');

  // Đổi máy: máy cũ hết quyền ngay, file cũ được báo là không nằm ở máy mới.
  await rpc('admin', 'set_hub', B, 'Máy B');
  assert.isNull(await rpc('admin', 'hub_calls', A));
  assert.isFalse((await rpc('admin', 'hub_calls', B))[0].here);
  await pg.exec("update private.hub set seen = now() - interval '4 minutes'");
  assert.isFalse((await rpc('nhanvien', 'files')).hub.on);
  await rpc('admin', 'hub_calls', B);
  assert.isTrue((await rpc('nhanvien', 'files')).hub.on);
  await rpc('dieuphoi', 'drop_file', old);
  await pg.query("insert into private.files (project, kind, name, size, sender, who) select $1, 'nop', 'x', 1, $2, 'x' from generate_series(1, 200)", [own.id, uuid(ids.nhanvien)]);
  assert.equal(await no('nhanvien', 'offer_file', own.id, 'a.zip', 5), '22023', 'quá nhiều file chờ');
  assert.equal(await no('dieuphoi', 'offer_file', own.id, 'a.zip', 5), '', 'người khác không bị vướng');
  await pg.exec('delete from private.files; delete from private.hub');
});

test('chuyển lịch sử về máy lưu hồ sơ: chỉ phần cũ, khớp mới xoá, đồng bộ và thông báo không đổi', async () => {
  const A = 'may-a-0000000000', B = 'may-b-0000000000', p = seed.projects.find(x => x.tech === me)!;
  const rpc = async (who: Who, name: string, ...args: unknown[]) => (await as(who, `select public.${name}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as r`, args))[0].r;
  const no = (who: Who, name: string, ...args: unknown[]) => code(rpc(who, name, ...args));
  const log = async () => (await pg.query<{ seq: number }>('select seq from private.log order by seq')).rows.map(x => x.seq);
  await rpc('admin', 'set_hub', A, 'Máy A');
  const trim = (device: string, last: unknown, sha: unknown) => ['history_trim', device, last, sha, 9, 'D:\\x.gz'] as [string, ...unknown[]];
  for (const who of ['anon', 'khoa', 'la', 'nhanvien', 'dieuphoi'] as const) for (const [f, ...a] of [['history_state'], ['history_next', A], trim(A, 1, 'x')] as [string, ...unknown[]][]) assert.equal(await no(who, f, ...a), '42501', `${who} ${f}`);
  for (const [f, ...a] of [['history_next', B], trim(B, 1, 'x')] as [string, ...unknown[]][]) assert.equal(await no('admin', f, ...a), '42501', `máy khác ${f}`);
  for (const t of ['packs', 'trimmed']) assert.equal(await code(as('admin', `select * from private.${t}`)), '42501');

  assert.isNull(await rpc('admin', 'history_next', A), 'mọi thứ còn mới');
  assert.equal(await no('admin', ...trim(A, 1, 'x')), '22023', 'chưa đủ cũ thì không xoá được');
  await pg.exec("update private.log set at = now() - interval '36 days'");
  const old = await log(), top = old.at(-1)!;
  await save('dieuphoi', edit(p.id, { deadline: '2030-01-01' }));
  await pg.exec(`update private.log set at = now() - interval '34 days' where seq > ${top}`);
  const { rows } = await pull('admin'), bell = await rpc('nhanvien', 'notices');
  const s0 = await rpc('admin', 'history_state');
  assert.deepEqual([s0.waiting, s0.moved], [old.length, 0]);
  const a = await rpc('admin', 'history_next', A);
  assert.equal(createHash('sha256').update(a.text).digest('hex'), a.sha);
  assert.deepEqual(JSON.parse(a.text).map((r: { seq: number }) => r.seq), old.slice(0, a.rows));
  assert.deepEqual([a.first, a.last], [old[0], old[a.rows - 1]]);
  assert.equal(await no('admin', ...trim(A, a.last, 'a'.repeat(64))), '22023', 'mã băm sai');
  assert.equal(await no('admin', ...trim(A, top + 1, a.sha)), '22023', 'đoạn còn mới');
  assert.lengthOf(await log(), old.length + 1, 'tới đây chưa mất dòng nào');

  let last = 0, n = 0;
  for (let x = a; x; x = await rpc('admin', 'history_next', A)) { assert.isAbove(x.first, last); await rpc('admin', ...trim(A, x.last, x.sha)); last = x.last; n += x.rows; }
  await rpc('admin', ...trim(A, a.last, a.sha)); // gọi lại không xoá thêm
  assert.deepEqual([n, await log()], [old.length, [top + 1]]);
  const s1 = await rpc('admin', 'history_state');
  assert.deepEqual([s1.waiting, s1.ready, s1.moved], [0, 0, old.length]);
  assert.deepEqual((await pull('admin')).rows, rows);
  assert.deepEqual(await rpc('nhanvien', 'notices'), bell);
  assert.isTrue((await pull('admin', top - 1)).whole, 'máy lâu không mở thì tải lại toàn bộ');
  await pg.exec('delete from private.viewer_changed where true'); // quản trị vừa bị đổi quyền ở các bài trên đúng vào số này
  assert.isFalse((await pull('admin', top)).whole);

  // Dòng mới nhất luôn còn dù đã cũ, nếu không số phiên bản sẽ tụt.
  await pg.exec("update private.log set at = now() - interval '99 days'");
  assert.isNull(await rpc('admin', 'history_next', A));
  assert.equal((await pull('admin')).seq, top + 1);
  await pg.exec('delete from private.packs; delete from private.trimmed; delete from private.hub');
});

// ---------- Bản web trên điện thoại ----------

const phoneJwt = (session: string) => ({ session_id: session, amr: [{ method: 'otp', timestamp: 1 }] });
const pcJwt = { session_id: SESSION, amr: [{ method: 'password', timestamp: 1 }] };
const server = async <T = any>(sql: string, args: unknown[]) => pg.transaction(async tx => { await tx.exec('set local role service_role'); return (await tx.query<T>(sql, args)).rows; });
const scan = async (c: string, phone: string) => (await server('select public.pair_scan($1, $2, $3) as r', [c, phone, 'iPhone']))[0].r as string | null;
const claim = async (c: string, phone: string) => (await server('select public.pair_claim($1, $2) as r', [c, phone]))[0].r as { state: string; email?: string };
const start = async (who: Who, c: string) => (await as(who, 'select public.pair_start($1) as r', [c], pcJwt))[0].r as string;
const answer = (who: Who, id: string, number: string, allow = true) => as(who, 'select public.pair_answer($1, $2, $3)', [id, number, allow], pcJwt);
const long = (x: string) => x.repeat(43);
/** Nối xong một điện thoại, trả về phiên của nó. */
async function joined(who: 'nhanvien' | 'dieuphoi', n: number, ready = true) {
  const session = `00000000-0000-4000-9000-0000000001${String(n).padStart(2, '0')}`, c = `${long('m').slice(2)}${10 + n}`, phone = `${long('k').slice(2)}${10 + n}`;
  const id = await start(who, c), number = await scan(c, phone);
  await answer(who, id, number!);
  assert.deepEqual(await claim(c, phone), { state: 'in', email: who });
  await pg.query('insert into auth.sessions (id, user_id) values ($1, $2)', [session, uuid(ids[who])]);
  await pg.query("insert into auth.mfa_amr_claims values ($1, 'otp')", [session]);
  if (ready) await as(who, 'select public.phone_ready($1)', [phone], phoneJwt(session));
  return { session, phone, jwt: phoneJwt(session) };
}
const clean = async () => { await pg.exec('delete from private.pairings; delete from private.phones; delete from auth.sessions'); await openSessions(); };

test('nối điện thoại: mã dùng một lần, máy quét đầu tiên giữ mã, chỉ chủ tài khoản cho vào được', async () => {
  await clean();
  const c = long('a'), mine = long('b'), other = long('c'), id = await start('nhanvien', c);
  assert.notInclude(JSON.stringify((await pg.query('select * from private.pairings')).rows), c, 'mã chỉ được giữ dạng băm');
  assert.equal((await claim(c, mine)).state, 'gone', 'chưa quét');
  const number = await scan(c, mine);
  assert.match(number!, /^\d{3}$/);
  assert.equal(await scan(c, mine), number, 'mạng chập chờn quét lại vẫn là số đó');
  assert.isNull(await scan(c, other));
  assert.equal((await claim(c, mine)).state, 'wait');
  assert.equal(await code(answer('nhanvien', id, '000')), '23514');
  assert.equal(await code(answer('dieuphoi', id, number!)), '23514');
  assert.equal((await claim(c, mine)).state, 'wait');
  await answer('nhanvien', id, number!);
  assert.equal((await claim(c, other)).state, 'gone');
  assert.deepEqual(await claim(c, mine), { state: 'in', email: 'nhanvien' });
  assert.equal((await claim(c, mine)).state, 'gone');
  // Từ chối, và mã quá ba phút.
  const no = await start('nhanvien', c);
  await scan(c, mine);
  await answer('nhanvien', no, '', false);
  assert.equal((await claim(c, mine)).state, 'gone');
  const late = await start('nhanvien', c), n = await scan(c, mine);
  await pg.exec("update private.pairings set at = now() - interval '4 minutes'");
  assert.equal(await code(answer('nhanvien', late, n!)), '23514');
  assert.isNull((await as('nhanvien', 'select public.pair_state($1) as r', [late], pcJwt))[0].r);
  assert.isNull(await scan(c, mine));
});

test('không ai nối điện thoại thay người khác được, quản trị không dùng điện thoại', async () => {
  await clean();
  for (const who of ['anon', 'admin', 'khoa', 'la'] as const) assert.equal(await code(as(who, 'select public.pair_start($1)', [long('a')], pcJwt)), '42501', who);
  for (const who of ['anon', 'nhanvien', 'admin'] as const) {
    assert.equal(await code(as(who, 'select public.pair_scan($1, $1, $1)', [long('a')])), '42501', who);
    assert.equal(await code(as(who, 'select public.pair_claim($1, $1)', [long('a')])), '42501', who);
    for (const t of ['site', 'pairings', 'phones']) assert.equal(await code(as(who, `select * from private.${t}`)), '42501', `${who} ${t}`);
  }
  // Bị khoá sau khi đã cho vào thì không lấy được phiên.
  const c = long('a'), id = await start('nhanvien', c), n = await scan(c, long('b'));
  await answer('nhanvien', id, n!);
  await pg.query('update public.accounts set active = false where id = $1', [uuid(ids.nhanvien)]);
  assert.equal((await claim(c, long('b'))).state, 'gone');
  await pg.query('update public.accounts set active = true where id = $1', [uuid(ids.nhanvien)]);
});

test('điện thoại thấy đúng phần của người đó, không ghi được gì, gỡ là mất quyền ngay', async () => {
  await clean();
  const { jwt, session } = await joined('nhanvien', 1);
  assert.deepEqual((await as('nhanvien', 'select public.pull(null) as r', [], jwt))[0].r.rows, (await pull('nhanvien')).rows);
  const p = seed.projects.find(x => x.tech === me)!;
  assert.equal(await code(as('nhanvien', 'select public.save($1::jsonb)', [JSON.stringify(edit(p.id, { note: 'từ điện thoại' }))], jwt)), '42501');
  assert.equal(await code(as('nhanvien', 'update public.projects set note = $1', ['x'], jwt)), '42501');
  assert.equal(await code(as('nhanvien', 'select public.pair_start($1)', [long('z')], jwt)), '42501', 'không tự nối thêm máy');
  assert.equal(await code(as('nhanvien', 'select public.drop_phones()', [], jwt)), '42501');
  assert.lengthOf((await as('dieuphoi', 'select public.my_phones() as r', [], pcJwt))[0].r, 0, 'không thấy điện thoại của người khác');
  const [phone] = (await as('nhanvien', 'select public.my_phones() as r', [], pcJwt))[0].r;
  assert.equal(phone.device, 'iPhone');
  await as('dieuphoi', 'select public.drop_phone($1)', [phone.id], pcJwt);
  assert.equal(await code(as('nhanvien', 'select public.pull(null)', [], jwt)), '', 'người khác không gỡ được');
  await as('nhanvien', 'select public.drop_phone($1)', [phone.id], pcJwt);
  assert.equal(await code(as('nhanvien', 'select public.pull(null)', [], jwt)), '42501');
  assert.lengthOf((await pg.query('select from auth.sessions where id = $1', [session])).rows, 0);
});

test('phiên không qua mã QR thì không đọc được gì, kể cả của quản trị', async () => {
  await clean();
  const { jwt, phone } = await joined('nhanvien', 2, false);
  for (const who of ['nhanvien', 'admin'] as const) assert.equal(await code(as(who, 'select public.pull(null)', [], jwt)), '42501', who);
  assert.equal(await code(as('dieuphoi', 'select public.phone_ready($1)', [phone], jwt)), '42501');
  assert.equal(await code(as('nhanvien', 'select public.phone_ready($1)', [long('x')], jwt)), '42501');
  await as('nhanvien', 'select public.phone_ready($1)', [phone], jwt);
  assert.equal(await code(as('nhanvien', 'select public.pull(null)', [], jwt)), '');
  assert.equal(await code(as('nhanvien', 'select public.phone_ready($1)', [phone], phoneJwt(SESSION))), '42501', 'chỗ đã có phiên giữ');
});

test('còn điện thoại đang nối thì không đổi được mật khẩu, email; gỡ hết rồi mới đổi', async () => {
  await clean();
  const pc = '00000000-0000-4000-9000-000000000777', id = uuid(ids.nhanvien);
  await pg.query('insert into auth.sessions (id, user_id) values ($1, $2)', [pc, id]);
  await pg.query("insert into auth.mfa_amr_claims values ($1, 'password')", [pc]);
  const { jwt } = await joined('nhanvien', 3, false);
  const change = (column: string) => pg.query(`update auth.users set ${column} = 'moi' where id = $1`, [id]);
  for (const c of ['encrypted_password', 'email', 'email_change', 'phone', 'phone_change']) assert.equal(await code(change(c)), '42501', c);
  assert.equal(await code(pg.query("update auth.users set encrypted_password = 'x' where id = $1", [uuid(ids.dieuphoi)])), '', 'người khác không bị ảnh hưởng');
  await as('nhanvien', 'select public.drop_phones()', [], { ...pcJwt, session_id: pc });
  assert.equal(await code(change('encrypted_password')), '');
  assert.equal(await code(as('nhanvien', 'select public.pull(null)', [], jwt)), '42501');
  assert.sameMembers((await pg.query<{ id: string }>('select id from auth.sessions where user_id = $1', [id])).rows.map(r => r.id), [pc, sessionOf('nhanvien')], 'phiên trên máy tính còn nguyên');
});

test('địa chỉ bản web: chỉ quản trị đặt, chỉ nhận https', async () => {
  await clean();
  await openSessions();
  const put = (who: Who, url: string) => as(who, 'select public.set_site_address($1)', [url]);
  await put('admin', 'https://gantto.cong-ty-a.workers.dev/');
  for (const who of ['nhanvien', 'dieuphoi', 'khoa'] as const) assert.equal(await code(put(who, 'https://ke-xau.vn/')), '42501', who);
  for (const bad of ['http://a.vn/', 'javascript:alert(1)//', 'https://a.vn/#x', 'https://a.vn@b.vn/']) assert.equal(await code(put('admin', bad)), '23514', bad);
  assert.equal((await as('nhanvien', 'select public.site_address() as r'))[0].r, 'https://gantto.cong-ty-a.workers.dev/');
  assert.equal(await code(as('anon', 'select public.site_address()')), '42501');
  await put('admin', '');
  assert.equal((await as('nhanvien', 'select public.site_address() as r'))[0].r, '');
});

// ---------- Chấm công trên điện thoại ----------

const vnDay = (back: number) => new Date(Date.now() + 7 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);

test('điện thoại chấm công được hôm nay và hôm qua, đúng quyền như trên máy tính, không ghi được gì khác', async () => {
  await clean();
  const { jwt } = await joined('nhanvien', 4), boss = await joined('dieuphoi', 5);
  const other = seed.people.find(p => p.id !== me)!.id;
  const fresh = (await pg.query<{ person: string; date: string }>('select person, date from public.duties')).rows;
  const free = (person: string, back: number) => !fresh.some(d => d.person === person && d.date === vnDay(back));
  assert.isTrue(free(me, 0) && free(me, 1) && free(me, 2) && free(other, 0), 'dữ liệu mẫu chưa chấm mấy ngày này');
  const duty = (person: string, back: number, id: string) => ({ id, person, date: vnDay(back), place: 'VP', shift: 'S' });
  const put = (who: Who, d: object, token = jwt) => as(who, 'select public.save($1::jsonb)', [JSON.stringify([{ table: 'duties', id: (d as { id: string }).id, before: null, after: d }])], token);
  assert.equal(await code(put('nhanvien', duty(me, 0, 'd-dt0'))), '');
  assert.equal(await code(put('nhanvien', duty(me, 1, 'd-dt1'))), '');
  assert.equal(await code(put('nhanvien', duty(me, 2, 'd-dt2'))), '42501', 'hôm kia thì không');
  assert.equal(await code(put('nhanvien', duty(other, 0, 'd-dt3'))), '42501', 'công của người khác');
  assert.equal(await code(as('nhanvien', "update public.duties set date = $1 where id = 'd-dt1'", [vnDay(5)], jwt)), '42501', 'không dời sang ngày cũ');
  assert.equal(await code(put('dieuphoi', duty(other, 0, 'd-dt4'), boss.jwt)), '', 'quản lý dự án chấm cho người khác');
  assert.equal(await code(put('dieuphoi', duty(other, 3, 'd-dt5'), boss.jwt)), '42501');
  // Ngày cũ vẫn sửa được trên máy tính.
  assert.equal(await code(save('nhanvien', [{ table: 'duties', id: 'd-pc', before: null, after: duty(me, 2, 'd-pc') } as Change])), '');
  assert.equal(await code(as('nhanvien', "delete from public.duties where id = 'd-pc'", [], jwt)), '42501', 'điện thoại không xoá được ngày cũ');
  assert.lengthOf(await as('nhanvien', "delete from public.duties where id = 'd-dt1' returning id", [], jwt), 1);
  const p = seed.projects.find(x => x.tech === me)!;
  assert.equal(await code(as('nhanvien', 'select public.save($1::jsonb)', [JSON.stringify(edit(p.id, { note: 'từ điện thoại' }))], jwt)), '42501', 'dự án vẫn chỉ xem');
  for (const t of ['people', 'trips', 'settings']) assert.equal(await code(as('dieuphoi', `delete from public.${t}`, [], boss.jwt)), '42501', t);
});

test('một buổi chỉ một dòng chấm công: máy gửi sau bị báo như khi người khác vừa sửa, đổi loại công vẫn được', async () => {
  const d = (id: string, place = 'VP') => ({ id, person: me, date: '2026-12-29', place, shift: 'C' });
  const add = (who: Who, x: object) => save(who, [{ table: 'duties', id: (x as { id: string }).id, before: null, after: x } as Change]);
  assert.equal(await code(add('dieuphoi', d('d-a'))), '');
  assert.equal(await code(add('nhanvien', d('d-b', 'CT'))), 'PT409');
  assert.equal(await code(as('dieuphoi', "insert into public.duties values ('d-c', $1, '2026-12-29', 'CT', 'C')", [me])), 'PT409', 'kể cả khi ghi thẳng vào bảng');
  assert.equal(await code(add('nhanvien', { ...d('d-d'), shift: 'S' })), '', 'buổi khác thì được');
  // Đổi loại công: xoá dòng cũ, thêm dòng mới trong cùng một lần.
  assert.equal(await code(save('nhanvien', [{ table: 'duties', id: 'd-a', before: d('d-a'), after: null }, { table: 'duties', id: 'd-e', before: null, after: d('d-e', 'CT') }] as Change[])), '');
  // Dòng trùng có từ trước vẫn giữ, gộp lại thì được.
  await pg.exec("set session_replication_role = replica; insert into public.duties values ('d-f', 'kt1', '2026-12-30', 'VP', 'S'), ('d-g', 'kt1', '2026-12-30', 'CT', 'S'); set session_replication_role = default");
  assert.equal(await code(save('dieuphoi', [{ table: 'duties', id: 'd-g', before: { id: 'd-g', person: 'kt1', date: '2026-12-30', place: 'CT', shift: 'S' }, after: null } as Change])), '');
  assert.lengthOf((await pg.query("select from public.duties where person = 'kt1' and date = '2026-12-30'")).rows, 1);
});

// ---------- Thông báo đẩy ----------

const KEY = 'B'.repeat(87), sub = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: 'A'.repeat(87), auth: 'C'.repeat(22) });
const join = (who: Who, jwt: object, s = sub(1), morning = 7, remind = false) =>
  as(who, 'select public.push_join($1, $2, $3, $4, $5)', [s.endpoint, s.p256dh, s.auth, morning, remind], jwt);
const work = async () => (await server('select public.push_work() as r', []))[0].r;
/** Đặt giờ Việt Nam cho lượt gửi thông báo, vì chỉ những điện thoại có thể nhận tin lúc đó mới được trả về. */
const clock = (hhmm: string) => pg.exec(`create or replace function private.vn_now() returns timestamp language sql stable set search_path = '' as $$ select private.vn_today() + time '${hhmm}' $$`);
beforeAll(() => clock('08:00'));

test('thông báo đẩy: chỉ điện thoại đã nối mới đăng ký được, chỉ thấy đăng ký của mình, gỡ điện thoại là mất đăng ký', async () => {
  await clean();
  await pg.exec('delete from private.push_key');
  const a = await joined('nhanvien', 6), b = await joined('dieuphoi', 7);
  assert.equal((await as('nhanvien', 'select public.push_key() as r', [], a.jwt))[0].r, '');
  assert.equal(await code(join('nhanvien', a.jwt)), '55000', 'quản trị chưa bật');
  await pg.query('insert into private.push_key (public) values ($1)', [KEY]);
  assert.equal((await as('nhanvien', 'select public.push_key() as r', [], a.jwt))[0].r, KEY);
  for (const [who, jwt] of [['nhanvien', pcJwt], ['admin', pcJwt], ['anon', a.jwt], ['dieuphoi', a.jwt]] as const) assert.equal(await code(join(who, jwt)), '42501', `${who} ${JSON.stringify(jwt).slice(0, 30)}`);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://ke-xau.vn/fcm.googleapis.com/x', 'https://fcm.googleapis.com.ke-xau.vn/x', 'https://127.0.0.1/x', 'https://push.apple.com.vn/x'])
    assert.equal(await code(join('nhanvien', a.jwt, { ...sub(1), endpoint: bad })), '22023', `chỉ máy chủ thông báo của trình duyệt: ${bad}`);
  for (const [i, good] of ['https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x'].entries()) {
    await join('nhanvien', a.jwt, { ...sub(1), endpoint: good + i });
  }
  for (const bad of [{ ...sub(1), p256dh: 'ngắn' }, { ...sub(1), auth: 'A'.repeat(23) }]) assert.equal(await code(join('nhanvien', a.jwt, bad)), '23514');
  assert.equal(await code(join('nhanvien', a.jwt, sub(1), 12)), '23514', 'giờ báo buổi sáng');
  await join('nhanvien', a.jwt);
  await join('nhanvien', a.jwt, sub(2), 8, true); // trình duyệt đổi đăng ký thì thay, không thêm
  assert.equal(await code(join('dieuphoi', b.jwt, sub(3))), '42501', 'tài khoản không gắn với ai trong Nhân sự');
  const c = await joined('nhanvien', 9);
  await join('nhanvien', c.jwt, sub(3));
  assert.deepEqual((await as('nhanvien', 'select public.push_mine() as r', [], a.jwt))[0].r, { endpoint: sub(2).endpoint, morning: 8, remind: true });
  for (const who of ['nhanvien', 'dieuphoi', 'admin'] as const) {
    for (const t of ['push_key', 'push_subs']) assert.equal(await code(as(who, `select * from private.${t}`, [], a.jwt)), '42501', t);
    for (const f of ['push_work()', "push_done('[]')"]) assert.equal(await code(as(who, `select public.${f}`, [], pcJwt)), '42501', f);
  }
  // Gửi thử chỉ trả về đăng ký của chính điện thoại đó, và không gửi dồn dập.
  assert.deepEqual((await as('nhanvien', 'select public.push_test() as r', [], a.jwt))[0].r, sub(2));
  assert.equal(await code(as('nhanvien', 'select public.push_test()', [], a.jwt)), '55000');
  // Hàm push thấy đủ người và dữ liệu.
  const w = await work();
  assert.equal(w.key, KEY);
  assert.sameMembers(w.subs.map((s: { endpoint: string }) => s.endpoint), [sub(2).endpoint, sub(3).endpoint]);
  assert.equal(w.subs.find((s: { endpoint: string }) => s.endpoint === sub(2).endpoint).person, me);
  assert.isAbove(w.db.projects.length, 0);
  // Gỡ điện thoại, hoặc phiên của nó bị đóng, là mất đăng ký.
  const [phone] = (await pg.query<{ id: string }>('select id from private.phones where session = $1', [a.session])).rows;
  await as('nhanvien', 'select public.drop_phone($1)', [phone.id], pcJwt);
  assert.lengthOf((await work()).subs, 1);
  await pg.query('delete from auth.sessions where id = $1', [c.session]);
  assert.lengthOf((await work()).subs, 0);
  assert.lengthOf((await pg.query('select from private.push_subs')).rows, 0);
});

test('thông báo đẩy: báo thay đổi của người khác ở dự án mình phụ trách và chuyến mình được thêm vào, không báo lại', async () => {
  await clean();
  await pg.exec('delete from private.push_key');
  await pg.query('insert into private.push_key (public) values ($1)', [KEY]);
  const a = await joined('nhanvien', 8);
  await join('nhanvien', a.jwt);
  assert.deepEqual((await work()).subs[0].notices, [], 'thay đổi trước lúc bật không báo');
  const p = seed.projects.find(x => x.tech === me)!, other = seed.projects.find(x => x.tech !== me && x.sales !== me && !x.helpers.includes(me))!;
  await save('dieuphoi', edit(p.id, { deadline: '2027-02-02' }));
  await save('dieuphoi', edit(other.id, { deadline: '2027-02-03' }));
  await save('nhanvien', edit(p.id, { note: 'tự sửa' }, { ...seed, projects: seed.projects.map(x => (x.id === p.id ? { ...x, deadline: '2027-02-02' } : x)) }));
  const trip = { ...seed.trips[0], id: 'c-day', people: [{ person: me, role: '' }] };
  await save('dieuphoi', diff(seed, { ...seed, trips: [...seed.trips, trip] }));
  const [s] = (await work()).subs;
  assert.deepEqual(s.notices.map((n: { project: string }) => n.project), [p.id]);
  assert.deepEqual(s.trips.map((t: { id: string }) => t.id), ['c-day']);
  const top = Math.max(...s.trips.map((t: { seq: number }) => t.seq));
  await server('select public.push_done($1::jsonb)', [JSON.stringify([{ id: s.id, seq: top, day: '2026-12-27', count: 1, morning_on: null, evening_on: null, remind_on: null, last_at: new Date().toISOString() }])]);
  const [again] = (await work()).subs;
  assert.deepEqual([again.notices, again.trips, again.count], [[], [], 1]);
  await server('select public.push_done($1::jsonb)', [JSON.stringify([{ id: s.id, gone: true }])]);
  assert.lengthOf((await work()).subs, 0);
});

test('thông báo đẩy: hôm nay đã nhận đủ số tin thì thôi đọc dữ liệu cho người đó, sang ngày mới lại xét', async () => {
  await clean();
  await pg.exec('delete from private.push_key');
  await pg.query('insert into private.push_key (public) values ($1)', [KEY]);
  const a = await joined('nhanvien', 8), p = seed.projects.find(x => x.tech === me)!;
  await join('nhanvien', a.jwt);
  await save('dieuphoi', edit(p.id, { deadline: '2027-03-03' }));
  const { rows: [{ today, yesterday }] } = await pg.query<{ today: string; yesterday: string }>("select private.vn_today()::text as today, (private.vn_today() - 1)::text as yesterday");
  const [s] = (await work()).subs, last_at = new Date(Date.now() - 4 * 3_600_000).toISOString();
  assert.lengthOf(s.notices, 1);
  /** Còn thay đổi chưa báo, tin trước đã quá 3 giờ. */
  const after = async (day: string, count: number) => {
    await server('select public.push_done($1::jsonb)', [JSON.stringify([{ id: s.id, seq: s.seq, day, count, morning_on: day, evening_on: null, remind_on: null, last_at }])]);
    return work();
  };
  assert.lengthOf((await after(today, MAX_A_DAY - 1)).subs, 1, 'còn một tin');
  const full = await after(today, MAX_A_DAY);
  assert.deepEqual([full.subs, full.db.projects], [[], []]);
  assert.lengthOf((await after(yesterday, MAX_A_DAY)).subs, 1, 'ngày mới');
});

// ---------- Việc chạy nền ----------

const health = async () => (await as('admin', 'select public.health() as r'))[0].r;
const beats = (set: string, name: string) => pg.query(`update private.beats set ${set} where name = $1`, [name]);

test('không điện thoại nào đăng ký thì lượt gửi thông báo không đọc dữ liệu, và vẫn tính là đã chạy', async () => {
  await clean();
  await pg.exec("delete from private.push_key; update private.beats set ok_at = null where name = 'thong-bao'");
  await pg.query('insert into private.push_key (public) values ($1)', [KEY]);
  const idle = await work();
  assert.deepEqual(idle.subs, []);
  assert.isBelow(JSON.stringify(idle).length, 1024);
  assert.deepEqual(Object.values(idle.db).filter(v => Array.isArray(v) && v.length), []);
  assert.isNotNull((await health()).push.ok);
  const a = await joined('nhanvien', 6);
  await join('nhanvien', a.jwt);
  await beats('ok_at = null', 'thong-bao');
  const busy = await work();
  assert.sameMembers(Object.keys(busy), Object.keys(idle));
  assert.sameMembers(Object.keys(busy.db), Object.keys(idle.db));
  assert.isAbove(busy.db.projects.length, 0);
  assert.isNull((await health()).push.ok, 'có người nhận thì gửi xong mới tính');
  await server("select public.push_done('[]')", []);
  assert.isNotNull((await health()).push.ok);
});

test('tình trạng chạy nền: chỉ quản trị xem được, báo trễ đúng hạn, sao lưu đêm hỏng thì ghi lại lý do', async () => {
  for (const who of ['anon', 'nhanvien', 'dieuphoi', 'khoa'] as const) assert.equal(await code(as(who, 'select public.health()')), '42501', who);
  for (const who of ['admin', 'nhanvien'] as const) for (const sql of ['select * from private.beats', 'select private.nightly()', "select private.beat('sao-luu')"]) assert.equal(await code(as(who, sql)), '42501', sql);
  await clean();
  const phone = await joined('dieuphoi', 7);
  assert.equal(await code(as('dieuphoi', 'select public.health()', [], phone.jwt)), '42501');
  await pg.exec("delete from private.push_key; delete from private.beats where name = 'sao-luu'");
  const off = await health();
  assert.deepEqual([off.backup, off.push], [null, null], 'chưa bật thì không có gì để báo');
  assert.isAbove(off.pull, 1000);

  await pg.exec('select private.nightly()');
  const copies = async () => (await pg.query('select from private.snapshots')).rows.length, n = await copies();
  await beats("ok_at = now() - interval '49 hours'", 'sao-luu');
  assert.isTrue((await health()).backup.late);
  await pg.exec('select private.nightly()');
  assert.equal(await copies(), n, 'không có gì mới thì không chụp thêm');
  assert.deepInclude((await health()).backup, { late: false, note: '', fail: null }, 'nhưng vẫn là đã chạy');
  const { rows: [{ d: real }] } = await pg.query<{ d: string }>("select pg_get_functiondef('private.snapshot(text)'::regprocedure) as d");
  await pg.exec("create or replace function private.snapshot(wanted text) returns bigint language plpgsql security definer set search_path = '' as $$ begin raise exception 'hết chỗ'; end $$");
  await pg.exec('select private.nightly()');
  const bad = (await health()).backup;
  assert.deepEqual([bad.note, !!bad.ok, !!bad.fail], ['hết chỗ', true, true]);
  await pg.exec(real);
  await pg.exec('select private.nightly()');
  assert.equal((await health()).backup.note, '');

  // Vừa bật thông báo đẩy thì tính từ lúc bật, không báo trễ ngay.
  await beats("since = now() - interval '9 days', ok_at = null", 'thong-bao');
  await pg.query('insert into private.push_key (public) values ($1)', [KEY]);
  assert.isFalse((await health()).push.late);
  await pg.exec("update private.push_key set at = now() - interval '2 hours' where true");
  assert.isTrue((await health()).push.late);
  await work();
  assert.isFalse((await health()).push.late);
});

test('dọn dữ liệu tạm: một bước hỏng thì các bước khác vẫn chạy, ghi lại lý do, lần sau dọn được thì hết báo', async () => {
  const old = async () => {
    await pg.exec("delete from private.pairings where true");
    await pg.query("insert into private.pairings (code, account, at) select 'dọn', id, now() - interval '2 days' from public.accounts where role = 'admin' and active");
  };
  const left = async () => (await pg.query("select from private.pairings where at < now() - interval '1 day'")).rows.length;
  // Sổ của pg_cron đổi kiểu cột thì bước cuối hỏng.
  await pg.exec("create schema if not exists cron; create table cron.job_run_details (end_time text, start_time text); insert into cron.job_run_details values ('x', 'x')");
  try {
    await old();
    await pg.exec('select private.nightly()');
    const bad = await health();
    assert.equal(await left(), 0);
    assert.match(bad.tidy.note, /^sổ chạy nền: /);
    assert.equal(bad.backup.note, '', 'sao lưu không liên quan');
  } finally { await pg.exec('drop table cron.job_run_details'); }
  await pg.exec('select private.nightly()');
  assert.equal((await health()).tidy.note, '');
});

// ---------- Dung lượng và băng thông ----------

test('một dòng quá lớn thì không lưu được, dòng lớn sẵn vẫn sửa nhỏ đi được', async () => {
  const p = seed.projects.find(x => x.tech === me)!, rows = async () => Number((await pg.query<{ n: number }>('select count(*)::int as n from private.log')).rows[0].n);
  await pg.query('update public.projects x set (note, deadline) = (r.note, r.deadline) from jsonb_populate_record(null::public.projects, $2) r where x.id = $1', [p.id, JSON.stringify(p)]);
  const was = (await pg.query<{ r: typeof p }>('select to_jsonb(x) as r from public.projects x where id = $1', [p.id])).rows[0].r, n = await rows();
  const note = (text: string, from = was) => save('dieuphoi', [{ table: 'projects', id: p.id, before: from, after: { ...from, note: text } } as unknown as Change]);
  assert.match(await note('ă'.repeat(150_000)).then(() => '', (e: Error) => e.message), /quá dài/);
  assert.match(await as('nhanvien', 'update public.projects set note = $1 where id = $2', ['x'.repeat(300_000), p.id]).then(() => '', (e: Error) => e.message), /quá dài/, 'ghi thẳng vào bảng cũng bị chặn');
  assert.equal(await rows(), n);
  assert.equal(await code(note('x'.repeat(20_000))), '', 'dài hết mức ô Ghi chú cho gõ thì được');
  // Dòng lớn có từ trước khi có giới hạn.
  await pg.query("set session_replication_role = replica");
  await pg.query('update public.projects set note = $1 where id = $2', ['x'.repeat(400_000), p.id]);
  await pg.query('set session_replication_role = default');
  const huge = { ...was, note: 'x'.repeat(400_000) };
  assert.equal(await code(note('x'.repeat(399_000), huge)), '');
  assert.equal(await code(note(p.note, { ...was, note: 'x'.repeat(399_000) })), '');
  assert.equal(await code(as('nhanvien', 'insert into public.duties values ($1, $2, private.x(), $3, $4)'.replace('private.x()', "'2026-12-01'"), ['i'.repeat(6000), me, 'VP', 'S'])), '22023', 'mã dòng dài vô lý');
});

test('nhân viên không tự chấm công vô hạn về sau, quản lý thì không bị giới hạn', async () => {
  const [{ now }] = (await pg.query<{ now: string }>('select private.vn_today()::text as now')).rows, why = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);
  const punch = (who: Who, id: string, n: number) => why(as(who, "insert into public.duties values ($1, $2, $3, 'VP', 'S')", [id, me, addDays(now, n)])), far = /tối đa một năm/;
  const { rows: [{ rules }] } = await pg.query<{ rules: object }>('select rules from public.settings');
  await pg.exec("update public.settings set rules = '{}' where true"); // bài trước có thể đã tắt quyền tự chấm hoặc khoá công
  assert.match(await punch('nhanvien', 'xa-1', 401), far);
  assert.match(await punch('nhanvien', 'xa-2', -3651), far);
  assert.match(await why(as('nhanvien', "insert into public.duties values ('xa-3', $1, '9999-12-31', 'VP', 'S')", [me])), far);
  assert.equal(await punch('nhanvien', 'xa-4', 399), '');
  assert.match(await why(as('nhanvien', "update public.duties set date = '3000-01-01' where id = 'xa-4'")), far);
  assert.equal(await punch('dieuphoi', 'xa-5', 401), '');
  await pg.exec("delete from public.duties where id like 'xa-%'");
  await pg.query('update public.settings set rules = $1 where true', [JSON.stringify(rules)]);
});

test('hỏi lại danh sách đang có thì chỉ nhận dấu, có đổi mới nhận lại, mỗi người theo quyền của mình', async () => {
  const ask = async (who: Who, what: string, known = '') => (await as(who, 'select public.fresh($1, $2) as r', [what, known]))[0].r as { mark: string; list?: unknown };
  for (const [what, fn] of [['files', 'files'], ['notices', 'notices'], ['surveys', 'surveys']]) for (const who of ['dieuphoi', 'nhanvien'] as const) {
    const first = await ask(who, what);
    assert.deepEqual(first.list, (await as(who, `select public.${fn}() as r`))[0].r, `${what} ${who}`);
    assert.deepEqual(await ask(who, what, first.mark), { mark: first.mark });
  }
  const { mark } = await ask('dieuphoi', 'files');
  await pg.query("insert into private.files (project, kind, name, size, who) values ($1, 'nop', 'moi.pdf', 1, 'A')", [seed.projects[0].id]);
  assert.isDefined((await ask('dieuphoi', 'files', mark)).list);
  await pg.exec("delete from private.files where name = 'moi.pdf'");
  assert.equal(await code(ask('dieuphoi', 'accounts')), '22023');
  for (const who of ['anon', 'khoa'] as const) assert.equal(await code(ask(who, 'files')), '42501', who);
});

test('thông báo đẩy chỉ đọc dữ liệu khi có thể có tin để gửi', async () => {
  await clean();
  await pg.exec('delete from private.push_key');
  await pg.query('insert into private.push_key (public) values ($1)', [KEY]);
  const a = await joined('nhanvien', 8);
  await join('nhanvien', a.jwt, sub(1), 7, true);
  const at = async (hhmm: string, set = '') => { await clock(hhmm); if (set) await pg.exec(`update private.push_subs set ${set} where true`); const w = await work(); assert.equal(w.db.projects.length > 0, w.subs.length > 0); return w.subs.length; };
  const today = 'private.vn_today()';
  assert.deepEqual([await at('03:00'), await at('06:45'), await at('07:00'), await at('11:45'), await at('12:00')], [0, 0, 1, 1, 0], 'buổi sáng, từ giờ đã chọn');
  assert.equal(await at('07:15', `morning_on = ${today}`), 0, 'đã báo sáng nay');
  assert.deepEqual([await at('17:15'), await at('17:30'), await at('21:30')], [0, 1, 0], 'nhắc chấm công');
  assert.deepEqual([await at('17:45', `remind_on = ${today}`), await at('18:00'), await at('18:15', `evening_on = ${today}`)], [0, 1, 0], 'chuyến ngày mai');
  const p = seed.projects.find(x => x.tech === me)!;
  await pg.exec("select set_config('test.uid', '', false)");
  await pg.query("update public.projects set deadline = '2027-03-03' where id = $1", [p.id]);
  assert.deepEqual([await at('02:00'), await at('10:00'), await at('10:00', 'last_at = now()'), await at('10:00', "last_at = now() - interval '4 hours'"), await at('21:00')], [0, 1, 0, 1, 0], 'có thay đổi thì báo trong giờ, cách nhau ba tiếng');
  await clock('08:00');
});
