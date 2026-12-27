// Cài đặt linh hoạt: chưa đặt gì thì mọi thứ như trước, đặt rồi thì cả phần mềm theo.
import { assert, test } from 'vitest';
import * as L from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import * as S from './settings';
import type { Db, Rules, Settings } from './types';

const with_ = (rules: Rules, more: Partial<Settings> = {}): Settings => ({ ...S.DEFAULTS, ...more, rules });
const NOW = '2026-12-24', db = migrate(makeSeed(NOW)) as Db, project = db.projects[0];

test('chưa đặt gì: tuần làm việc, giai đoạn, lý do chờ, ngưỡng sắp hạn như bản trước', () => {
  const s = S.DEFAULTS;
  assert.equal(S.settingsError(s), '');
  assert.deepEqual(['2026-12-25', '2026-12-26', '2026-12-27'].map(d => [S.isOff(s, d), S.skipped(s, d)]), [[false, false], [true, false], [true, true]]);
  assert.deepEqual(S.stagesOf(s).map(x => x[1]), Object.values(L.STAGE));
  assert.deepEqual(S.waitsOf(s).map(w => w.key), Object.keys(L.WAITING));
  assert.equal(S.nearOf(s), 14);
  assert.deepEqual(S.teamsOf(s), []);
  assert.isTrue((Object.keys(S.PARTS) as (keyof typeof S.PARTS)[]).every(k => S.hasPart(s, k)));
  assert.deepEqual(S.newSteps(s, ['Bất kỳ']), S.newSteps(s));
});

test('tuần làm việc và ngày lễ: hằng năm, một lần, kỳ nghỉ vắt qua năm mới', () => {
  const s = with_({ week: [1, 2, 3, 4, 5, 6], holidays: [
    { key: 'a', name: 'Quốc khánh', from: '2026-09-02', to: '2026-09-02', yearly: true },
    { key: 'b', name: 'Nghỉ đông', from: '2026-12-30', to: '2027-01-02', yearly: true },
    { key: 'c', name: 'Tết', from: '2027-02-05', to: '2027-02-10', yearly: false }] });
  assert.equal(S.settingsError(s), '');
  assert.isFalse(S.isOff(s, '2026-12-26'), 'thứ 7 là ngày làm việc');
  assert.deepEqual(['2030-09-02', '2029-12-31', '2030-01-02', '2030-01-03', '2027-02-07', '2028-02-07'].map(d => S.holidayOn(s, d)), ['Quốc khánh', 'Nghỉ đông', 'Nghỉ đông', '', 'Tết', '']);
});

test('ngày làm việc của thời hạn bỏ qua ngày lễ, và không treo khi nghỉ kín', () => {
  const s = with_({ holidays: [{ key: 'a', name: 'Lễ', from: '2026-12-28', to: '2026-12-29', yearly: false }] });
  const off = (d: string) => S.isOff(s, d);
  assert.equal(L.addSpan('2026-12-25', 1, 'lamviec', off), '2026-12-30');
  assert.isString(L.addSpan('2026-12-25', 3, 'lamviec', () => true));
});

test('giai đoạn: đổi tên, ngừng dùng thì lùi về giai đoạn trước', () => {
  const s = with_({ stages: { viet: { name: 'Sản xuất' }, duyet: { off: true } } });
  assert.equal(S.stageName(s, 'viet'), 'Sản xuất');
  assert.equal(S.usedStage(s, 'duyet'), 'viet');
  assert.equal(S.usedStage(with_({ stages: { viet: { off: true }, duyet: { off: true } } }), 'duyet'), 'lam');
  assert.isFalse(S.stagesOf(s).some(([k]) => k === 'duyet'));
  assert.isTrue(S.stagesOf(s, 'duyet').some(([k]) => k === 'duyet'), 'dự án đang ở giai đoạn đó vẫn thấy tên');
});

test('mốc riêng theo loại hình: đổi loại hình thì đổi mốc, mốc đã có ngày thì giữ', () => {
  const s = with_({}, { types: [{ key: 'h1', name: 'Xây dựng' }, { key: 'h2', name: 'Tư vấn' }], steps: [
    { key: 'chung', name: 'Bàn giao', range: false }, { key: 'mong', name: 'Làm móng', range: true, types: ['h1'] }, { key: 'hop', name: 'Họp', range: false, types: ['h2'] }] });
  assert.equal(S.settingsError(s), '');
  const keys = (l: { key: string }[]) => l.map(x => x.key);
  assert.deepEqual([keys(S.newSteps(s)), keys(S.newSteps(s, ['Xây dựng'])), keys(S.newSteps(s, ['Xây dựng', 'Tư vấn']))], [['chung'], ['chung', 'mong'], ['chung', 'mong', 'hop']]);
  const first = S.newSteps(s, ['Xây dựng']);
  assert.deepEqual(keys(S.stepsFor(first, s, ['Tư vấn'])), ['chung', 'hop']);
  assert.deepEqual(keys(S.stepsFor(first.map(m => (m.key === 'mong' ? { ...m, plan: NOW } : m)), s, ['Tư vấn'])), ['chung', 'mong', 'hop']);
});

test('việc tự đặt xếp được theo ngày, xoá thì lịch cũ còn tên', () => {
  const s = with_({}, { works: [...S.worksOf(S.DEFAULTS), { key: 'v1', name: 'Lắp đặt', color: 2, use: 'ca-hai' }, { key: 'v2', name: 'Bảo trì', color: 1 }] });
  assert.equal(S.settingsError(s), '');
  assert.deepEqual(S.dayJobs(s).filter(j => j.work).map(j => j.name), ['Lắp đặt'], 'việc cũ chỉ dùng cho chuyến đi thì giữ nguyên');
  assert.isTrue(S.tripWorks(s).some(w => w.key === 'v2'));
  const day = { kind: 'hientruong', work: 'v1' } as const, task = S.tasksOf(s).find(t => t.key === 'v1')!;
  assert.deepEqual([S.workName(s, day), S.workName(s, { kind: 'hientruong' })], ['Lắp đặt', 'Hiện trường']);
  const after = { ...s, ...S.dropTask(s, task, true) };
  assert.equal(S.workName(after, day), 'Lắp đặt');
  assert.isFalse(S.dayJobs(after).some(j => j.work === 'v1') || S.tripWorks(after).some(w => w.key === 'v1'));
  assert.isFalse(S.worksOf({ ...s, ...S.dropTask(s, task) }).some(w => w.key === 'v1'));
});

test('bộ phận, lý do chờ, danh sách chọn: kiểm tra khi lưu, dữ liệu cũ vẫn hợp lệ', () => {
  const s = with_({ teams: [{ key: 'b1', name: 'Đội 1', base: 'KT' }], waits: [{ key: 'w1', name: 'Chờ vật tư' }], near: 7 });
  assert.equal(S.settingsError(s), '');
  assert.deepEqual([S.unitName(s, { dept: 'KT', team: 'b1' }), S.unitName(s, { dept: 'KT' }), S.unitName(s, { dept: 'KD', team: 'b1' })], ['Đội 1', s.tech, s.sales]);
  assert.isTrue(S.inUnit(s, { dept: 'KT', team: 'b1' }, 'b1') && S.inUnit(s, { dept: 'KT', team: 'b1' }, 'KT') && !S.inUnit(s, { dept: 'KT' }, 'b1'));
  assert.deepEqual([S.waitName(s, 'w1'), S.waitName(s, 'khach')], ['Chờ vật tư', L.WAITING.khach]);
  assert.equal(L.validate({ ...db, settings: [s], projects: db.projects.map(p => (p === project ? { ...p, waiting: 'w1' } : p)) }), '');
  assert.equal(S.settingsError({ ...s, fields: [{ key: 'f', name: 'Khu vực', kind: 'chu', options: ['Bắc', 'Nam'] }] }), '');
  for (const bad of [{ openDuties: 1 }, { deny: ['x'] }, { deny: ['moc', 'moc'] }, { tabsOff: ['du-an'] }, { closed: 1 }, { roles: { tech: ' ' } }, { roles: { x: 'a' } }, { lock: { by: 'ngay', n: 0 } }, { lock: { by: 'thang', n: 29 } }, { lock: { by: 'x', n: 1 } }, { week: [] }, { week: [9] }, { near: 0 }, { teams: [{ key: 'b', name: ' ', base: 'KT' }] }, { holidays: [{ key: 'h', name: 'x', from: '2026-02-02', to: '2026-02-01', yearly: false }] }]) assert.notEqual(S.settingsError(with_(bad as Rules)), '');
});

test('khoá công: theo số ngày, hoặc theo ngày chốt hằng tháng', () => {
  const open = (lock: Rules['lock'], now: string) => S.dutyOpen(with_({ lock }), now);
  assert.equal(open(undefined, '2027-01-04'), '');
  assert.equal(open({ by: 'ngay', n: 3 }, '2027-01-02'), '2026-12-30');
  assert.deepEqual(['2027-01-04', '2027-01-05', '2027-03-31'].map(d => open({ by: 'thang', n: 5 }, d)), ['2026-12-01', '2027-01-01', '2027-03-01']);
});

test('tên vai, thẻ và quyền xem của dự án mới: chưa đặt thì như cũ', () => {
  const none = with_({}), own = with_({ roles: { tech: 'Kỹ sư chính', helpers: 'PM' }, tabsOff: ['cham-cong'], closed: true });
  assert.equal(S.settingsError(own), '');
  assert.deepEqual(S.ROLES.map(r => S.roleName(none, r)), [`${none.tech} phụ trách`, `${none.sales} phụ trách`, 'Người hỗ trợ']);
  assert.deepEqual(S.ROLES.map(r => S.roleName(own, r)), ['Kỹ sư chính', `${none.sales} phụ trách`, 'PM']);
  assert.deepEqual(['Kỹ sư chính', 'PM', 'Đội trưởng'].map(S.inText), ['kỹ sư chính', 'PM', 'đội trưởng']);
  assert.deepEqual([none, own].map(s => [S.tabOn(s, 'cham-cong'), S.tabOn(s, 'ho-so'), L.newProject(s, '2027-01-01').shared]), [[true, true, true], [false, true, false]]);
});
