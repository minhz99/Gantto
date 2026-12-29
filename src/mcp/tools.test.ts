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
async function run(name: string, args: Record<string, unknown>, projects = seed.projects) {
  const sent: Change[] = [];
  const api: Api = {
    me: async () => null, begin: async () => {}, save: async c => { sent.push(...c); return {}; },
    pull: async () => ({ seq: 1, whole: true, touched: [], rows: { ...seed, projects } }), company: async () => { throw new Error('không được gọi'); }, saveCompany: async () => { throw new Error('không được gọi'); },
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
