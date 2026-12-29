// Kết nối Claude: chạy công cụ qua đúng đường Claude gọi (hàm mcp), còn database là file SQL thật trên PGlite.
// Mỗi vai dùng token của chính mình, nên thấy và sửa được gì là do RLS quyết định, không phải do hàm mcp.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, assert, beforeAll, beforeEach, describe, test } from 'vitest';
import { diff, type Change } from '../src/changes';
import { ApiError, type Api } from '../src/mcp/api';
import { b64url, keyFrom, seal } from '../src/mcp/seal';
import { handler } from '../src/mcp/server';
import { makeSeed } from '../src/seed';
import type { Db } from '../src/types';
import { STUBS } from './stubs';

const NOW = '2026-12-24';
const EMPTY: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };
const seed = makeSeed(NOW);
const ids = { admin: 1, dieuphoi: 2, nhanvien: 3, khoa: 4, nhanvien2: 5 } as const;
type Who = keyof typeof ids;
const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
/** Mỗi người một phiên đăng nhập, như khi kết nối Claude. */
const session = (who: Who) => `00000000-0000-4000-9000-00000000000${ids[who]}`;
const me = seed.projects.find(p => p.tech)!.tech; // nhân viên phụ trách vài dự án
const other = seed.people.find(p => p.dept === 'KT' && p.id !== me && seed.projects.some(x => x.tech === p.id))!.id;

let pg: PGlite;
async function as<T = any>(who: Who, sql: string, args: unknown[] = []): Promise<T[]> {
  return pg.transaction(async tx => {
    await tx.query("select set_config('test.uid', $1, true), set_config('test.topic', 'qlda', true), set_config('test.jwt', $2, true)",
      [uuid(ids[who]), JSON.stringify({ session_id: session(who), amr: [{ method: 'password' }] })]); // phiên mở bằng mật khẩu, như đăng nhập ở trang kết nối
    await tx.exec('set local role authenticated');
    return (await tx.query<T>(sql, args)).rows;
  });
}
/** Giống rest() trong src/mcp/api.ts nhưng gọi thẳng SQL. */
const sqlApi = (who: Who): Api => ({
  me: async () => (await as(who, 'select public.claude_me() as r'))[0].r,
  async begin() { await as(who, 'select public.claude_begin()'); },
  pull: async () => (await as(who, 'select public.claude_pull() as r'))[0].r,
  company: async () => (await as(who, 'select public.claude_company() as r'))[0].r,
  async saveCompany(before, after, types) {
    try { await as(who, 'select public.claude_settings($1::jsonb, $2::jsonb, $3::jsonb)', [JSON.stringify(before), JSON.stringify(after), JSON.stringify(types)]); } catch (e) { throw new ApiError((e as Error).message, (e as { code?: string }).code); }
  },
  async save(changes: Change[]) {
    try { return (await as(who, 'select public.save($1::jsonb) as r', [JSON.stringify(changes)]))[0].r; } catch (e) { throw new ApiError((e as Error).message, (e as { code?: string }).code); }
  },
});

const SECRET = 'khoa-bi-mat-de-thu';
const fakeJwt = (who: Who) => `x.${b64url(new TextEncoder().encode(JSON.stringify({ sub: uuid(ids[who]), exp: Math.floor(Date.now() / 1000) + 3600, who })))}.y`;
const serve = handler({
  url: 'https://thu.supabase.co', key: 'sb_publishable_thu', secret: SECRET, web: 'https://gantto.thu.workers.dev/', version: 'thu', today: () => NOW,
  api: jwt => sqlApi(JSON.parse(atob(jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).who),
});
let n = 0;
/** Gọi một công cụ như Claude gọi. Trả về kết quả và có lỗi hay không. */
async function tool(who: Who, name: string, args: object = {}): Promise<{ error: boolean; text: string; data: any }> {
  const token = await seal(await keyFrom(SECRET), 'vao', { a: fakeJwt(who) }, 3600);
  const r = await serve(new Request('https://thu.supabase.co/functions/v1/mcp', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }),
  }));
  assert.equal(r.status, 200);
  const { result } = await r.json();
  return { error: !!result.isError, text: result.content[0].text, data: result.structuredContent };
}
const projects = async (who: Who) => ((await as(who, 'select public.pull() as r'))[0].r.rows.projects as Db['projects']);
const row = async (id: string) => (await pg.query<Db['projects'][number]>('select * from public.projects where id = $1', [id])).rows[0];

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(STUBS);
  const dir = new URL('./migrations/', import.meta.url);
  const files = fs.readdirSync(dir).sort().map(f => fs.readFileSync(new URL(f, dir), 'utf8'));
  for (const f of files.slice(0, 2)) await pg.exec(f);
  for (const [k, i] of Object.entries(ids)) await pg.query('insert into auth.users values ($1, $2)', [uuid(i), `${k}@vi-du.test`]);
  await pg.query("select private.make_admin('admin@vi-du.test')");
  for (const [k, role, person, active] of [['dieuphoi', 'dieuphoi', '', true], ['nhanvien', 'nhanvien', me, true], ['khoa', 'nhanvien', other, false], ['nhanvien2', 'nhanvien', other, true]] as const) {
    await pg.query('insert into public.accounts (id, username, name, role, person, active) values ($1, $2, $2, $3, $4, $5)', [uuid(ids[k]), k, role, person, active]);
  }
  for (const f of files.slice(2)) await pg.exec(f);
  await pg.exec('update public.accounts set must_change = false, temp_until = null; delete from private.temporary');
}, 60_000);
afterAll(() => pg.close());
beforeEach(async () => {
  for (const who of Object.keys(ids) as Who[]) {
    await pg.query('insert into auth.sessions values ($1, $2) on conflict do nothing', [session(who), uuid(ids[who])]);
    await sqlApi(who).begin().catch(() => {}); // tài khoản bị khoá thì không ghi được, đúng như khi kết nối
  }
  await pg.exec('truncate public.people, public.projects, public.assignments, public.duties, public.trips, public.groups, public.settings, public.customers, private.log restart identity cascade');
  // Như dự án thật: chia sẻ có chọn lọc, để nhân viên không thấy hết.
  const data = { ...seed, projects: seed.projects.map((p, i) => ({ ...p, shared: i % 2 === 0 })) };
  await as('admin', 'select public.save($1::jsonb)', [JSON.stringify(diff(EMPTY, data))]);
});

describe('Quản lý dự án', () => {
  test('xem được mọi dự án', async () => {
    const all = await projects('dieuphoi'), r = await tool('dieuphoi', 'danh_sach_du_an', { ca_da_xong: true, gioi_han: 200 });
    assert.isFalse(r.error, r.text);
    assert.equal(r.data.tong, all.length);
    assert.equal(all.length, seed.projects.length);
  });
  test('tạo dự án theo mẫu mốc của công ty', async () => {
    const r = await tool('dieuphoi', 'tao_du_an', { khach_hang: 'Nhà máy Thử Nghiệm', loai_hinh: ['Tư vấn'], phu_trach: seed.people.find(p => p.id === me)!.name, han: '2027-03-01' });
    assert.isFalse(r.error, r.text);
    const saved = await row(r.data.id);
    assert.equal(saved.company, 'Nhà máy Thử Nghiệm');
    assert.equal(saved.tech, me);
    assert.equal(saved.signed, NOW);
    assert.deepEqual(saved.milestones.map(m => m.key), seed.settings[0].steps.map(s => s.key));
    const [log] = (await pg.query<{ who: string }>("select who from private.log where tbl = 'projects' and id = $1", [r.data.id])).rows;
    assert.equal(log.who, uuid(ids.dieuphoi), 'lịch sử ghi đúng người');
  });
  test('đánh dấu xong một mốc và xếp chuyến công tác', async () => {
    const p = seed.projects.find(x => x.milestones.some(m => m.key === 'mem' && !m.done))!;
    let r = await tool('dieuphoi', 'cap_nhat_moc', { du_an: p.id, moc: 'mem', da_xong: true, ngay_xong: NOW });
    assert.isFalse(r.error, r.text);
    assert.equal((await row(p.id)).milestones.find(m => m.key === 'mem')!.done, NOW);
    r = await tool('dieuphoi', 'luu_chuyen_cong_tac', { du_an: p.id, tu: '2027-01-05', den: '2027-01-06', chinh_thuc: true, nguoi: [{ nguoi: me, vai_tro: 'Trưởng đoàn' }], viec: ['Hiện trường'] });
    assert.isFalse(r.error, r.text);
    const trip = (await pg.query<any>('select * from public.trips where project = $1 and "from" = $2', [p.id, '2027-01-05'])).rows[0];
    assert.deepEqual(trip.people, [{ person: me, role: 'Trưởng đoàn' }]);
    assert.deepEqual(trip.works, ['hientruong']);
    r = await tool('dieuphoi', 'luu_chuyen_cong_tac', { chuyen: trip.id, den: '2027-01-08' });
    assert.isFalse(r.error, r.text);
    assert.equal((await pg.query<any>('select "to" from public.trips where id = $1', [trip.id])).rows[0].to, '2027-01-08');
  });
  test('bỏ ngày của mốc: chuyến gắn với mốc giữ ngày đang hiện', async () => {
    const p = seed.projects.find(x => !x.products.length && x.status !== 'tamdung' && x.milestones.some(m => m.key === 'khaosat' && !m.done))!;
    const days = async (id: string) => { const [t] = (await pg.query<any>('select "from", "to" from public.trips where id = $1', [id])).rows; return [t.from, t.to]; };
    const survey = async (args: object) => { const r = await tool('dieuphoi', 'cap_nhat_moc', { du_an: p.id, moc: 'khaosat', ...args }); assert.isFalse(r.error, r.text); };
    const r = await tool('dieuphoi', 'luu_chuyen_cong_tac', { du_an: p.id, tu: '2027-01-05', den: '2027-01-06', nguoi: [{ nguoi: me }], moc: 'khaosat' });
    assert.isFalse(r.error, r.text);
    const [{ id }] = (await pg.query<any>(`select id from public.trips where project = $1 and "from" = '2027-01-05'`, [p.id])).rows;
    await survey({ bat_dau: '2027-02-01', ngay_du_kien: '2027-02-02' });
    await survey({ bat_dau: '', ngay_du_kien: '' });
    assert.deepEqual(await days(id), ['2027-02-01', '2027-02-02']);
  });
  test('tháng dự kiến phải có thật', async () => {
    const r = await tool('dieuphoi', 'luu_chuyen_cong_tac', { tieu_de: 'Hội thảo', thang: '2026-13', nguoi: [{ nguoi: me }] });
    assert.isTrue(r.error, r.text);
    assert.match(r.text, /thang/);
  });
  test('đổi hạn và ghi chú', async () => {
    const p = seed.projects[1];
    const r = await tool('dieuphoi', 'cap_nhat_du_an', { du_an: p.id, han: '2027-02-28', them_ghi_chu: 'Khách xin lùi hạn.', dang_cho: 'khach' });
    assert.isFalse(r.error, r.text);
    const saved = await row(p.id);
    assert.equal(saved.deadline, '2027-02-28');
    assert.isTrue(saved.note.endsWith('Khách xin lùi hạn.'));
    assert.equal(saved.waiting, 'khach');
    assert.equal(saved.waitingSince, NOW);
  });
  test('đổi loại hình không động tới các mốc đang có', async () => {
    const p = seed.projects[2], s = seed.settings[0];
    const steps = [...s.steps, { key: 'rieng', name: 'Mốc riêng', range: false, types: ['a'] }], types = [{ key: 'a', name: 'Loại A' }, { key: 'b', name: 'Loại B' }];
    await pg.query('update public.settings set steps = $1, types = $2 where true', [JSON.stringify(steps), JSON.stringify(types)]);
    const milestones = [...(await row(p.id)).milestones, { key: 'rieng', name: 'Mốc riêng', plan: '', done: '' }];
    await pg.query('update public.projects set milestones = $2 where id = $1', [p.id, JSON.stringify(milestones)]);
    const r = await tool('dieuphoi', 'cap_nhat_du_an', { du_an: p.id, loai_hinh: ['Loại B'] });
    assert.isFalse(r.error, r.text);
    const saved = await row(p.id);
    assert.equal(saved.type, 'Loại B');
    assert.deepEqual(saved.milestones, milestones);
  });
  test('dự án nhiều sản phẩm thì không đặt hạn chung, một người không giữ hai vai trò', async () => {
    const p = seed.projects.find(x => x.products.length)!;
    const due = await tool('dieuphoi', 'cap_nhat_du_an', { du_an: p.id, han: '2027-02-28' });
    assert.isTrue(due.error);
    assert.match(due.text, /sản phẩm/);
    assert.equal((await row(p.id)).deadline, p.deadline);
    assert.isTrue((await tool('dieuphoi', 'tao_du_an', { khach_hang: 'Hai vai', phu_trach: me, ban_hang: me })).error);
  });
});

describe('Nhân viên', () => {
  test('chỉ thấy dự án được chia sẻ hoặc của mình, giống trong Gantto', async () => {
    const mine = await projects('nhanvien'), r = await tool('nhanvien', 'danh_sach_du_an', { ca_da_xong: true, gioi_han: 200 });
    assert.isFalse(r.error, r.text);
    assert.isBelow(mine.length, seed.projects.length);
    assert.sameMembers(r.data.du_an.map((x: { id: string }) => x.id), mine.map(p => p.id));
    const hidden = seed.projects.find(p => !mine.some(x => x.id === p.id))!;
    const d = await tool('nhanvien', 'chi_tiet_du_an', { du_an: hidden.id });
    assert.isTrue(d.error);
    assert.match(d.text, /Không thấy dự án/);
  });
  test('cập nhật mốc của dự án mình phụ trách', async () => {
    const p = (await projects('nhanvien')).find(x => x.tech === me && x.milestones.some(m => m.key === 'cung'))!;
    const r = await tool('nhanvien', 'cap_nhat_moc', { du_an: p.id, moc: 'In BC', ngay_du_kien: '2027-01-20' });
    assert.isFalse(r.error, r.text);
    assert.equal((await row(p.id)).milestones.find(m => m.key === 'cung')!.plan, '2027-01-20');
  });
  test('không đổi được hạn, người phụ trách, không tạo dự án, không xếp chuyến', async () => {
    const p = (await projects('nhanvien')).find(x => x.tech === me && x.deadline)!;
    for (const [name, args] of [
      ['cap_nhat_du_an', { du_an: p.id, han: '2030-01-01' }],
      ['cap_nhat_du_an', { du_an: p.id, phu_trach: other }],
      ['tao_du_an', { khach_hang: 'Dự án lén' }],
      ['luu_chuyen_cong_tac', { du_an: p.id, tu: '2027-01-05', nguoi: [{ nguoi: me }] }],
    ] as const) {
      const r = await tool('nhanvien', name, args);
      assert.isTrue(r.error, `${name} ${JSON.stringify(args)}`);
    }
    const saved = await row(p.id);
    assert.equal(saved.deadline, p.deadline);
    assert.equal(saved.tech, me);
    assert.isEmpty((await pg.query('select from public.trips where "from" = $1', ['2027-01-05'])).rows);
    assert.isEmpty((await pg.query("select from public.projects where company = 'Dự án lén'")).rows);
  });
  test('không sửa được dự án được xem nhưng không phụ trách', async () => {
    const p = (await projects('nhanvien')).find(x => x.tech !== me && x.sales !== me && x.milestones.length)!;
    const r = await tool('nhanvien', 'cap_nhat_moc', { du_an: p.id, moc: p.milestones[0].key, ngay_du_kien: '2027-01-20' });
    assert.isTrue(r.error);
    assert.deepEqual((await row(p.id)).milestones, p.milestones);
  });
  test('database vẫn chặn khi bỏ qua bước kiểm của hàm mcp', async () => {
    const p = (await projects('nhanvien')).find(x => x.tech !== me && x.sales !== me)!;
    const change = diff({ ...EMPTY, projects: [p] }, { ...EMPTY, projects: [{ ...p, note: 'sửa lén' }] });
    let error = '';
    try { await sqlApi('nhanvien').save(change); } catch (e) { error = (e as ApiError).code; }
    assert.equal(error, '42501');
    assert.notEqual((await row(p.id)).note, 'sửa lén');
  });
  test('việc của tôi chỉ có việc của chính người đó', async () => {
    const r = await tool('nhanvien', 'viec_cua_toi', { so_ngay: 30 });
    assert.isFalse(r.error, r.text);
    assert.isNotEmpty(r.data.du_an);
    const all = await projects('nhanvien');
    for (const x of r.data.du_an) { const p = all.find(y => y.id === x.id)!; assert.isTrue(p.tech === me || p.sales === me || p.helpers.includes(me)); }
  });
});

describe('Tài khoản không dùng được', () => {
  test('tài khoản bị khoá bị từ chối, không đọc được gì', async () => {
    const r = await tool('khoa', 'tong_quan');
    assert.isTrue(r.error);
    assert.match(r.text, /không còn dùng được/);
  });
});

describe('Quản trị sửa cài đặt', () => {
  const code = (p: Promise<unknown>) => p.then(() => '', (e: { code?: string }) => e.code ?? '');
  const company = async () => (await pg.query<{ s: Db['settings'][number] }>('select to_jsonb(x) as s from public.settings x')).rows[0].s;
  /** Một máy khác đang giữ tài khoản quản trị, như khi Gantto Admin đang mở. */
  const heldElsewhere = async () => {
    await pg.query('insert into auth.sessions values ($1, $2) on conflict do nothing', ['00000000-0000-4000-9000-0000000000aa', uuid(ids.admin)]);
    await pg.exec("insert into private.admin_machine (session, device, name) values ('00000000-0000-4000-9000-0000000000aa', 'ma-rieng-cua-may-van-phong', 'VAN-PHONG')");
  };
  afterEach(async () => { await pg.exec("delete from private.admin_machine; delete from auth.sessions where id = '00000000-0000-4000-9000-0000000000aa'"); });

  test('sửa được khi Gantto Admin đang mở ở máy khác, lịch sử ghi đúng người, dự án đổi tên loại hình theo', async () => {
    await heldElsewhere();
    const typed = seed.projects.filter(p => p.type.includes('Tư vấn')).length;
    const r = await tool('admin', 'sua_cai_dat', { bao_sap_den_han_truoc_ngay: 5, loai_hinh: [{ khoa: 'tuvan', ten: 'Tư vấn mới' }], loai_moc: [{ ten: 'Đào tạo', keo_dai: true }] });
    assert.isFalse(r.error, r.text);
    const s = await company();
    assert.equal(s.rules.near, 5);
    assert.equal(s.steps.at(-1)!.name, 'Đào tạo');
    assert.lengthOf((await pg.query("select from public.projects where type like '%Tư vấn mới%'")).rows, typed);
    const [log] = (await pg.query<{ who: string }>("select who from private.log where tbl = 'settings' order by seq desc limit 1")).rows;
    assert.equal(log.who, uuid(ids.admin));
    assert.equal((await tool('dieuphoi', 'cai_dat', { phan: 'du_an' })).data.du_an.bao_sap_den_han_truoc_ngay, 5);
  });
  test('phiên MCP của quản trị không vượt được quy tắc một máy: ngoài cài đặt thì không đọc, không ghi được gì', async () => {
    await heldElsewhere();
    for (const f of ['pull', 'claude_pull']) assert.equal(await code(as('admin', `select public.${f}()`)), '42501', f);
    assert.equal(await code(as('admin', "select public.save('[]'::jsonb)")), '42501');
    assert.isEmpty(await as('admin', 'select id from public.projects'));
    assert.isEmpty(await as('admin', 'select id from public.settings'));
    const p = seed.projects[0];
    await pg.query("update public.projects set contact = 'Chị Liên Hệ', phone = '0900000001', address = 'Số 1 Đường Thử', note = 'Ghi chú riêng' where id = $1", [p.id]);
    const text = JSON.stringify(await sqlApi('admin').company());
    assert.include(text, p.id);
    for (const secret of [p.company, 'Chị Liên Hệ', '0900000001', 'Số 1 Đường Thử', 'Ghi chú riêng', seed.people[0].name]) assert.notInclude(text, secret);
  });
  test('người khác, và phiên quản trị không phải phiên MCP, không gọi thẳng được', async () => {
    const s = await company();
    for (const who of ['dieuphoi', 'nhanvien', 'khoa'] as const) {
      assert.equal(await code(as(who, 'select public.claude_company()')), '42501', who);
      assert.equal(await code(sqlApi(who).saveCompany(s, { ...s, max: 9 }, [])), '42501', who);
      assert.isTrue((await tool(who, 'sua_cai_dat', { so_du_an_toi_da_moi_nguoi: 9 })).error, who);
    }
    await pg.exec('delete from private.claude_sessions');
    assert.equal(await code(as('admin', 'select public.claude_company()')), '42501');
    assert.equal((await company()).max, s.max);
  });
  test('ai vừa sửa thì báo trùng, không ghi đè; dữ liệu sai thì database không nhận', async () => {
    const s = await company();
    assert.equal(await code(sqlApi('admin').saveCompany({ ...s, max: 99 }, { ...s, max: 9 }, [])), 'PT409');
    assert.equal(await code(sqlApi('admin').saveCompany(s, { ...s, max: 9 }, [{ id: seed.projects[0].id, before: 'không đúng', after: 'X' }])), 'PT409');
    assert.equal(await code(sqlApi('admin').saveCompany(s, { ...s, max: 5000 }, [])), '23514');
    assert.equal(await code(sqlApi('admin').saveCompany(s, { ...s, id: 'khac' }, [])), '22023');
    assert.deepEqual(await company(), s, 'hỏng thì cả lượt bị huỷ');
  });
  test('công ty chưa lưu cài đặt lần nào', async () => {
    await pg.exec('delete from public.settings where true');
    const r = await tool('admin', 'sua_cai_dat', { bao_sap_den_han_truoc_ngay: 7 });
    assert.isFalse(r.error, r.text);
    assert.equal((await company()).rules.near, 7);
  });
  test('ngắt kết nối, mất quyền quản trị hoặc phải đổi mật khẩu thì mất quyền ngay', async () => {
    await pg.exec("alter table public.accounts disable trigger user; update public.accounts set must_change = true where role = 'admin'");
    try { assert.isTrue((await tool('admin', 'cai_dat')).error); } finally { await pg.exec("update public.accounts set must_change = false where role = 'admin'; alter table public.accounts enable trigger user"); }
    assert.isFalse((await tool('admin', 'cai_dat')).error);
    await as('admin', 'select public.drop_claude()');
    assert.match((await tool('admin', 'cai_dat')).text, /không còn dùng được/);
  });
});

test('chỉ hàm mcp (khoá bí mật) đọc được địa chỉ bản web qua claude_web', async () => {
  await pg.exec("insert into private.site (url) values ('https://gantto.thu.workers.dev/') on conflict (one) do update set url = excluded.url");
  let code = '';
  try { await as('dieuphoi', 'select public.claude_web()'); } catch (e) { code = (e as { code?: string }).code ?? ''; }
  assert.equal(code, '42501');
  const r = await pg.transaction(async tx => { await tx.exec('set local role service_role'); return (await tx.query<{ url: string }>('select public.claude_web() as url')).rows; });
  assert.deepEqual(r, [{ url: 'https://gantto.thu.workers.dev/' }]);
});

describe('Ngắt kết nối Claude', () => {
  test('ngắt trong Gantto thì phiên của Claude đóng ngay, phiên khác không sao', async () => {
    assert.isFalse((await tool('nhanvien', 'tong_quan')).error);
    assert.deepEqual(await as('nhanvien', 'select public.my_claude() as n'), [{ n: 1 }]);
    await as('nhanvien', 'select public.drop_claude()');
    assert.isEmpty((await pg.query('select from auth.sessions where id = $1', [session('nhanvien')])).rows, 'phiên đăng nhập bị xoá');
    const r = await tool('nhanvien', 'tong_quan');
    assert.isTrue(r.error);
    assert.match(r.text, /không còn dùng được/);
    assert.equal(await as('nhanvien', 'select public.pull()').then(() => '', (e: { code?: string }) => e.code ?? ''), '42501', 'token cũ của Claude hết quyền ngay');
    await pg.query('insert into auth.sessions values ($1, $2)', [session('nhanvien'), uuid(ids.nhanvien)]); // đăng nhập lại trên máy tính
    assert.deepEqual(await as('nhanvien', 'select public.my_claude() as n'), [{ n: 0 }], 'phiên đã ngắt không được ghi lại');
    assert.isEmpty((await pg.query('select from private.claude_sessions where session = $1', [session('nhanvien')])).rows);
    assert.isFalse((await tool('dieuphoi', 'tong_quan')).error, 'người khác vẫn dùng được');
  });
  test('kết nối từ bản trước, chưa được ghi phiên, tự được ghi ở lần gọi đầu', async () => {
    await pg.query('delete from private.claude_sessions where session = $1', [session('dieuphoi')]);
    assert.deepEqual(await as('dieuphoi', 'select public.my_claude() as n'), [{ n: 0 }]);
    assert.isFalse((await tool('dieuphoi', 'tong_quan')).error);
    assert.deepEqual(await as('dieuphoi', 'select public.my_claude() as n'), [{ n: 1 }], 'Gantto thấy và ngắt được kết nối này');
  });
  test('phiên của điện thoại không ghi được là của Claude', async () => {
    const phone = await pg.transaction(async tx => {
      await tx.query("select set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [uuid(ids.dieuphoi), JSON.stringify({ session_id: session('dieuphoi'), amr: [{ method: 'otp' }] })]);
      await tx.exec('set local role authenticated');
      await tx.query('select public.claude_begin()');
    }).then(() => '', (e: { code?: string }) => e.code ?? '');
    assert.equal(phone, '42501');
  });
});

test('claude_pull thấy đúng những gì pull thấy, chỉ thiếu chấm công', async () => {
  for (const who of ['dieuphoi', 'nhanvien', 'nhanvien2'] as const) {
    const full = (await as(who, 'select public.pull() as r'))[0].r, light = (await as(who, 'select public.claude_pull() as r'))[0].r;
    assert.isAbove(full.rows.projects.length, 0, who);
    assert.deepEqual(light, { ...full, rows: { ...full.rows, duties: [] } }, who);
  }
  const code = (who: Who, f: string) => as(who, `select public.${f}()`).then(() => '', (e: { code?: string }) => e.code);
  assert.equal(await code('khoa', 'claude_pull'), '42501');
  assert.equal(await code('admin', 'claude_pull'), await code('admin', 'pull'));
});
