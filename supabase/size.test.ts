// Mỗi lượt gọi tải về bao nhiêu với công ty 30 người sau một năm. Chỉ chặn theo dung lượng, vì thời gian trên máy CI lúc nhanh lúc chậm.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, assert, beforeAll, test } from 'vitest';
import * as L from '../src/logic';
import { makeSeed } from '../src/seed';
import { STUBS } from './stubs';

const PEOPLE = 30, DAYS = 365, TODAY = '2026-12-29', KB = 1024;
const seed = makeSeed(TODAY), uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`, session = (n: number) => `00000000-0000-4000-9000-00000000000${n}`;
let pg: PGlite;
const put = (t: string, rows: object[]) => pg.query(`insert into public.${t} select * from jsonb_populate_recordset(null::public.${t}, $1)`, [JSON.stringify(rows)]);
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(STUBS);
  const dir = new URL('./migrations/', import.meta.url);
  for (const f of fs.readdirSync(dir).sort()) await pg.exec(fs.readFileSync(new URL(f, dir), 'utf8'));
  await pg.exec('delete from public.settings where true');
  await put('settings', seed.settings);
  // Mã dòng dài như mã thật, xem newId() trong src/store.ts.
  const id = (t: string, i: number) => `${t}mfz${String(i).padStart(15, '0')}`, pick = <T>(l: readonly T[], i: number) => l[i % l.length];
  const people = many(PEOPLE, i => ({ ...pick(seed.people, i), id: id('n', i), name: `Nhân viên ${i}`, short: `NV${i}` })), who = (i: number) => pick(people, i).id;
  await put('people', people);
  const projects = many(240, i => ({ ...pick(seed.projects, i), id: id('p', i), company: `Công ty Khách hàng ${i}`, tech: who(i), sales: who(i * 7 + 3), helpers: [], viewers: [], shared: false }));
  await put('projects', projects);
  await put('customers', projects.slice(0, 120).map((p, i) => ({ id: id('k', i), name: p.company, short: `KH${i}` })));
  await put('assignments', many(1050, i => ({ ...pick(seed.assignments, i), id: id('a', i), person: who(i), project: pick(projects, i * 13).id, date: L.addDays(TODAY, -(i % DAYS)) })));
  await put('trips', many(480, i => ({ ...pick(seed.trips, i), id: id('c', i), project: pick(projects, i * 11).id, people: [{ person: who(i), role: '' }] })));
  await put('duties', many(DAYS, d => d).filter(d => d % 7 < 5).flatMap(d => people.map((p, i) => ({ ...seed.duties[0], id: id('d', d * 100 + i), person: p.id, date: L.addDays(TODAY, -d) }))));
  await pg.query('insert into auth.users (id, email) values ($1, $2)', [uuid(1), 'ql@vi-du.test']);
  await pg.query("insert into public.accounts (id, username, name, role, person, active, must_change) values ($1, 'ql', 'ql', 'dieuphoi', '', true, false)", [uuid(1)]);
  await pg.query('insert into auth.sessions (id, user_id) values ($1, $2)', [session(1), uuid(1)]);
  await pg.exec("insert into private.files (project, kind, name, size, ready, who) select 'p', 'nop', 'ho so ' || i || '.pdf', 1, true, 'A' from generate_series(1, 2000) i");
}, 60_000);
afterAll(() => pg.close());

const size = (sql: string, args: unknown[] = []) => pg.transaction(async tx => {
  await tx.query("select set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [uuid(1), JSON.stringify({ session_id: session(1) })]);
  await tx.exec('set local role authenticated');
  return (await tx.query<{ n: number }>(`select octet_length((${sql})::text) as n`, args)).rows[0].n / KB;
});

/* Vượt ngưỡng nghĩa là mỗi lần mở phần mềm hoặc mỗi lượt chạy nền tải nhiều hơn trước. Có lý do chính đáng thì mới nâng ngưỡng. */
test('dung lượng mỗi lượt gọi không phình ra', async () => {
  const seq = (await pg.query<{ s: number }>('select private.latest()::int as s')).rows[0].s;
  const got = {
    'pull toàn bộ': [await size('public.pull()'), 1700],
    'pull 10 thay đổi': [await size('public.pull($1)', [seq - 10]), 5],
    claude_pull: [await size('public.claude_pull()'), 700],
    'hỏi lại 2.000 hồ sơ không đổi': [await size("public.fresh('files', $1)", [(await pg.transaction(async tx => { await tx.query("select set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [uuid(1), JSON.stringify({ session_id: session(1) })]); return (await tx.query<{ m: string }>("select public.fresh('files', '') ->> 'mark' as m")).rows[0].m; }))]), 1],
    'push_work không ai nhận': [(await pg.query<{ n: number }>('select octet_length(public.push_work()::text) as n')).rows[0].n / KB, 1],
  };
  for (const [what, [kb, most]] of Object.entries(got)) assert.isBelow(kb, most, `${what}: ${kb.toFixed(1)} KB`);
  if (process.env.GANTTO_SIZE) console.log(got);
});

/* Thời gian lúc nhanh lúc chậm nên đếm số lần hỏi quyền: hỏi lại cho từng hồ sơ thì 2.000 hồ sơ mất hơn một giây, mà máy nào cũng gọi hàm này đều đặn. */
test('danh sách hồ sơ hỏi quyền một lần cho cả lượt gọi, không hỏi lại cho từng hồ sơ', () => pg.transaction(async tx => {
  const asked = async () => (await tx.query<{ n: number }>("select coalesce(pg_stat_get_xact_function_calls('private.role()'::regprocedure), 0)::int as n")).rows[0].n;
  await tx.query("select set_config('track_functions', 'all', true), set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [uuid(1), JSON.stringify({ session_id: session(1) })]);
  const was = await asked(), { rows: [{ n }] } = await tx.query<{ n: number }>("select jsonb_array_length(public.files() -> 'list') as n");
  assert.equal(n, 2000);
  assert.isBelow(await asked() - was, 10);
}));

/* Ai sửa một dự án thì mọi máy hỏi lại thông báo, nên không được mở lịch sử dự án của người khác, xem DB-28 trong docs/db-audit/STATE.md. */
test('thông báo chỉ xét lịch sử những dự án của người hỏi', () => pg.transaction(async tx => {
  const person = (await tx.query<{ id: string }>('select id from public.people order by id limit 1')).rows[0].id;
  await tx.query("select set_config('track_functions', 'all', true), set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [uuid(1), JSON.stringify({ session_id: session(1) })]);
  await tx.exec('set local session_replication_role = replica'); // công ty thử này không có quản trị
  await tx.query('update public.accounts set person = $1 where id = $2', [person, uuid(1)]);
  await tx.exec('set local session_replication_role = origin');
  await tx.exec("update public.projects set deadline = '2027-06-01' where true; update private.log set who = null where tbl = 'projects'");
  const asked = async () => (await tx.query<{ n: number }>("select coalesce(pg_stat_get_xact_function_calls('private.leads(text,text,jsonb,text)'::regprocedure), 0)::int as n")).rows[0].n;
  const mine = (await tx.query<{ n: number }>('select count(*)::int as n from public.projects where $1 in (tech, sales)', [person])).rows[0].n;
  const was = await asked(), { rows: [{ n }] } = await tx.query<{ n: number }>("select jsonb_array_length(public.notices() -> 'list') as n");
  assert.isAtLeast(n, mine);
  assert.isBelow(await asked() - was, 240); // ít hơn số dự án, trong khi lịch sử có đủ mọi dự án
  await tx.rollback();
}));
