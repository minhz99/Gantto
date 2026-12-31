// Cài đặt linh hoạt: chưa đặt gì thì mọi thứ như trước, đặt rồi thì cả phần mềm theo.
import { assert, test } from 'vitest';
import * as L from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import { fromLunar, tet, toLunar } from './lunar';
import * as S from './settings';
import type { Db, Holiday, Rules, Settings } from './types';
import * as U from './units';

const with_ = (rules: Rules, more: Partial<Settings> = {}): Settings => ({ ...S.DEFAULTS, ...more, rules });
const NOW = '2026-12-24', db = migrate(makeSeed(NOW)) as Db, project = db.projects[0];

test('chưa đặt gì: tuần làm việc, giai đoạn, lý do chờ, ngưỡng sắp hạn như bản trước', () => {
  const s = S.DEFAULTS;
  assert.equal(S.settingsError(s), '');
  assert.deepEqual(['2026-12-25', '2026-12-26', '2026-12-27'].map(d => [S.isOff(s, d), S.skipped(s, d)]), [[false, false], [true, false], [true, true]]);
  assert.deepEqual(S.stagesOf(s).map(x => x[1]), Object.values(L.STAGE));
  assert.deepEqual(S.waitsOf(s).map(w => w.key), Object.keys(L.WAITING));
  assert.deepEqual([S.nearOf(s), S.recentOf(s)], [14, 7]);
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
  assert.isTrue(S.inUnit(s, { dept: 'KT', team: 'b1' }, 'b1') && !S.inUnit(s, { dept: 'KT', team: 'b1' }, 'KT') && S.inUnit(s, { dept: 'KT' }, 'KT') && !S.inUnit(s, { dept: 'KT' }, 'b1'));
  assert.deepEqual([S.waitName(s, 'w1'), S.waitName(s, 'khach')], ['Chờ vật tư', L.WAITING.khach]);
  assert.equal(L.validate({ ...db, settings: [s], projects: db.projects.map(p => (p === project ? { ...p, waiting: 'w1' } : p)) }), '');
  assert.equal(S.settingsError({ ...s, fields: [{ key: 'f', name: 'Khu vực', kind: 'chu', options: ['Bắc', 'Nam'] }] }), '');
  for (const bad of [{ recent: 0 }, { recent: 366 }, { openDuties: 1 }, { deny: ['x'] }, { deny: ['cong', 'cong'] }, { deny: ['moc'] }, { roles: [{ key: 'KT', n: 1, can: ['x'] }] }, { roles: [{ key: 'KT', n: 1, can: ['moc', 'moc'] }] }, { tabsOff: ['du-an'] }, { closed: 1 }, { roles: [{ key: 'KT', name: ' ', n: 1 }] }, { roles: [{ key: 'x', unit: '', n: 1 }] }, { roles: [{ key: 'KT', n: 0 }] }, { roles: [{ key: 'helpers', n: 1 }] }, { roles: [{ key: 'KT', n: 1, quiet: true }] }, { phases: [{ key: 'lam', name: 'x' }] }, { phases: [{ key: 'g', name: ' ' }] }, { lock: { by: 'ngay', n: 0 } }, { lock: { by: 'thang', n: 29 } }, { lock: { by: 'x', n: 1 } }, { week: [] }, { week: [9] }, { near: 0 }, { teams: [{ key: 'b', name: ' ', base: 'KT' }] }, { holidays: [{ key: 'h', name: 'x', from: '2026-02-02', to: '2026-02-01', yearly: false }] }]) assert.notEqual(S.settingsError(with_(bad as Rules)), '');
});

test('khoá công: theo số ngày, hoặc theo ngày chốt hằng tháng', () => {
  const open = (lock: Rules['lock'], now: string) => S.dutyOpen(with_({ lock }), now);
  assert.equal(open(undefined, '2027-01-04'), '');
  assert.equal(open({ by: 'ngay', n: 3 }, '2027-01-02'), '2026-12-30');
  assert.deepEqual(['2027-01-04', '2027-01-05', '2027-03-31'].map(d => open({ by: 'thang', n: 5 }, d)), ['2026-12-01', '2027-01-01', '2027-03-01']);
});

test('tên vai, thẻ và quyền xem của dự án mới: chưa đặt thì như cũ', () => {
  const none = with_({}), own = with_({ roles: [{ key: 'KT', name: 'Kỹ sư chính', n: 1 }, { key: 'KD', n: 1 }, { key: 'helpers', name: 'PM', n: 1, quiet: true }], tabsOff: ['cham-cong'], closed: true });
  assert.equal(S.settingsError(own), '');
  assert.deepEqual(S.allRoles(none).map(r => S.roleName(none, r.key)), [`${none.tech} phụ trách`, `${none.sales} phụ trách`, 'Người hỗ trợ']);
  assert.deepEqual(S.allRoles(own).map(r => S.roleName(own, r.key)), ['Kỹ sư chính', `${none.sales} phụ trách`, 'PM']);
  assert.deepEqual(['Kỹ sư chính', 'PM', 'Đội trưởng'].map(S.inText), ['kỹ sư chính', 'PM', 'đội trưởng']);
  assert.deepEqual([none, own].map(s => [S.tabOn(s, 'cham-cong'), S.tabOn(s, 'ho-so'), L.newProject(s, '2027-01-01').shared]), [[true, true, true], [false, true, false]]);
});

test('âm lịch: mùng 1 Tết và Giỗ Tổ đúng ngày dương của Việt Nam', () => {
  const years = { 2007: '2007-02-17', 2023: '2023-01-22', 2024: '2024-02-10', 2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-02' };
  for (const [y, d] of Object.entries(years)) assert.equal(tet(Number(y)), d);
  assert.deepEqual([2023, 2024, 2025, 2026, 2027].map(y => fromLunar(y, 3, 10)), ['2023-04-29', '2024-04-18', '2025-04-07', '2026-04-26', '2027-04-16']);
  for (let d = '2019-12-01'; d < '2034-01-01'; d = L.addDays(d, 1)) { // đổi đi rồi đổi lại, tháng nhuận thì về tháng cùng số
    const { month, day } = toLunar(d), y = Number(d.slice(0, 4)), back = [y - 1, y].map(n => fromLunar(n, month, day));
    assert.isTrue(day >= 1 && day <= 30 && (back.includes(d) || back.some(b => { const n = L.diffDays(b, d); return n === 29 || n === 30; })), d);
  }
});

test('ngày lễ mặc định, và công ty đã đặt thì giữ nguyên của họ', () => {
  const s = with_({}), on = (d: string) => S.holidayOn(s, d);
  assert.deepEqual(['2027-02-02', '2027-02-03', '2027-02-06', '2027-02-09', '2027-02-10'].map(on), ['', 'Tết Âm lịch', 'Tết Âm lịch', 'Tết Âm lịch', '']);
  assert.deepEqual(['2028-01-23', '2028-01-29', '2027-04-16', '2027-01-01', '2027-04-30', '2027-05-01', '2027-09-02', '2027-11-24'].map(on),
    ['Tết Âm lịch', 'Tết Âm lịch', 'Giỗ Tổ Hùng Vương', 'Tết Dương lịch', 'Ngày Giải phóng', 'Quốc tế Lao động', 'Quốc khánh', 'Ngày Văn hóa Việt Nam']);
  assert.deepEqual(S.holidayIn(S.HOLIDAYS[1], 2027), { from: '2027-02-03', to: '2027-02-09' });
  assert.equal(S.settingsError(with_({ holidays: S.HOLIDAYS })), '');
  assert.equal(S.holidayOn(with_({ holidays: [] }), '2027-01-01'), '');
});

test('bộ phận phụ trách: dự án cũ giữ nguyên, thêm bộ phận và người, máy cũ đổi người vẫn đúng', () => {
  const s = with_({ teams: [{ key: 'tk', name: 'Thiết kế', base: 'KT' }], roles: [{ key: 'KT', n: 2 }, { key: 'tk', n: 1 }] }), old = { ...L.blankProject(), id: 'p', tech: 'a', sales: 'k', helpers: ['c'] };
  assert.deepEqual(U.unitRows(s, old), [{ key: 'KT', n: 1, people: ['a'] }, { key: 'KD', n: 1, people: ['k'] }]);
  const p = U.withUnits(s, old, [{ key: 'KT', n: 2, people: ['a', 'b'] }, { key: 'KD', n: 1, people: ['k'] }, { key: 'tk', n: 1, people: ['c', 'a'] }]);
  assert.deepEqual([p.tech, p.sales, p.helpers, p.units.map(u => u.people)], ['a', 'k', [], [['b'], [], ['c']]]);
  assert.deepEqual(U.leadsOf(p).sort(), ['a', 'b', 'c', 'k']);
  assert.deepEqual([U.leadsIn(s, p, 'KT'), U.leadsIn(s, p, 'KD')], [['a', 'b', 'c'], ['k']]);
  assert.deepEqual(U.unitRows(s, { ...p, tech: 'z' })[0].people, ['z', 'b'], 'máy cũ đổi người phụ trách');
  assert.deepEqual(L.newProject(s, '').units, [{ key: 'KT', n: 2, people: [] }, { key: 'tk', n: 1, people: [] }]);
  assert.deepEqual(L.newProject(with_({}), '').units, []);
  assert.deepEqual([U.setLead(p, 'tech', 'c').units.map(u => u.people), U.setLead(p, 'tech', 'k').sales], [[['b'], [], []], '']);
  assert.deepEqual(S.unitsOf(with_({ gone: ['KD'] })).map(u => u.key), ['KT']);
  for (const bad of [{ roles: [] }, { gone: ['KT', 'KD'] as ('KT' | 'KD')[] }]) assert.notEqual(S.settingsError(with_(bad)), '');
});

test('mốc giao cho bộ phận: chỉ người của bộ phận đó thấy là việc của mình', () => {
  const s = with_({}), p = { ...L.blankProject(), id: 'p', tech: 'a', sales: 'k', helpers: ['h'] };
  const who = (set: typeof s, key: string, q = p) => ['a', 'k', 'h'].filter(x => U.isTask(set, q, { key }, x)).join('');
  assert.deepEqual(['khaosat', 'mem', 'cung@s1', 'khac', 'han'].map(k => who(s, k)), ['ah', 'ah', 'ah', 'akh', 'akh']);
  assert.equal(who(s, 'cung', { ...p, tech: '' }), 'akh', 'bộ phận được giao chưa có ai thì mọi người vẫn thấy');
  const own = { ...s, steps: s.steps.map(x => (x.key === 'cung' ? { ...x, units: ['KD'] } : x.key === 'mem' ? { ...x, units: [] } : x)) };
  assert.equal(S.settingsError(own), '');
  assert.deepEqual([who(own, 'cung'), who(own, 'mem')], ['kh', 'akh']);
});

test('vai trò tự thêm: tên, bộ phận, nhắc việc và lịch theo từng vai trò', () => {
  const s = with_({ roles: [{ key: 'KT', n: 1 }, { key: 'gs', name: 'Giám sát', unit: '', n: 1, quiet: true }, { key: 'kt', name: 'Kế toán', unit: 'KD', n: 1 }, { key: 'helpers', n: 1, quiet: true }] });
  assert.equal(S.settingsError(s), '');
  assert.deepEqual(['KT', 'gs', 'kt', 'helpers', 'KD'].map(k => S.roleName(s, k)), [`${s.tech} phụ trách`, 'Giám sát', 'Kế toán', 'Người hỗ trợ', `${s.sales} phụ trách`]);
  const p = U.withUnits(s, { ...L.blankProject(), id: 'p', helpers: ['h'] }, [{ key: 'gs', n: 1, people: ['g'] }, { key: 'KT', n: 1, people: ['a'] }, { key: 'kt', n: 1, people: ['k'] }]);
  assert.deepEqual([p.tech, p.sales, p.units.map(u => u.people)], ['a', 'k', [['g'], [], []]]);
  assert.deepEqual(U.unitRows(s, p).map(u => u.people), [['g'], ['a'], ['k']]);
  assert.deepEqual(['g', 'a', 'k', 'h', ''].map(x => S.isMine(s, p, x)), [false, true, true, false, false]);
  const go = (who?: string[]) => S.goersOf({ ...s, steps: s.steps.map(x => ({ ...x, who })) }, p, { key: 'khaosat' });
  assert.deepEqual([go(), go(['gs', 'kt']), go(['helpers'])], [['a', 'h'], ['g', 'k'], ['h']]);
});

test('giai đoạn tự thêm: máy cũ coi là đang làm, thứ tự và mốc theo Cài đặt, ngừng dùng thì dự án cũ còn tên', () => {
  const s = with_({ phases: [{ key: 'g1', name: 'Duyệt nội bộ' }], stageOrder: ['lam', 'viet', 'g1', 'duyet', 'tamdung'] }, { steps: [{ key: 'm1', name: 'Nháp', range: false, stage: 'lam', phase: 'g1' }, { key: 'm2', name: 'Nộp', range: false }] });
  assert.equal(S.settingsError(s), '');
  assert.deepEqual(S.allStages(s), ['sap', 'lam', 'viet', 'g1', 'duyet', 'tamdung', 'xong']);
  assert.deepEqual(S.allStages(with_({})), ['sap', 'lam', 'viet', 'duyet', 'tamdung', 'xong']);
  const p = { ...L.blankProject(), id: 'p', milestones: [{ key: 'm1', name: 'Nháp', plan: '', done: '2026-12-20' }, { key: 'm2', name: 'Nộp', plan: '', done: '' }] };
  const at = (set: typeof s, q = p) => L.stageOf({ ...db, settings: [set], projects: [q], assignments: [], trips: [] }, q, '2026-12-24');
  assert.equal(at(s), 'g1');
  const set = { ...p, ...S.asStage(s, 'g1') };
  assert.deepEqual([set.status, set.phase, at(s, set), at(s, { ...set, status: 'viet' })], ['lam', 'g1', 'g1', 'viet']);
  assert.deepEqual(S.asStage(s, 'duyet'), { status: 'duyet', phase: '' });
  const off = { ...s, rules: { ...s.rules, phases: [{ key: 'g1', name: 'Duyệt nội bộ', off: true }] } };
  assert.deepEqual([at(off), at(off, set), S.stageName(off, 'g1'), S.stagesOf(off).some(x => x[0] === 'g1'), S.stagesOf(off, 'g1').some(x => x[0] === 'g1')], ['lam', 'g1', 'Duyệt nội bộ', false, true]);
  assert.deepEqual([at(with_({}, { steps: s.steps })), at(with_({}), set)], ['lam', 'lam']);
  assert.deepEqual(S.newSteps({ ...s, steps: s.steps.map(x => (x.key === 'm1' ? { ...x, off: true } : x)) }).map(m => m.key), ['m2']);
});

test('Việc từng người vẫn có dòng của người đã nghỉ hoặc khác bộ phận khi họ còn phụ trách dự án', () => {
  const who = (id: string, dept: 'KT' | 'KD', active: boolean) => ({ id, name: id, short: id, dept, active });
  const people = [who('lam', 'KT', true), who('nghi', 'KT', false), who('cu', 'KT', false), who('kd', 'KD', true), who('ban', 'KD', true)];
  const open = [{ ...L.blankProject(), id: 'p', tech: 'nghi', sales: 'ban' }, { ...L.blankProject(), id: 'q', tech: 'kd' }];
  assert.deepEqual(U.boardPeople(S.DEFAULTS, people, open).map(p => p.id), ['lam', 'nghi', 'kd']);
});

test('gõ ngày của năm khác cho lễ lặp lại thì cả kỳ nghỉ theo năm đó, không kéo dài cả năm', () => {
  const am = S.HOLIDAYS[1], edit = (h: Holiday, part: Partial<Holiday>) => Object.values(S.holidayWith(h, part, 2026)).join(' ');
  assert.equal(edit(am, { from: '2027-02-03' }), '2027-02-03 2027-02-09');
  assert.equal(edit(am, { to: '2027-02-10' }), '2027-02-03 2027-02-10');
  assert.equal(edit(am, { from: '2026-02-13' }), '2026-02-13 2026-02-20', 'năm nay thì vẫn chỉ đổi một đầu');
  assert.equal(edit(am, { to: '2026-02-22' }), '2026-02-14 2026-02-22');
  assert.equal(edit(am, { from: '2027-02-15' }), '2027-02-15 2027-02-15', 'sau ngày cuối thì còn một ngày');
  assert.equal(edit(am, { to: '2026-02-10' }), '2026-02-14 2026-02-10', 'trước ngày đầu thì để ô báo sai');
  const s = with_({ holidays: [{ ...am, ...S.holidayWith(am, { from: '2027-02-03' }, 2026) }] });
  assert.equal(L.range('2026-02-21', '2027-02-02').filter(d => S.holidayOn(s, d)).length, 0);
  assert.deepEqual(['2026-02-14', '2026-02-20', '2027-02-03', '2027-02-09'].map(d => S.holidayOn(s, d)), Array(4).fill('Tết Âm lịch'));
  const winter: Holiday = { key: 'dong', name: 'Nghỉ đông', from: '2026-12-30', to: '2027-01-02', yearly: true };
  assert.deepEqual([{ from: '2027-01-01' }, { to: '2027-01-03' }, { to: '2026-12-31' }, { from: '2026-12-29' }].map(x => edit(winter, x)),
    ['2027-01-01 2027-01-02', '2026-12-30 2027-01-03', '2026-12-30 2026-12-31', '2026-12-29 2027-01-02'], 'kỳ nghỉ vắt qua năm mới');
  const april: Holiday = { key: 'giai-phong', name: 'Ngày Giải phóng', from: '2026-04-30', to: '2026-04-30', yearly: true }, half = { ...april, ...S.holidayWith(april, { to: '2026-04-03' }, 2026) };
  assert.deepEqual(S.holidayIn(half, 2026), half, 'gõ ngày cuối trước ngày đầu: ô hiện đúng ngày vừa gõ để báo sai, không nhảy sang năm sau');
  assert.deepEqual([{ from: '2026-04-01' }, { from: '2026-04-29' }].map(x => edit(half, x)), ['2026-04-01 2026-04-03', '2026-04-29 2026-04-29'], 'rồi gõ ngày đầu');
  const once: Holiday = { key: 'mot', name: 'Nghỉ bù', from: '2026-12-28', to: '2026-12-29', yearly: false };
  assert.deepEqual([{ from: '2027-03-01' }, { to: '2027-04-30' }].map(x => edit(once, x)), ['2027-03-01 2027-03-01', '2026-12-28 2027-04-30'], 'lễ một lần thì theo đúng ngày đã gõ');
});
