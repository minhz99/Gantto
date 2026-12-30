// Công cụ sua_cai_dat: từng danh sách và từng mục đơn, theo đúng quy tắc của trang Cài đặt công ty.
import { assert, test } from 'vitest';
import type { Used } from '../company';
import { makeSeed } from '../seed';
import { allRoles, allStages, DEFAULTS, holidaysOf, marksOf, newSteps, settingsError, stageName, tasksOf, unitsOf, useOf, waitsOf } from '../settings';
import type { Settings } from '../types';
import type { Api } from './api';
import { differ, edit } from './company';
import { callTool } from './tools';

const NOW = '2026-12-24', seed = makeSeed(NOW), base = seed.settings[0];
const used: Used = { projects: seed.projects, people: seed.people, places: ['VP'], works: [] }, empty: Used = { projects: [], people: [], places: [], works: [] };
let n = 0;
const go = (args: object, s: Settings = base, u: Used = used) => { const out = edit(s, args as Record<string, unknown>, u, NOW, p => `${p}${++n}`); assert.equal(settingsError(out), ''); return out; };
const fails = (args: object, s: Settings = base, u: Used = used) => { try { edit(s, args as Record<string, unknown>, u, NOW, p => `${p}${++n}`); return ''; } catch (e) { return (e as Error).message; } };

test('các mục đơn', () => {
  const s = go({
    ngay_lam_viec: ['Thứ 2', 'thứ 7'], the_dang_dung: { 'ho-so': false }, bieu_mau: { cho: false }, du_an_moi_chi_nguoi_lien_quan_xem: true, bao_sap_den_han_truoc_ngay: 5, so_du_an_toi_da_moi_nguoi: 0,
    hien_chuyen_da_di_trong_ngay: 30, nhan_vien_xem_cong_cua_nhau: true, khoa_cong: { cach: 'thang', so: 5 }, tu_cham: { theo_lich: { thuong: 'Chấm công', di: '*' } },
  });
  assert.deepEqual(s.rules, { week: [1, 6], tabsOff: ['ho-so'], hide: ['cho'], closed: true, near: 5, recent: 30, openDuties: true, lock: { by: 'thang', n: 5 }, auto: { from: NOW, plan: { thuong: 'VP', di: '*' } } });
  assert.equal(s.max, 0);
  assert.deepEqual(go({ khoa_cong: { cach: 'khong' }, tu_cham: { theo_lich: { thuong: '', di: '' } }, bieu_mau: { cho: true } }, s).rules, { week: [1, 6], tabsOff: ['ho-so'], closed: true, near: 5, recent: 30, openDuties: true });
  assert.match(fails({ khoa_cong: { cach: 'thang', so: 40 } }), /Khoá công không hợp lệ/);
  assert.match(fails({ bao_sap_den_han_truoc_ngay: 200 }), /từ 1 đến 90/);
  assert.match(fails({ ngay_lam_viec: [] }), /ít nhất một ngày/);
  assert.match(fails({ tu_cham: { theo_lich: { thuong: '*' } } }), /không theo loại việc/);
  assert.match(fails({ nhan_vien_tu_cham: false, tu_cham: { khi_mo_may: { thuong: 'VP' } } }), /không được tự chấm/);
});

test('gửi sai tên mục, sai kiểu hoặc khoá không có thì báo rõ, không bỏ qua im lặng', () => {
  assert.match(fails({ sai: 1 }), /không có mục "sai"/);
  assert.match(fails({ loai_moc: [{ khoa: 'mem', mau_sac: 'Tím' }] }), /không có mục "mau_sac"/);
  assert.match(fails({ loai_moc: [{ khoa: 'mem', keo_dai: 'có' }] }), /true hoặc false/);
  assert.match(fails({ loai_moc: [{ khoa: 'lạ', ten: 'X' }] }), /Không có loại mốc "lạ"/);
  assert.match(fails({ loai_moc: [{}] }), /cần "khoa"/);
  assert.match(fails({ loai_moc: [{ ten: 'gửi bc' }] }), /Đã có loại mốc/);
  assert.match(fails({ loai_moc: [{ khoa: 'mem', ten: 'In BC' }] }), /trùng tên/);
  assert.strictEqual(go({ loai_moc: [{ khoa: 'mem', ten: 'Gửi BC' }] }), base, 'không đổi gì thì trả lại đúng bản cũ');
});

test('bộ phận và vai trò', () => {
  assert.match(fails({ bo_phan: [{ khoa: 'KT', xoa: true }] }), /người, chưa xoá được/);
  const s = go({ bo_phan: [{ ten: 'Thiết kế' }, { khoa: 'KD', ten: 'Bán hàng' }], vai_tro: [{ ten: 'Chủ trì', nguoi_cua: 'Thiết kế', so_nguoi: 2, nhac_viec: false, quyen: { han: true, khach: false }, vi_tri: 1 }] });
  assert.deepEqual(unitsOf(s).map(u => u.name), ['Kỹ thuật', 'Bán hàng', 'Thiết kế']);
  const role = allRoles(s)[0];
  assert.deepEqual([role.key, role.name, role.n, role.quiet], [unitsOf(s)[2].key, 'Chủ trì', 2, true], 'vai trò đầu tiên của bộ phận mang khoá của bộ phận');
  assert.sameMembers(role.can!, ['thongtin', 'moc', 'xong', 'han', 'hotro', 'hoso']);
  assert.match(fails({ vai_tro: [{ khoa: 'KT', nguoi_cua: '' }] }), /đang có trong dự án/);
  assert.isTrue(allRoles(go({ vai_tro: [{ khoa: 'KT', xoa: true }] }, s)).find(r => r.key === 'KT')!.off, 'đang có trong dự án thì chỉ ngừng');
  assert.lengthOf(allRoles(go({ bo_phan: [{ khoa: 'Thiết kế', xoa: true }] }, s)), allRoles(s).length - 1, 'xoá bộ phận thì bỏ vai trò của bộ phận đó');
  assert.match(fails({ vai_tro: [{ khoa: 'KT', xoa: true }, { khoa: 'KD', xoa: true }] }), /ít nhất một vai trò phụ trách/);
});

test('loại mốc và giai đoạn: thêm cùng lúc rồi gắn vào nhau, đang dùng thì chỉ ngừng', () => {
  const s = go({
    giai_doan: [{ ten: 'Hiệu chỉnh', vi_tri: 3 }, { khoa: 'viet', ten: 'Soạn thảo' }, { khoa: 'duyet', xoa: true }],
    loai_moc: [{ ten: 'Đào tạo', mau: 'Đỏ 3', keo_dai: true, cham_cong: 'CT', phu_trach: ['Kinh doanh phụ trách'], nguoi_co_lich: ['KT'], chi_cho_loai_hinh: ['Tư vấn'], xong_thi_sang_giai_doan: 'Hiệu chỉnh', vi_tri: 1 }, { khoa: 'cung', xoa: true }],
  });
  const step = s.steps[0], phase = s.rules.phases![0];
  assert.deepInclude(step, { name: 'Đào tạo', range: true, mark: 'CT', units: ['KD'], who: ['KT'], types: ['tuvan'], stage: 'lam', phase: phase.key });
  assert.isAbove(step.tint!, 0);
  assert.equal(allStages(s)[2], phase.key);
  assert.equal(stageName(s, 'viet'), 'Soạn thảo');
  assert.isTrue(s.rules.stages!.duyet!.off);
  assert.isTrue(s.steps.find(x => x.key === 'cung')!.off);
  assert.isUndefined(go({ loai_moc: [{ khoa: 'cung', dung_lai: true }] }, s).steps.find(x => x.key === 'cung')!.off);
  assert.isUndefined(go({ giai_doan: [{ khoa: 'Hiệu chỉnh', xoa: true }] }, s).steps[0].phase, 'xoá giai đoạn thì mốc thôi chuyển sang đó');
  assert.match(fails({ giai_doan: [{ khoa: 'xong', xoa: true }] }), /luôn phải có/);
  assert.match(fails({ giai_doan: [{ khoa: 'viet', vi_tri: 1 }] }), /luôn đứng đầu/);
  assert.match(fails({ loai_moc: [{ khoa: 'mem', cham_cong: 'NP' }] }), /nhóm nghỉ/);
  assert.match(fails({ loai_moc: [{ khoa: 'mem', mau: 'Cầu vồng' }] }), /Không có màu/);
});

test('loại chấm công, loại việc, ngày lễ, thông tin thêm, lý do chờ, loại hình', () => {
  const s = go({
    loai_cham_cong: [{ ten: 'Làm ở nhà', ky_hieu: 'NHA', cong_mot_ngay: 1, cong_mot_buoi_thu_7: 0.5 }], loai_viec: [{ ten: 'Hội thảo', dung_cho: 'chuyen', cham_cong: 'Làm ở nhà', mau: 'Tím' }],
    ngay_le: [{ ten: 'Thành lập công ty', tu: '2026-05-10', lap_lai: 'hang-nam' }, { khoa: 'Quốc khánh', den: '2026-09-03' }],
    thong_tin_them: [{ ten: 'Nguồn', kieu: 'chon', lua_chon: ['Cũ', 'Mới'] }], ly_do_cho: [{ ten: 'Chờ duyệt giá' }], loai_hinh: [{ khoa: 'Tư vấn', ten: 'Tư vấn năng lượng' }, { khoa: 'danhgia', xoa: true }],
  });
  const home = marksOf(s).find(m => m.name === 'Làm ở nhà')!;
  assert.deepInclude(home, { short: 'NHA', base: 'lam', day: 1, sat: 0.5 });
  assert.deepInclude(tasksOf(s).find(t => t.name === 'Hội thảo')!, { mark: home.key });
  assert.equal(useOf(tasksOf(s).find(t => t.name === 'Hội thảo')!), 'chuyen');
  assert.deepInclude(holidaysOf(s).find(h => h.name === 'Thành lập công ty')!, { from: '2026-05-10', to: '2026-05-10', yearly: true });
  assert.deepInclude(holidaysOf(s).find(h => h.name === 'Quốc khánh')!, { from: '2026-09-02', to: '2026-09-03', yearly: true });
  assert.deepInclude(holidaysOf(go({ ngay_le: [{ khoa: 'Tết Âm lịch', tu: '2027-02-02' }] })).find(h => h.key === 'tet-am')!, { from: '2027-02-02', to: '2027-02-09', lunar: true });
  assert.deepInclude(holidaysOf(go({ ngay_le: [{ khoa: 'Tết Âm lịch', den: '2027-02-10' }] })).find(h => h.key === 'tet-am')!, { from: '2027-02-03', to: '2027-02-10', lunar: true });
  assert.deepInclude(s.fields.at(-1)!, { name: 'Nguồn', kind: 'chu', options: ['Cũ', 'Mới'] });
  assert.equal(waitsOf(s).at(-1)!.name, 'Chờ duyệt giá');
  assert.equal(s.types[0].name, 'Tư vấn năng lượng');
  const gone = go({ loai_cham_cong: [{ khoa: 'Làm ở nhà', xoa: true }] }, s);
  assert.equal(tasksOf(gone).find(t => t.name === 'Hội thảo')!.mark, 'VP', 'việc đang gán loại vừa xoá chuyển sang loại cùng nhóm');
  assert.isTrue(marksOf(go({ loai_cham_cong: [{ khoa: 'VP', xoa: true }, { ten: 'Khác', ky_hieu: 'K' }] })).find(m => m.key === 'VP')!.off, 'đang có trong bảng công thì chỉ ngừng');
  assert.match(fails({ loai_cham_cong: [{ khoa: 'NP', xoa: true }] }), /một loại nghỉ/);
  assert.match(fails({ loai_cham_cong: [{ ten: 'Thiếu' }] }), /ky_hieu/);
  assert.match(fails({ loai_hinh: [{ ten: 'A + B' }] }), /dấu \+/);
  assert.match(fails({ ngay_le: [{ ten: 'Thiếu ngày' }] }), /cần có "tu"/);
  assert.match(fails({ ngay_le: [{ khoa: 'Quốc khánh', tu: '2026-13-01' }] }), /YYYY-MM-DD/);
});

test('công ty chưa lưu cài đặt lần nào vẫn sửa được', () => {
  assert.equal(go({ loai_moc: [{ khoa: 'mem', ten: 'Nộp BC' }] }, DEFAULTS, empty).steps[1].name, 'Nộp BC');
});

test('kể lại đúng những gì đổi', () => {
  const s = go({ loai_moc: [{ khoa: 'mem', ten: 'Nộp BC' }, { khoa: 'cung', vi_tri: 1 }], bao_sap_den_han_truoc_ngay: 5 });
  assert.deepEqual(differ(base, s, NOW).sort(), ['du_an.bao_sap_den_han_truoc_ngay: 14 → 5', 'moc.loai_moc [mem].ten: Gửi BC → Nộp BC', 'moc.loai_moc, thứ tự: khaosat, mem, cung → cung, khaosat, mem']);
  assert.isEmpty(differ(base, base, NOW));
});

test('công cụ: chỉ quản trị, xem trước thì không ghi, đổi tên loại hình thì dự án đổi theo', async () => {
  const sent: unknown[][] = [], no = async () => { throw new Error('không được gọi'); };
  const api: Api = { me: no, begin: no, pull: no, save: no, company: async () => ({ ...used, settings: base }), saveCompany: async (...x) => { sent.push(x); } };
  const call = (role: string, name: string, args: object) => callTool({ api, me: { name: 'QT', person: '', role }, now: NOW, db: no }, name, args as Record<string, unknown>) as Promise<any>;
  const rename = { loai_hinh: [{ khoa: 'tuvan', ten: 'Tư vấn mới' }] }, typed = seed.projects.filter(p => p.type.includes('Tư vấn')).length;
  assert.isAbove(typed, 0);
  assert.deepInclude(await call('admin', 'sua_cai_dat', { ...rename, chi_xem_truoc: true }), { da_luu: false, so_du_an_doi_ten_loai_hinh: typed });
  assert.isEmpty(sent);
  assert.isTrue((await call('admin', 'sua_cai_dat', rename)).da_luu);
  assert.strictEqual(sent[0][0], base);
  assert.lengthOf(sent[0][2] as unknown[], typed);
  assert.equal((await call('admin', 'cai_dat', { phan: 'du_an' })).du_an.loai_hinh[0].ten, 'Tư vấn');
  const why = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);
  assert.match(await why(call('admin', 'sua_cai_dat', { bao_sap_den_han_truoc_ngay: 14 })), /Không có gì thay đổi/);
  assert.match(await why(call('dieuphoi', 'sua_cai_dat', rename)), /Chỉ tài khoản Quản trị/);
  assert.match(await why(call('nhanvien', 'sua_cai_dat', rename)), /Chỉ tài khoản Quản trị/);
  for (const name of ['tong_quan', 'danh_muc', 'tao_du_an', 'cap_nhat_du_an']) assert.match(await why(call('admin', name, {})), /chỉ dùng được cai_dat/, name);
  assert.lengthOf(sent, 1);
});

test('xoá loại hình thì mốc chỉ dành cho loại hình đó ngừng dùng, không lan sang dự án khác', () => {
  const s = go({ loai_hinh: [{ ten: 'Đào tạo' }], loai_moc: [{ ten: 'Khai giảng', chi_cho_loai_hinh: ['Đào tạo'] }, { ten: 'Dùng chung', chi_cho_loai_hinh: ['Đào tạo', 'Tư vấn'] }] });
  const out = go({ loai_hinh: [{ khoa: 'Đào tạo', xoa: true }] }, s), step = (name: string) => out.steps.find(x => x.name === name)!;
  assert.deepEqual([step('Khai giảng').off, step('Khai giảng').types], [true, undefined]);
  assert.deepEqual([step('Dùng chung').off, step('Dùng chung').types], [undefined, ['tuvan']]);
  assert.notInclude(newSteps(out, ['Đánh giá']).map(m => m.name), 'Khai giảng');
  assert.isUndefined(go({ loai_moc: [{ khoa: 'Khai giảng', dung_lai: true }] }, out).steps.find(x => x.name === 'Khai giảng')!.off, 'bật lại được');
});
