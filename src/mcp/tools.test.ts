// Công cụ sửa dữ liệu: chỉ đổi đúng những gì được gửi.
import { assert, test } from 'vitest';
import type { Change } from '../changes';
import { makeSeed } from '../seed';
import { DEFAULTS } from '../settings';
import type { Project, Settings } from '../types';
import type { Api } from './api';
import { callTool, load, TOOLS } from './tools';

const seed = makeSeed('2026-12-24');
/** Chạy một công cụ dưới quyền người quản lý dự án, trả về những thay đổi đã gửi lên database. */
async function run(name: string, args: Record<string, unknown>, projects = seed.projects, people = seed.people) {
  const sent: Change[] = [];
  const api: Api = {
    me: async () => null, begin: async () => {}, save: async c => { sent.push(...c); return {}; },
    pull: async () => ({ seq: 1, whole: true, touched: [], rows: { ...seed, projects, people } }), company: async () => { throw new Error('không được gọi'); }, saveCompany: async () => { throw new Error('không được gọi'); },
  };
  await callTool({ api, me: { name: 'Lan', person: '', role: 'dieuphoi' }, now: '2026-12-24', db: () => load(api) }, name, args);
  return sent;
}
/** Trả lời của công cụ cai_dat với cài đặt này. */
async function company(s: Settings | null, args: object = {}): Promise<any> {
  const api: Api = {
    me: async () => null, begin: async () => {}, save: async () => { throw new Error('không được ghi'); },
    pull: async () => ({ seq: 1, whole: true, touched: [], rows: { ...seed, settings: s ? [s] : [] } }), company: async () => { throw new Error('không được gọi'); }, saveCompany: async () => { throw new Error('không được gọi'); },
  };
  return callTool({ api, me: { name: 'Lan', person: '', role: 'nhanvien' }, now: '2026-12-24', db: () => load(api) }, 'cai_dat', { ...args });
}
const fails = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);
const base = seed.projects.find(p => !p.products.length)!;
const one: Project = { ...base, signed: '2026-10-01', deadline: '2027-03-01', note: '', milestones: [{ key: 'khaosat', name: 'Khảo sát', plan: '2027-01-10', done: '' }] };

test('mục gửi null là không đổi, chuỗi rỗng mới là xoá', async () => {
  const after = async (args: object) => (await run('cap_nhat_du_an', { du_an: one.id, ...args }, [one]))[0].after as unknown as Project;
  const kept = await after({ ghi_chu: 'Mới', han: null, ngay_ky: null });
  assert.deepEqual([kept.note, kept.deadline, kept.signed], ['Mới', '2027-03-01', '2026-10-01']);
  assert.equal((await after({ han: '' })).deadline, '');
  const step = (await run('cap_nhat_moc', { du_an: one.id, moc: 'khaosat', da_xong: true, ngay_xong: '2026-12-20', ngay_du_kien: null }, [one])).find(c => c.table === 'projects')!.after as unknown as Project;
  assert.deepInclude(step.milestones[0], { plan: '2027-01-10', done: '2026-12-20' });
  assert.match(await fails(run('cap_nhat_du_an', { du_an: one.id, han: 20270301 }, [one])), /YYYY-MM-DD/);
});

test('hai người cùng họ tên: chọn người đang làm, còn hai người đang làm thì hỏi lại chứ không tự chọn', async () => {
  const twin = (id: string, active: boolean, short = 'Nam') => ({ ...seed.people[0], id, name: 'Nguyễn Văn Nam', short, active });
  const lead = async (people: typeof seed.people, phu_trach = 'nguyễn văn  nam') => (await run('cap_nhat_du_an', { du_an: one.id, phu_trach }, [one], [...people, ...seed.people]))[0].after as unknown as Project;
  assert.equal((await lead([twin('cu', false), twin('moi', true)])).tech, 'moi', 'người trùng tên đã nghỉ việc');
  assert.equal((await lead([twin('cu', false)])).tech, 'cu', 'chỉ có một người thì vẫn tìm được');
  const both = [twin('n1', true), twin('n2', true, 'Nguyễn Văn Nam')];
  assert.match(await fails(lead(both)), /trùng nhiều người: .*\(n1\).*\(n2\)/);
  assert.equal((await lead(both, 'n2')).tech, 'n2', 'chọn bằng mã');
  // Người đi công tác và người hỗ trợ cũng tìm theo cách này.
  assert.match(await fails(run('luu_chuyen_cong_tac', { du_an: one.id, tu: '2026-12-28', nguoi: [{ nguoi: 'Nguyễn Văn Nam' }] }, [one], [...both, ...seed.people])), /trùng nhiều người/);
  assert.match(await fails(run('cap_nhat_du_an', { du_an: one.id, nguoi_ho_tro: ['Nguyễn Văn Nam'] }, [one], [...both, ...seed.people])), /trùng nhiều người/);
});

test('ngày ký không được sau thời hạn của sản phẩm, như biểu mẫu dự án', async () => {
  const many: Project = { ...one, deadline: '', products: [{ id: 'sp1', name: 'Báo cáo', deadline: '2027-02-01', copies: 0 }] };
  assert.match(await fails(run('cap_nhat_du_an', { du_an: one.id, ngay_ky: '2027-02-02' }, [many])), /thời hạn của sản phẩm/);
  assert.lengthOf(await run('cap_nhat_du_an', { du_an: one.id, ngay_ky: '2027-01-02' }, [many]), 1);
});

test('cài đặt: công ty chưa đặt gì thì trả về mặc định đang áp dụng', async () => {
  const r = await company(null);
  assert.deepEqual(Object.keys(r), ['chung', 'du_an', 'moc', 'lich', 'cham_cong']);
  assert.deepEqual(r.chung.ngay_lam_viec, ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6']);
  assert.deepInclude(r.chung.ngay_le.find((h: { ten: string }) => h.ten === 'Quốc khánh'), { tu: '2026-09-02', lap_lai: 'hằng năm' });
  assert.deepInclude(r.du_an, { bao_sap_den_han_truoc_ngay: 14, so_du_an_toi_da_moi_nguoi: 'không giới hạn', du_an_moi_ai_xem_duoc: 'mọi nhân viên' });
  assert.deepInclude(r.cham_cong, { khoa_cong: 'không khoá', tu_cham: 'không tự chấm', nhan_vien_tu_cham: true, nhan_vien_xem_cong_cua_nhau: false });
  assert.deepInclude(r.moc.loai_moc[0], { khoa: 'khaosat', keo_dai: true, cham_cong: 'Công tác' });
});

test('cài đặt: theo đúng những gì công ty đã đổi, lấy được từng phần', async () => {
  const s: Settings = {
    ...DEFAULTS, max: 6, types: [{ key: 't', name: 'Tư vấn', off: true }],
    fields: [{ key: 'f', name: 'Nguồn', kind: 'chu', options: ['Cũ', 'Mới'] }],
    rules: { week: [0, 6, 1], holidays: [], closed: true, near: 5, openDuties: true, deny: ['cong'], hide: ['cho'], tabsOff: ['ho-so'], stages: { viet: { name: 'Soạn thảo' }, duyet: { off: true } },
      lock: { by: 'thang', n: 5 }, auto: { from: '2026-12-01', plan: { thuong: 'VP', di: '*' } } },
  };
  const r = await company(s);
  assert.deepEqual(r.chung.ngay_lam_viec, ['Thứ 2', 'Thứ 7', 'Chủ nhật']);
  assert.notProperty(r.chung, 'ngay_le');
  assert.deepEqual(r.chung.the_dang_dung, { 'Chấm công': true, 'Hồ sơ': false });
  assert.deepInclude(r.du_an, { du_an_moi_ai_xem_duoc: 'chỉ người liên quan', bao_sap_den_han_truoc_ngay: 5, so_du_an_toi_da_moi_nguoi: 6, loai_hinh: [{ khoa: 't', ten: 'Tư vấn', ngung_dung: true }] });
  assert.isFalse(r.du_an.bieu_mau['Đang chờ']);
  assert.deepEqual(r.du_an.thong_tin_them, [{ khoa: 'f', ten: 'Nguồn', kieu: 'Danh sách chọn', lua_chon: ['Cũ', 'Mới'] }]);
  assert.deepEqual(r.moc.giai_doan.filter((x: { khoa: string }) => ['viet', 'duyet'].includes(x.khoa)).map((x: { ten: string; ngung_dung?: true }) => [x.ten, x.ngung_dung]), [['Soạn thảo', undefined], ['Chờ nghiệm thu', true]]);
  assert.deepInclude(r.cham_cong, { nhan_vien_tu_cham: false, nhan_vien_xem_cong_cua_nhau: true, khoa_cong: 'công tháng trước, từ ngày 5 hằng tháng',
    tu_cham: { tu_ngay: '2026-12-01', 'Theo lịch': { 'Ngày thường': 'Chấm công', 'Ngày đi công tác': 'theo loại việc' } } });
  assert.deepEqual(await company(s, { phan: 'lich' }), { lich: r.lich });
  assert.match(await fails(company(s, { phan: 'x' })), /Không có phần/);
});

test('khai báo cho phép chuỗi rỗng ở đúng những ngày bỏ được', () => {
  const pattern = (tool: string, field: string) => new RegExp((TOOLS.find(t => t.name === tool)!.inputSchema as { properties: Record<string, { pattern: string }> }).properties[field].pattern);
  for (const [tool, field] of [['cap_nhat_moc', 'ngay_du_kien'], ['cap_nhat_moc', 'bat_dau'], ['cap_nhat_du_an', 'han'], ['cap_nhat_du_an', 'ngay_ky']]) {
    assert.deepEqual(['', '2026-12-24', '24/12/2026'].map(v => pattern(tool, field).test(v)), [true, true, false], `${tool}.${field}`);
  }
  assert.isFalse(pattern('luu_chuyen_cong_tac', 'tu').test(''));
});

/* Hàm mcp không tải chấm công, xem claude_pull(). Công cụ mới cần tới chấm công thì test này đỏ. */
test('không công cụ nào cho kết quả khác đi khi thiếu chấm công', async () => {
  const p = one.id, who = seed.people[0].name, me = one.tech || seed.people[0].id;
  const asks: Record<string, object[]> = {
    tong_quan: [{}], danh_sach_du_an: [{}, { ca_da_xong: true }, { nguoi: who }], chi_tiet_du_an: seed.projects.map(x => ({ du_an: x.id })), viec_cua_toi: [{}, { so_ngay: 60 }],
    lich_cong_tac: [{}, { tu: '2026-11-01', den: '2027-03-01' }, { nguoi: who }], danh_muc: [{}], cai_dat: [{}],
    tao_du_an: [{ khach_hang: 'Công ty Mới', phu_trach: who }], cap_nhat_du_an: [{ du_an: p, ghi_chu: 'Mới', nguoi_ho_tro: [who] }], cap_nhat_moc: [{ du_an: p, moc: 'khaosat', da_xong: true, ngay_xong: '2026-12-20' }],
    luu_chuyen_cong_tac: [{ du_an: p, tu: '2026-12-28', den: '2026-12-30', nguoi: [{ nguoi: who }] }],
  };
  assert.isAbove(seed.duties.length, 0);
  assert.sameMembers(Object.keys(asks), TOOLS.filter(t => t.name !== 'sua_cai_dat').map(t => t.name), 'công cụ mới phải có mặt ở đây');
  const plain = (x: unknown) => JSON.stringify(x).replace(/"id":"[a-z]+[a-z0-9]{15,}"/g, '"id":"mới"');
  for (const [name, list] of Object.entries(asks)) for (const args of list) {
    const go = async (duties: typeof seed.duties) => {
      const sent: Change[] = [], projects = seed.projects.map(x => (x.id === p ? one : x));
      const api: Api = { me: async () => null, begin: async () => {}, save: async c => { sent.push(...c); return {}; }, pull: async () => ({ seq: 1, whole: true, touched: [], rows: { ...seed, projects, duties } }), company: async () => { throw new Error('không được gọi'); }, saveCompany: async () => { throw new Error('không được gọi'); } };
      const said = await callTool({ api, me: { name: 'Lan', person: me, role: 'dieuphoi' }, now: '2026-12-24', db: () => load(api) }, name, { ...args });
      return { said, sent };
    };
    const full = await go(seed.duties), light = await go([]);
    assert.equal(light.sent.length > 0, ['tao_du_an', 'cap_nhat_du_an', 'cap_nhat_moc', 'luu_chuyen_cong_tac'].includes(name), name);
    if (light.sent.length) assert.deepEqual(light.sent.map(c => c.table), full.sent.map(c => c.table), name); else assert.equal(plain(light.said), plain(full.said), name);
    if (name.startsWith('cap_nhat')) assert.deepEqual(light, full, name);
  }
});
