// Tải phần vừa đổi phải ra đúng như tải lại toàn bộ, với mọi người và mọi chuỗi thay đổi, và không nhắc tới thứ người đó không được xem.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, assert, beforeAll, test } from 'vitest';
import { received, TABLES, type Item, type Received } from '../src/changes';
import { makeSeed } from '../src/seed';
import * as L from '../src/logic';
import type { Db } from '../src/types';
import { STUBS } from './stubs';

type Got = Received & { seq: number };
const seed = makeSeed('2026-12-24'), uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const STAFF = [2, 3, 4], WHO = seed.people.slice(0, 5).map(p => p.id);
let pg: PGlite;
const row = (t: string, r: object) => pg.query(`insert into public.${t} select * from jsonb_populate_record(null::public.${t}, $1)`, [JSON.stringify(r)]);
const put = (t: string, id: string, over: object) => pg.query(`update public.${t} x set (${Object.keys(over).join(', ')}) = row(${Object.keys(over).map(k => `r.${k}`).join(', ')}) from jsonb_populate_record(null::public.${t}, $2) r where x.id = $1`, [id, JSON.stringify(over)]);
const pull = (n: number, since: number | null): Promise<Got> => pg.transaction(async tx => {
  await tx.query("select set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [uuid(n), JSON.stringify({ session_id: `00000000-0000-4000-9000-00000000000${n}` })]);
  await tx.exec('set local role authenticated');
  return (await tx.query<{ r: Got }>('select public.pull($1) as r', [since])).rows[0].r;
});
const EMPTY = { version: 2 } as unknown as Db;
const sorted = (db: Db) => Object.fromEntries(TABLES.map(t => [t, [...db[t] as unknown as Item[]].sort((a, b) => (a.id < b.id ? -1 : 1))]));

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(STUBS);
  const dir = new URL('./migrations/', import.meta.url);
  for (const f of fs.readdirSync(dir).sort()) await pg.exec(fs.readFileSync(new URL(f, dir), 'utf8'));
  await pg.exec('delete from public.settings');
  for (const t of ['people', 'settings'] as const) for (const r of seed[t]) await row(t, r);
  for (const [n, role, person] of [[1, 'admin', ''], [2, 'nhanvien', WHO[0]], [3, 'nhanvien', WHO[1]], [4, 'nhanvien', '']] as const) {
    await pg.query('insert into auth.users values ($1, $2)', [uuid(n), `${n}@vi-du.test`]);
    await pg.query('insert into public.accounts (id, username, name, role, person, active, must_change) values ($1, $2, $2, $3, $4, true, false)', [uuid(n), `${n}`, role, person]);
  }
  await row('groups', { id: 'g', name: 'Nhóm', members: [], people: [] });
  await pg.exec('update public.accounts set temp_until = null; delete from private.temporary');
  for (const n of [1, 2, 3, 4]) await pg.query('insert into auth.sessions values ($1, $2)', [`00000000-0000-4000-9000-00000000000${n}`, uuid(n)]); // mỗi người một phiên đang mở
}, 60_000);
afterAll(() => pg.close());

const project = (id: string, over: object = {}) => ({ ...seed.projects[0], id, company: `Công ty ${id}`, tech: '', sales: '', helpers: [], viewers: [], shared: false, note: '', ...over });
const trip = (id: string, over: object = {}) => ({ ...seed.trips[0], id, project: '', title: `Chuyến ${id}`, people: [], ...over });
const job = (id: string, over: object = {}) => ({ ...seed.assignments[0], id, person: WHO[4], project: '', ...over });

test('hàng nghìn thay đổi ngẫu nhiên: tải phần đổi luôn khớp tải toàn bộ', async () => {
  let x = 20261226, serial = 0;
  const rnd = (n: number) => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return (x >> 8) % n; }, one = <T>(l: readonly T[]) => l[rnd(l.length)];
  const some = () => WHO.filter(() => rnd(4) === 0), ids: Record<'projects' | 'assignments' | 'trips' | 'duties' | 'customers', string[]> = { projects: [], assignments: [], trips: [], duties: [], customers: [] };
  const called = () => `Khách ${rnd(6)}`, client = (id: string) => ({ id, name: rnd(2) ? called() : `Công ty ${id}`, short: rnd(3) ? called() : '' });
  const add = async (t: keyof typeof ids, make: (id: string) => object) => { const id = `${t[0]}${++serial}`; await row(t, make(id)); ids[t].push(id); };
  const drop = async (t: keyof typeof ids) => { const id = one(ids[t]); if (id) { await pg.query(`delete from public.${t} where id = $1`, [id]); ids[t] = ids[t].filter(i => i !== id); } };
  const lead = () => (rnd(3) ? '' : one(WHO)), crew = () => some().map(person => ({ person, role: 'Vai' })), of = () => (rnd(5) ? one(ids.projects) ?? '' : '');
  const ops = [
    () => add('projects', id => project(id, { tech: lead(), sales: lead(), helpers: some(), viewers: some(), shared: !rnd(4) })),
    () => put('projects', one(ids.projects), { note: `n${++serial}` }), () => put('projects', one(ids.projects), { note: `n${++serial}` }),
    () => put('projects', one(ids.projects), one([{ shared: !!rnd(2) }, { viewers: some() }, { helpers: some() }, { tech: lead() }, { sales: lead() }, { company: `Đổi tên ${++serial}` }, { company: called() }, { company: called() }])),
    () => add('assignments', id => job(id, { person: one(WHO), project: of() })), () => put('assignments', one(ids.assignments), one([{ person: one(WHO) }, { project: of() }, { date: '2027-01-02' }])), () => drop('assignments'),
    () => add('trips', id => trip(id, { project: of(), people: crew() })), () => put('trips', one(ids.trips), one([{ people: crew() }, { project: of() }, { title: `T${++serial}` }])), () => drop('trips'),
    () => add('duties', id => ({ ...seed.duties[0], id, person: one(WHO), date: L.addDays('2027-01-01', serial) })) /* mỗi dòng một ngày, vì một buổi chỉ một dòng */, () => put('duties', one(ids.duties), { person: one(WHO) }), () => drop('duties'),
    () => add('customers', client), () => put('customers', one(ids.customers), client('x').short ? { short: called() } : { name: called() }), () => drop('customers'),
    () => add('projects', id => project(id, { company: called(), helpers: some(), shared: !rnd(3) })),
    () => put('people', one(WHO), { short: `s${++serial}` }), () => put('groups', 'g', { name: `g${++serial}` }),
    async () => { const id = one(ids.projects); await pg.query('delete from public.assignments where project = $1', [id]); if (rnd(2)) await pg.query('delete from public.trips where project = $1', [id]); await pg.query('delete from public.projects where id = $1', [id]); for (const t of ['assignments', 'trips'] as const) { const left = new Set((await pg.query<{ id: string }>(`select id from public.${t}`)).rows.map(r => r.id)); ids[t] = ids[t].filter(i => left.has(i)); } ids.projects = ids.projects.filter(i => i !== id); },
    // Xoá dự án vẫn giữ chuyến, rồi Hoàn tác thì dự án trở lại.
    async () => { const { rows } = await pg.query<{ p: string }>("select project as p from public.trips where project <> '' and project not in (select id from public.projects) limit 1"); if (rows[0]) { await row('projects', project(rows[0].p, { shared: !rnd(2), viewers: some() })); ids.projects.push(rows[0].p); } },
    async () => { if (!rnd(3)) await pg.query("update public.settings set rules = jsonb_build_object('openDuties', $1::boolean) where true", [!rnd(2)]); },
    async () => { if (!rnd(4)) await pg.query('update public.accounts set person = $2 where id = $1', [uuid(one(STAFF)), rnd(3) ? one(WHO) : '']); },
  ];
  for (let i = 0; i < 8; i++) await ops[0]();
  const held = new Map<number, { seq: number; db: Db }>(), count = { part: 0, whole: 0 };
  for (const n of [1, ...STAFF]) { const r = await pull(n, null); held.set(n, { seq: r.seq, db: received(EMPTY, r) }); }
  let done = 0;
  for (let i = 0; i < 1500; i++) {
    // Danh sách trống hoặc thao tác trỏ tới mục không còn thì bỏ qua.
    await ops[rnd(ops.length)]().then(() => { done++; }, (e: { code?: string }) => { if (!['23503', '42601', '23502'].includes(e.code ?? '')) throw e; });
    if (rnd(3)) continue;
    const n = one([1, ...STAFF, ...STAFF]), was = held.get(n)!, r = await pull(n, was.seq), full = received(EMPTY, await pull(n, null)), db = received(was.db, r);
    assert.deepEqual(sorted(db), sorted(full), `bước ${i}, người ${n}, ${r.whole ? 'toàn bộ' : 'phần đổi'}`);
    if (!r.whole && n !== 1) {
      // Mã dòng nào được nhắc tới thì phải từng thuộc về người đó, hoặc thuộc dự án người đó xem được, ngay trong khoảng này.
      const me = (await pg.query<{ person: string }>('select person from public.accounts where id = $1', [uuid(n)])).rows[0].person;
      const mine = new Set([...was.db.projects, ...full.projects].map(p => p.id));
      for (const [t, id] of r.touched) {
        const { rows } = await pg.query<{ b: Item | null; a: Item | null }>('select before as b, after as a from private.log where seq > $1 and tbl = $2 and id = $3', [was.seq, t, id]);
        const seen = rows.flatMap(l => [l.b, l.a]).filter(v => !!v);
        if (t === 'projects') assert.isTrue(mine.has(id) || !seen.at(-1) || rows[0].b === null, `dự án ${id} không được xem`);
        if (t === 'customers') { // khách hàng của dự án người đó đang hoặc vừa xem được
          const { rows: old } = await pg.query<{ b: Item | null; a: Item | null }>("select before as b, after as a from private.log where seq > $1 and tbl = 'projects' and id = any ($2)", [was.seq, [...mine, ...r.touched.filter(x => x[0] === 'projects').map(x => x[1])]]);
          const names = new Set([...was.db.projects, ...full.projects, ...old.flatMap(l => [l.b, l.a]).filter(v => !!v)].map(p => p.company));
          const { rows: at } = await pg.query<{ r: Item }>('select to_jsonb(c) as r from public.customers c where id = $1', [id]);
          assert.isTrue([...seen, ...at.map(x => x.r)].some(v => names.has(v.name as string) || names.has(v.short as string)), `khách hàng ${id} không được xem`);
        }
        if (t === 'assignments' || (t === 'duties' && !full.settings[0].rules.openDuties)) assert.isTrue(seen.some(v => (me && v.person === me) || mine.has(v.project as string) || r.touched.some(x => x[0] === 'projects' && x[1] === v.project)), `${t} ${id} không được xem`);
      }
      assert.isFalse(r.touched.some(x => x[0] === 'groups'));
      for (const t of TABLES) for (const got of r.rows[t]) assert.deepInclude(full[t] as unknown as Item[], got);
    }
    count[r.whole ? 'whole' : 'part']++;
    held.set(n, { seq: r.seq, db });
  }
  assert.isAbove(done, 1200);
  assert.isAbove(count.part, 150, JSON.stringify(count));
  assert.isAbove(count.whole, 30, JSON.stringify(count));
}, 100_000);

test('xoá dự án mà còn chuyến, rồi thêm lại: máy nhân viên khớp với tải toàn bộ. Dự án không có chuyến thì không phải tải lại đủ', async () => {
  await row('projects', project('con'));
  await row('projects', project('trong'));
  await row('trips', trip('ở lại', { project: 'con' }));
  const step = async (job: () => Promise<unknown>) => {
    const at = await pull(2, null);
    await job();
    const part = await pull(2, at.seq), shown = (db: Db) => db.trips.some(x => x.id === 'ở lại');
    return [part.whole, shown(received(received(EMPTY, at), part)), shown(received(EMPTY, await pull(2, null)))];
  };
  assert.deepEqual(await step(() => pg.query("delete from public.projects where id = 'con'")), [true, false, false]);
  assert.deepEqual(await step(() => row('projects', project('con'))), [true, true, true]);
  assert.deepEqual(await step(() => pg.query("delete from public.projects where id = 'trong'")), [false, true, true]);
  assert.deepEqual(await step(() => row('projects', project('trong'))), [false, true, true]);
  // Xoá chuyến rồi xoá dự án, như cách làm thường ngày
  assert.deepEqual(await step(() => pg.exec("delete from public.trips where id = 'ở lại'; delete from public.projects where id = 'con'")), [false, false, false]);
});

test('quản lý bị hạ quyền rồi được trả lại: lần tải kế tiếp lấy đủ, sau đó lại chỉ tải phần đổi', async () => {
  const role = (r: string) => pg.query('update public.accounts set role = $2 where id = $1', [uuid(4), r]);
  await role('dieuphoi');
  await row('projects', project('q1'));
  const at = await pull(4, null);
  await role('nhanvien');
  await put('projects', 'q1', { note: 'sửa lúc đang bị hạ quyền' });
  await role('dieuphoi');
  const back = await pull(4, at.seq);
  assert.isTrue(back.whole);
  await put('projects', 'q1', { note: 'sửa sau đó' });
  const next = await pull(4, back.seq);
  await put('projects', 'q1', { note: 'sửa nữa' });
  assert.isFalse((await pull(4, next.seq)).whole);
  await role('nhanvien');
  await pg.query("delete from public.projects where id = 'q1'");
});

test('hết quyền xem thì mất ngay, thay đổi ở dự án không được xem không lộ ra', async () => {
  await pg.exec("delete from public.assignments; delete from public.trips; delete from public.duties; delete from public.projects");
  await pg.query('update public.accounts set person = $2 where id = $1', [uuid(2), WHO[0]]);
  await row('projects', project('mat', { note: 'BÍ MẬT', helpers: [WHO[0]] }));
  await row('projects', project('chung', { shared: true }));
  await row('assignments', job('l1', { project: 'mat' }));
  let at = await pull(2, null), db = received(EMPTY, at);
  const step = async (job: () => Promise<unknown>) => { await job(); const r = await pull(2, at.seq); db = received(db, r); at = r; return r; };
  const sees = () => [db.projects.map(p => p.id).sort().join(), db.assignments.map(a => a.id).join()];
  assert.deepEqual(sees(), ['chung,mat', 'l1']);
  assert.isFalse((await step(() => put('projects', 'chung', { note: 'x' }))).whole, 'sửa thường thì chỉ tải phần đổi');
  assert.deepEqual(at.touched, [['projects', 'chung']]);

  for (const [off, on] of [[{ helpers: [] }, { viewers: [WHO[0]] }], [{ viewers: [] }, { shared: true }], [{ shared: false }, { tech: WHO[0] }], [{ tech: '' }, { sales: WHO[0] }], [{ sales: '' }, {}]] as [object, object][]) {
    const r = await step(() => put('projects', 'mat', off));
    assert.deepEqual(sees(), ['chung', ''], JSON.stringify(off));
    assert.notInclude(JSON.stringify(r), 'BÍ MẬT');
    if (Object.keys(on).length) { await step(() => put('projects', 'mat', on)); assert.deepEqual(sees(), ['chung,mat', 'l1'], JSON.stringify(on)); }
  }
  // Không còn được xem: sửa, thêm lịch, xoá đều không để lại dấu vết nào.
  for (const act of [() => put('projects', 'mat', { note: 'BÍ MẬT 2' }), () => row('assignments', job('l2', { project: 'mat' })), () => put('assignments', 'l2', { date: '2027-02-02' }), () => pg.query("delete from public.assignments where project = 'mat'")]) {
    const r = await step(act);
    assert.deepEqual([r.whole, r.touched, Object.values(r.rows).flat()], [false, [], []]);
  }
  // Chuyến đi của dự án không được xem chỉ hiện tên dự án, đổi tên thì phải đổi theo.
  await step(() => row('trips', trip('c1', { project: 'mat', title: 'BÍ MẬT', place: 'BÍ MẬT', people: [{ person: WHO[3], role: 'BÍ MẬT' }] })));
  assert.notInclude(JSON.stringify(at), 'BÍ MẬT');
  assert.equal(db.trips[0].title, 'Công ty mat');
  await step(() => put('projects', 'mat', { company: 'Tên mới' }));
  assert.equal(db.trips[0].title, 'Tên mới');
  await step(() => pg.query("delete from public.trips where id = 'c1'"));
  assert.isEmpty(db.trips);
  // Được xếp lịch thì thấy, bỏ lịch thì mất.
  await step(() => row('assignments', job('l3', { project: 'mat', person: WHO[0] })));
  assert.deepEqual(sees(), ['chung,mat', 'l3']);
  await step(() => pg.query("delete from public.assignments where id = 'l3'"));
  assert.deepEqual(sees(), ['chung', '']);
  // Xoá dự án đang xem; đổi người gắn với tài khoản dù chưa có thay đổi nào khác.
  assert.isFalse((await step(() => pg.query("delete from public.projects where id = 'chung'"))).whole);
  assert.deepEqual(sees(), ['', '']);
  await step(() => put('projects', 'mat', { helpers: [WHO[1]] }));
  await step(() => pg.query('update public.accounts set person = $2 where id = $1', [uuid(2), WHO[1]]));
  assert.deepEqual(sees(), ['mat', '']);
  await step(() => pg.query('update public.accounts set person = $2 where id = $1', [uuid(2), WHO[2]]));
  assert.deepEqual(sees(), ['', '']);
  const { rows } = await pg.query<{ f: string }>("select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'execute') and p.proname in ('view_moved', 'changed_for_me', 'shows', 'on_trip', 'viewer_changed')");
  assert.isEmpty(rows);
});
