import { assert, test } from 'vitest';
import { mayChange } from './access';
import { credit } from './attendance';
import { diff } from './changes';
import { addProduct, blankProject, newProject, validate } from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import { allRoles, DEFAULTS, EARLIER, isOver, jobName, jobShort, markAt, markOfJob, markOfStep, marksOf, newSteps, openMarks, settingsError, settingsOf, settle, setTask, setUse, tasksOf, typesFrom, hueOf, paint, TINTS, useOf, usesOf, dropTask, canDrop, worksOf } from './settings';
import { dropRole, dropUnit, keepUsed, usageOf } from './company';
import type { AutoDuty, Duty, Project, Settings } from './types';

const seed = makeSeed('2026-12-24');
const duty = (date: string, place: string): Duty => ({ id: 'd', person: 'a', date, place, shift: 'S' });

test('dữ liệu có từ trước giữ đúng cách tính cũ, công ty mới dùng mức chung', () => {
  const { settings: _s, ...old } = seed;
  assert.deepEqual(settingsOf(migrate(old) as typeof seed), { ...EARLIER, types: typesFrom(seed.projects) });
  assert.deepEqual(settingsOf({ settings: [] }), DEFAULTS);
  const sum = (s: typeof EARLIER) => [credit(duty('2026-12-22', 'CT'), s), credit(duty('2026-12-22', 'VP'), s), credit(duty('2026-12-26', 'CT'), s), credit(duty('2026-12-26', 'VP1'), s), credit(duty('2026-12-22', 'NP'), s)];
  assert.deepEqual(sum(EARLIER), [0.55, 0.5, 1, 0.5, 0]);
  assert.deepEqual(sum(DEFAULTS), [0.5, 0.5, 0.5, 0.5, 0]);
});

test('giới hạn bằng 0 là không giới hạn', () => {
  assert.isFalse(isOver(DEFAULTS, 50));
  assert.deepEqual([6, 7].map(n => isOver(EARLIER, n)), [false, true]);
});

test('dự án mới và sản phẩm thêm dùng mốc của công ty', () => {
  const steps = [{ key: 'mem', name: 'Bản nháp', range: false }, { key: 'm1', name: 'Chạy thử', range: true }];
  assert.deepEqual(newSteps({ ...DEFAULTS, steps }), [{ key: 'mem', name: 'Bản nháp', plan: '', done: '' }, { key: 'm1', name: 'Chạy thử', from: '', plan: '', done: '' }]);
  let n = 0;
  const p = addProduct({ ...blankProject(), milestones: [] }, () => `s${++n}`, steps);
  assert.deepEqual(p.milestones.map(m => m.name), ['Bản nháp']);
});

test('cài đặt sai thì không nhận', () => {
  assert.equal(settingsError(DEFAULTS), '');
  assert.equal(settingsError(EARLIER), '');
  for (const over of [{ tech: ' ' }, { max: -1 }, { max: 1.5 }, { trip: 11 }, { trip: NaN }, { audit: 'x'.repeat(61) }, { fields: [{ key: 'a', name: ' ', kind: 'chu' }] }, { fields: [{ key: 'a', name: 'x', kind: 'khác' }] }, { fields: [EARLIER.fields[0], EARLIER.fields[0]] }, { steps: [{ key: 'a@b', name: 'x', range: false }] },
    { steps: [{ key: 'a', name: ' ', range: false }] }, { steps: [DEFAULTS.steps[0], DEFAULTS.steps[0]] },
    { marks: [DEFAULTS.marks[0]] }, { marks: [{ ...DEFAULTS.marks[0], off: true }, DEFAULTS.marks[2]] }, { marks: DEFAULTS.marks.map(m => ({ ...m, short: '' })) }, { marks: DEFAULTS.marks.map(m => ({ ...m, day: 11 })) }, { marks: DEFAULTS.marks.map(m => ({ ...m, base: 'x' })) },
    { jobs: [{ key: 'la', name: 'x' }] }, { jobs: [{ key: 'nghi', name: ' ' }] }, { steps: [{ ...DEFAULTS.steps[0], color: 9 }] }, { steps: [{ ...DEFAULTS.steps[0], who: [] }] }, { steps: [{ ...DEFAULTS.steps[0], who: [1] }] }, { rules: { roles: [] } }, { rules: { roles: [{ key: 'KT', n: 1 }, { key: 'KT', n: 1 }] } }]) {
    assert.notEqual(settingsError({ ...DEFAULTS, ...over } as Settings), '', JSON.stringify(over));
    assert.notEqual(validate({ ...seed, settings: [{ ...DEFAULTS, ...over }] }), '');
  }
});

test('hai mục có sẵn trước đây thành mục tự đặt, không mất giá trị', () => {
  const { fields: _f, ...s } = EARLIER, strip = ({ extra: _e, ...p }: Project) => p;
  const one = { ...blankProject(), id: 'a', company: 'A', copies: 5, auditYear: '2023', auditBy: 'B' };
  const many = { ...one, id: 'b', copies: 0, firstAudit: true, products: [{ id: 's1', name: 'X', deadline: '', copies: 3 }, { id: 's2', name: 'Y', deadline: '', copies: 0 }] };
  const db = migrate({ ...seed, settings: [{ ...s, audit: 'Lần trước' }], projects: [strip(one), strip(many)], assignments: [] }) as typeof seed;
  assert.deepEqual(db.settings[0].fields.map(x => x.name), ['Số quyển báo cáo cần in', 'Lần trước']);
  assert.deepEqual(db.projects.map(p => p.extra), [{ copies: '5', lantruoc: '2023, B' }, { copies: 'X: 3', lantruoc: 'Lần đầu' }]);
  assert.equal(validate(db), '');
  assert.deepEqual(migrate(db), db, 'chạy lại không đổi gì');
  assert.notEqual(validate({ ...db, projects: [{ ...one, extra: { a: 1 } }] }), '');
});

test('chỉ quản trị đổi được cài đặt', () => {
  const [c] = diff(seed, { ...seed, settings: [{ ...seed.settings[0], trip: 2 }] });
  assert.deepEqual((['admin', 'dieuphoi', 'nhanvien'] as const).map(role => mayChange({ role, person: 'a' }, c, c.before)), [true, false, false]);
});

test('dự án mới mặc định công khai, dữ liệu cũ thiếu quyền xem thì không tự mở', () => {
  assert.isTrue(newProject(DEFAULTS, '2026-12-25').shared);
  assert.isFalse(blankProject().shared);
});

test('loại chấm công: công ty cũ giữ tên cũ, công ty mới có Chấm công, Công tác, Nghỉ', () => {
  const said = (s: Settings) => marksOf(s).map(m => `${m.key} ${m.name} ${m.day}`);
  assert.deepEqual(said(EARLIER), ['VP Văn phòng 1', 'CT Công tác 1.1', 'NP Nghỉ phép 0']);
  assert.deepEqual(said(DEFAULTS), ['VP Chấm công 1', 'CT Công tác 1', 'NP Nghỉ 0']);
  assert.deepEqual([markOfStep(EARLIER, { key: 'khaosat@s1' })?.key, markOfStep(EARLIER, { key: 'mem' })], ['CT', undefined]);
  assert.deepEqual([markAt(EARLIER, 'VP2').key, markAt(EARLIER, 'da-xoa').day], ['VP', 0]);
});

test('ngừng một loại: công đã chấm giữ mức cũ, việc đang gán chuyển sang loại cùng nhóm', () => {
  const xa = { key: 'l1', name: 'Công tác xa', short: 'CX', base: 'di' as const, day: 1.5, sat: 1 };
  const s: Settings = { ...DEFAULTS, marks: [...DEFAULTS.marks.map(m => (m.key === 'CT' ? { ...m, off: true } : m)), xa] };
  assert.equal(settingsError(s), '');
  assert.equal(credit(duty('2026-12-22', 'CT'), s), 0.5);
  assert.deepEqual([openMarks(s).map(m => m.key), markOfStep(s, { key: 'khaosat' })?.key, markOfJob(s, 'hientruong').key, markOfJob(s, 'nghi').key], [['VP', 'NP', 'l1'], 'l1', 'l1', 'NP']);
  const two: Settings = { ...DEFAULTS, marks: DEFAULTS.marks.filter(m => m.base !== 'di') };
  assert.equal(markOfStep(two, { key: 'khaosat' })?.key, 'VP', 'công ty chỉ dùng Chấm công và Nghỉ');
});

test('đặt loại tên VP1, VP2 thì nhận luôn ca nhập từ Excel, mức công cũ theo kịp', () => {
  const add = (key: string, name: string) => ({ key, name, short: 'V', base: 'lam' as const, day: 1, sat: 0.7 });
  const s: Settings = { ...EARLIER, marks: [...marksOf(EARLIER).map(m => (m.key === 'CT' ? { ...m, day: 1.2 } : m)), add('l1', 'VP1'), add('l2', 'Văn phòng 2'), add('l3', 'Kho')], steps: [{ ...EARLIER.steps[1], mark: 'l1' }] };
  const out = settle(s, EARLIER, new Set(['VP1', 'VP2']));
  assert.deepEqual([out.marks.map(m => m.key), out.steps[0].mark, out.trip, out.office], [['VP', 'CT', 'NP', 'VP1', 'VP2', 'l3'], 'VP1', 1.2, 1]);
  assert.equal(credit(duty('2026-12-26', 'VP1'), out), 0.7);
  assert.deepEqual(settle(s, EARLIER, new Set()).marks.map(m => m.key).slice(3), ['l1', 'l2', 'l3']);
  assert.equal(settle(EARLIER, EARLIER, new Set(['VP1'])), EARLIER, 'chưa sửa loại nào thì để nguyên');
});

test('đổi tên việc theo ngày', () => {
  const s: Settings = { ...DEFAULTS, jobs: [{ key: 'dihoc', name: 'Đào tạo nội bộ' }] };
  assert.deepEqual([jobName(s, 'dihoc'), jobShort(s, 'dihoc'), jobShort(s, 'baocao')], ['Đào tạo nội bộ', 'ĐTN', 'BC']);
});

test('Khảo sát, Hiện trường là một việc: một dòng trong Cài đặt, sửa một lần đổi cả hai nơi', () => {
  const keys = tasksOf(DEFAULTS).map(t => `${t.key} ${useOf(t)}`);
  assert.deepEqual(keys, ['khaosat ca-hai', 'hientruong ca-hai', 'sukien chuyen', 'nghi ngay', 'trong ngay', 'dichuyen ngay', 'baocao ngay', 'dihoc ngay']);
  const s: Settings = { ...DEFAULTS, ...setTask(DEFAULTS, tasksOf(DEFAULTS)[1], { name: 'Lắp đặt', mark: 'VP' }) };
  assert.equal(settingsError(s), '');
  assert.deepEqual([worksOf(s)[1].name, jobName(s, 'hientruong'), markOfJob(s, 'hientruong').key, s.works[1].mark, s.jobs.find(j => j.key === 'hientruong')?.name], ['Lắp đặt', 'Lắp đặt', 'VP', 'VP', 'Lắp đặt']);
  const back: Settings = { ...s, ...setTask(s, tasksOf(s)[1], { name: 'Hiện trường' }) };
  assert.deepEqual([worksOf(back)[1].name, jobName(back, 'hientruong')], ['Hiện trường', 'Hiện trường']);
});

test('cài đặt cũ đặt hai nơi khác nhau: phần đã sửa được giữ, nơi dùng không đổi', () => {
  const s: Settings = { ...DEFAULTS, works: [{ key: 'khaosat', name: 'Khảo sát', color: 4 }, { key: 'hientruong', name: 'Đo đạc', color: 2 }], jobs: [{ key: 'khaosat', name: 'Đi xem', off: true }, { key: 'hientruong', name: 'Ra hiện trường' }] };
  assert.deepEqual(tasksOf(s).slice(0, 2).map(t => [t.name, useOf(t), t.work?.color]), [['Đi xem', 'chuyen', 4], ['Đo đạc', 'ca-hai', 2]]);
  const gone: Settings = { ...DEFAULTS, works: [{ key: 'v1', name: 'Sự kiện', color: 3 }], jobs: [{ key: 'khaosat', name: 'Đi xem' }] };
  assert.deepEqual(tasksOf(gone).map(t => t.name).slice(0, 2), ['Sự kiện', 'Đi xem']);
});

test('đổi nơi dùng của một việc, luôn còn ít nhất một loại việc cho chuyến đi', () => {
  const at = (s: Settings, key: string) => tasksOf(s).find(t => t.key === key)!;
  const use = (s: Settings, key: string, u: Parameters<typeof setUse>[2]): Settings => ({ ...s, ...setUse(s, at(s, key), u) });
  let s = use(DEFAULTS, 'khaosat', 'ngay');
  assert.deepEqual([worksOf(s).map(w => w.key), useOf(at(s, 'khaosat'))], [['hientruong', 'sukien'], 'ngay']);
  s = use(s, 'khaosat', 'chuyen');
  assert.deepEqual([worksOf(s).map(w => w.key), useOf(at(s, 'khaosat')), settingsError(s)], [['hientruong', 'sukien', 'khaosat'], 'chuyen', '']);
  s = use({ ...DEFAULTS, works: [{ key: 'khaosat', name: 'Khảo sát', color: 1 }] }, 'dihoc', '');
  assert.deepEqual([useOf(at(s, 'dihoc')), usesOf(s, at(s, 'khaosat')), canDrop(s, at(s, 'khaosat'))], ['', ['ca-hai', 'chuyen'], false]);
});

test('xoá loại việc: việc có sẵn chỉ ẩn, lịch cũ còn tên và loại chấm công, thêm lại được', () => {
  const at = (s: Settings, key: string) => tasksOf(s).find(t => t.key === key)!;
  let s: Settings = { ...DEFAULTS, jobs: [{ key: 'dihoc', name: 'Đào tạo', mark: 'CT' }] };
  for (const key of ['dihoc', 'hientruong', 'sukien']) s = { ...s, ...dropTask(s, at(s, key)) };
  assert.equal(settingsError(s), '');
  assert.deepEqual([useOf(at(s, 'dihoc')), useOf(at(s, 'hientruong')), at(s, 'sukien'), worksOf(s).map(w => w.key)], ['', '', undefined, ['khaosat']]);
  assert.deepEqual([jobName(s, 'dihoc'), markOfJob(s, 'dihoc').key], ['Đào tạo', 'CT']);
  s = { ...s, ...setUse(s, at(s, 'dihoc'), 'ngay') };
  assert.deepEqual([useOf(at(s, 'dihoc')), at(s, 'dihoc').name], ['ngay', 'Đào tạo']);
});

test('bảng màu: database và máy bản cũ vẫn thấy một trong 6 màu, máy cũ đổi màu thì theo máy cũ', () => {
  for (let n = 1; n <= 6 + TINTS; n++) {
    const x = { ...worksOf(DEFAULTS)[0], ...paint(n) };
    assert.isTrue(x.color >= 1 && x.color <= 6 && hueOf(x) === n, String(n));
    assert.equal(settingsError({ ...DEFAULTS, works: [x] }), '');
  }
  assert.equal(hueOf({ ...paint(7), color: 2 }), 2);
  assert.notEqual(settingsError({ ...DEFAULTS, works: [{ ...worksOf(DEFAULTS)[0], tint: 7 + TINTS }] }), '');
});

test('tự động chấm công: kiểm tra khi lưu, đổi mã loại chấm công thì đổi theo', () => {
  const at = (auto: unknown): Settings => ({ ...DEFAULTS, rules: { auto: auto as AutoDuty } });
  assert.equal(settingsError(at({ from: '2026-12-29', plan: { thuong: 'VP', di: '*' }, open: { le: 'VP' } })), '');
  for (const bad of [null, {}, { from: 'x' }, { from: '2026-12-29', plan: { le: 'VP' } }, { from: '2026-12-29', open: { thuong: 1 } }]) assert.notEqual(settingsError(at(bad)), '', JSON.stringify(bad));
  const s: Settings = { ...at({ from: '2026-12-29', plan: { thuong: 'l1', di: '*' } }), marks: [...DEFAULTS.marks, { ...DEFAULTS.marks[0], key: 'l1', name: 'VP1' }] };
  assert.deepEqual(settle(s, DEFAULTS, new Set(['VP1'])).rules.auto, { from: '2026-12-29', plan: { thuong: 'VP1', di: '*' } });
});

test('bộ phận, vai trò được giữ vì nơi khác vừa dùng: phần gắn kèm cũng trở lại', () => {
  const now = settingsOf(makeSeed('2026-12-30')), step = now.steps[0].key;
  const before: Settings = { ...now, rules: { ...now.rules, roles: [...allRoles(now), { key: 'x', name: 'Giám sát', n: 1, unit: 'KT' }] }, steps: now.steps.map(s => (s.key === step ? { ...s, who: ['x'], units: ['x'] } : s)) };
  const seed = makeSeed('2026-12-30'), used = (people: typeof seed.people, projects: typeof seed.projects) => usageOf(before, { projects, people, places: [], works: [] });
  // Vai trò: bỏ rồi, nơi khác vừa giao một dự án cho vai trò đó.
  const role = keepUsed(dropRole(before, { key: 'x', name: 'Giám sát', n: 1, unit: 'KT' }), before, used([], [{ ...seed.projects[0], units: [{ key: 'x', n: 1, people: ['a'] }] }]));
  assert.isTrue(allRoles(role).find(r => r.key === 'x')?.off);
  assert.deepEqual([role.steps[0].who, role.steps[0].units], [['x'], ['x']]);
  // Bộ phận Kinh doanh: lúc bỏ chưa có ai, nơi khác vừa xếp một người vào.
  const cut = dropUnit(before, 'KD', new Set()), back = keepUsed(cut, before, used([{ ...seed.people[0], dept: 'KD', team: undefined }], []));
  assert.isFalse(allRoles(cut).some(r => r.key === 'KD'));
  assert.deepEqual([allRoles(back).find(r => r.key === 'KD')?.off ?? false, back.rules.hide?.includes('banhang') ?? false], [false, before.rules.hide?.includes('banhang') ?? false]);
  // Không ai dùng thì vẫn bỏ hẳn.
  assert.isFalse(allRoles(keepUsed(cut, before, used([], []))).some(r => r.key === 'KD'));
});
