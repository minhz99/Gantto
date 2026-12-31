import { assert, test } from 'vitest';
import * as L from './logic';
import { DEFAULTS, EARLIER, settingsOf } from './settings';
import { withUnits } from './units';
import { makeSeed } from './seed';
import type { Assignment, Db, Duty, Kind, Project, Shift, Status } from './types';

const base = (assignments: Assignment[] = [], duties: Duty[] = []): Db => ({
  version: 2,
  people: [{ id: 'a', name: 'A', short: 'A', dept: 'KT', active: true }, { id: 'b', name: 'B', short: 'B', dept: 'KT', active: true }],
  projects: [], assignments, duties, trips: [], groups: [], settings: [], customers: [],
});
const work = (kind: Kind, project = '', person = 'a', date = '2026-05-02'): Assignment => ({ id: 'x', person, date, kind, project });
const duty = (place: string, shift: Shift, person = 'a', date = '2026-05-02'): Duty => ({ id: 'y', place, shift, person, date });

const project = (over: Partial<Project> = {}): Project => ({
  ...L.blankProject(), id: 'p1', company: 'X', signed: '2026-05-01', deadline: '2026-07-01', ...over,
});
const withDone = (...keys: string[]) => L.defaultMilestones().map(m => ({ ...m, done: keys.includes(m.key) ? '2026-05-05' : '' }));

test('ngày tháng', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.monday('2026-12-27'), '2026-12-21');
  assert.equal(L.addMonths('2026-12', 1), '2027-01');
  assert.equal(L.monthDays('2028-02').length, 29);
  assert.deepEqual(L.saturdays('2026-05'), ['2026-05-02', '2026-05-09', '2026-05-16', '2026-05-23', '2026-05-30']);
});

test('lượt trùng nêu đúng những việc vướng nhau', () => {
  const [c] = L.conflicts(base([work('hientruong', 'p'), work('khaosat', 'q'), work('baocao', 'r')]));
  assert.deepEqual(c.works.map(a => a.project), ['p', 'q']);
  assert.deepEqual(L.conflicts(base([work('hientruong', 'p')], [duty('VP', 'S'), duty('VP', 'C')])).map(x => x.works), [[]]);
});

test('trùng lịch', () => {
  const n = (...a: Assignment[]) => L.conflicts(base(a)).length;
  assert.equal(n(work('hientruong', 'p1'), work('hientruong', 'p2')), 1);
  assert.equal(n(work('hientruong', 'p1'), work('dichuyen', 'p1')), 0, 'cùng dự án thì không trùng');
  assert.equal(n(work('hientruong', 'p1'), work('baocao', 'p2')), 0, 'viết báo cáo làm kèm được');
  assert.equal(n(work('nghi'), work('baocao', 'p2')), 1);
  assert.equal(n(work('hientruong', 'p1'), work('hientruong', 'p2', 'b')), 0, 'khác người');
});

test('chấm công thứ 7 vướng lịch công tác', () => {
  const n = (a: Assignment[], ...d: Duty[]) => L.conflicts(base(a, d)).length;
  assert.equal(n([work('hientruong', 'p1')], duty('VP1', 'S')), 1);
  assert.equal(n([work('hientruong', 'p1')], duty('CT', 'S')), 0);
  assert.equal(n([work('nghi')], duty('CT', 'S')), 1);
  assert.equal(n([work('nghi')], duty('NP', 'S')), 0);
  assert.equal(n([], duty('VP1', 'S'), duty('VP2', 'S')), 1);
  assert.equal(n([], duty('VP1', 'S'), duty('VP2', 'C')), 0);
});

test('chỉ báo trùng ở những ngày vừa thêm', () => {
  const db = base([work('hientruong', 'p1'), work('hientruong', 'p2'), work('hientruong', 'p1', 'b')]);
  assert.deepEqual(L.newConflicts(db, [work('hientruong', 'p2', 'b')]).map(c => c.person), ['b']);
});

test('tải công việc theo tuần', () => {
  const db = base([
    work('hientruong', 'p1', 'a', '2026-05-04'), work('baocao', 'p2', 'a', '2026-05-04'),
    work('nghi', '', 'a', '2026-05-05'), work('trong', '', 'a', '2026-05-06'),
    work('hientruong', 'p1', 'a', '2026-05-09'), work('hientruong', 'p1', 'a', '2026-05-11'),
  ]);
  assert.deepEqual(L.loadIn(db, 'a', '2026-05-04', '2026-05-10'), { used: 1, capacity: 4, free: 3, weekend: 1 });
  assert.deepEqual(L.loadIn(db, 'b', '2026-05-04', '2026-05-10'), { used: 0, capacity: 5, free: 5, weekend: 0 });
});

test('tải công việc trừ ngày đã chấm nghỉ cả ngày, không trừ ngày nghỉ một buổi', () => {
  const duty = (date: string, place: string, shift: 'S' | 'C') => ({ id: date + shift, person: 'a', date, shift, place, note: '' });
  const db = { ...base([work('hientruong', 'p1', 'a', '2026-05-04')]), duties: [duty('2026-05-05', 'NP', 'S'), duty('2026-05-05', 'NP', 'C'), duty('2026-05-06', 'NP', 'S'), duty('2026-05-06', 'VP', 'C'), duty('2026-05-07', 'NP', 'S')] };
  assert.deepEqual(L.loadIn(db, 'a', '2026-05-04', '2026-05-10'), { used: 1, capacity: 4, free: 3, weekend: 0 });
});

test('giai đoạn tự suy ra từ mốc và lịch', () => {
  const at = (p: Project, ...a: Assignment[]) => L.stageOf({ ...base(a), projects: [p] }, p, '2026-05-10');
  const visit = (date: string) => work('hientruong', 'p1', 'a', date);
  assert.equal(at(project()), 'sap');
  assert.equal(at(project(), work('khaosat', 'p1', 'a', '2026-05-12')), 'sap');
  assert.equal(at(project(), work('khaosat', 'p1', 'a', '2026-05-08')), 'lam', 'khảo sát lấy từ lịch');
  assert.equal(at(project({ milestones: withDone('khaosat') }), visit('2026-05-09'), visit('2026-05-10')), 'lam');
  assert.equal(at(project({ milestones: withDone('khaosat') }), visit('2026-05-09')), 'viet');
  assert.equal(at(project({ milestones: withDone('khaosat', 'mem') })), 'viet');
  assert.equal(at(project({ milestones: withDone('mem', 'cung') })), 'xong');
  assert.equal(at(project({ status: 'tamdung' })), 'tamdung');
});

test('trạng thái mốc và mốc kế tiếp', () => {
  const p = project({ milestones: withDone('khaosat').map(m => ({ ...m, plan: { khaosat: '2026-05-04', mem: '2026-05-08', cung: '2026-05-20' }[m.key] ?? '' })) });
  const list = L.steps({ ...base(), projects: [p] }, p, '2026-05-10');
  assert.deepEqual(list.map(s => s.state), ['done', 'done', 'late', 'todo', 'todo']);
  assert.equal(L.nextStep(list)?.key, 'mem');
});

test('thời hạn', () => {
  const s = (deadline: string, status: Status = 'viet') => L.deadlineState(project({ deadline, status }), '2026-05-10', DEFAULTS);
  assert.equal(s('2026-05-09'), 'qua');
  assert.equal(s('2026-05-10'), 'sap');
  assert.equal(s('2026-05-24'), 'sap');
  assert.equal(s('2026-05-25'), '');
  assert.equal(s('2026-05-01', 'xong'), '');
});

test('dữ liệu mẫu hợp lệ và có đủ tình huống cảnh báo', () => {
  for (const now of ['2026-12-24', '2027-02-28', '2028-02-29']) {
    const db = makeSeed(now);
    assert.equal(L.validate(db), '');
    assert.equal(db.people.length, 20);
    assert.ok(L.openCount(db, 'kt1') > 6);
    const stages = db.projects.map(p => L.stageOf(db, p, now));
    assert.ok(['sap', 'lam', 'viet', 'tamdung', 'xong'].every(s => stages.includes(s as (typeof stages)[number])));
    assert.include(L.conflicts(db).filter(c => c.reason === 'work').map(c => c.person), 'kt12');
  }
});

test('từ chối bản sao lưu hỏng', () => {
  assert.ok(L.validate(null));
  assert.ok(L.validate({ people: [] }));
  const db = makeSeed('2026-12-24');
  db.assignments[0].person = 'khong-co';
  assert.ok(L.validate(db));
  const e = makeSeed('2026-12-24');
  e.projects[0].status = 'constructor' as Status;
  assert.ok(L.validate(e));
});

// ---------- Tình huống rút từ hồ sơ dự án thật, dùng dữ liệu giả ----------
/** Bộ chín mốc của các bản trước, dữ liệu đã nhập vẫn phải chạy đúng. */
const NINE = ['kehoach', 'khaosat', 'solieu', 'mem', 'gopy', 'cung', 'nop', 'thamdinh', 'nghiemthu'];
const nine = () => NINE.map(kind => L.newStep({ kind, name: kind === 'mem' ? 'Gửi bản mềm' : kind }));
const full = (done: Record<string, string> = {}, over: Partial<Project> = {}) => project({ type: 'Tư vấn', milestones: nine().map(m => ({ ...m, done: done[m.key] ?? '' })), ...over });
const alone = (p: Project): Db => ({ ...base(), projects: [p] });

test('A. giao bản cứng rồi vẫn còn theo dõi thẩm định, nghiệm thu mới là xong', () => {
  const now = '2026-11-25';
  const p = full({ mem: '2026-09-01', cung: '2026-10-01', nop: '2026-10-05' }, { tech: 'a', deadline: '2026-10-15' });
  p.milestones = p.milestones.map(m => (m.key === 'thamdinh' ? { ...m, from: now, plan: '2026-12-16' } : m));
  assert.deepEqual([L.isOpen(p), L.isWorking(p, DEFAULTS), L.stageOf(alone(p), p, now)], [true, false, 'duyet']);
  assert.equal(L.openCount(alone(p), 'a'), 0, 'mức 6 dự án chỉ tính tới bản cứng');
  assert.equal(L.deadlineState(p, now, DEFAULTS), '', 'đã giao thì không báo quá hạn hợp đồng');
  const next = L.nextStep(L.steps(alone(p), p, now));
  assert.deepEqual([next?.key, next?.plan], ['thamdinh', '2026-12-16'], 'mốc phụ bỏ trống không chen vào');
  const signed = { ...p, milestones: p.milestones.map(m => (m.key === 'nghiemthu' ? { ...m, done: '2027-01-10' } : m)) };
  assert.equal(L.stageOf(alone(signed), signed, now), 'xong');
});

test('B. hai sản phẩm hai hạn, giao xong cái này thì hạn chuyển sang cái kia', () => {
  let n = 0;
  let p = L.addProduct(full({}, { deadline: '2026-08-01', copies: 5, milestones: nine().map(m => (m.key === 'mem' ? { ...m, plan: '2026-07-15' } : m)) }), () => `s${++n}`);
  assert.deepEqual(p.products.map(x => [x.id, x.name, x.deadline, x.copies]), [['s1', 'Tư vấn', '2026-08-01', 5], ['s2', '', '', 0]]);
  assert.equal(p.milestones.find(m => m.key === 'mem@s1')?.plan, '2026-07-15', 'giữ ngày đã nhập');
  p = { ...p, products: p.products.map(x => (x.id === 's2' ? { ...x, name: 'KKKNK', deadline: '2027-03-31' } : x)) };
  assert.equal(L.validate({ ...base(), projects: [p] }), '');
  assert.equal(L.dueOf(p, DEFAULTS), '2026-08-01');
  const half = { ...p, milestones: p.milestones.map(m => (m.key === 'cung@s1' ? { ...m, done: '2026-07-30' } : m)) };
  assert.deepEqual([L.dueOf(half, DEFAULTS), L.isWorking(half, DEFAULTS), L.deadlineState(half, '2026-09-01', DEFAULTS)], ['2027-03-31', true, '']);
  assert.include(L.steps(alone(half), half, '2026-09-01').map(s => s.name), 'Gửi bản mềm KKKNK');
  const back = L.removeProduct(p, 's2');
  assert.deepEqual([back.products, back.deadline, back.copies, back.milestones.map(m => m.key)], [[], '2026-08-01', 5, NINE]);
});

test('sản phẩm đã giao không làm dự án quá hạn khi sản phẩm còn lại chưa có hạn', () => {
  let n = 0;
  const p = L.addProduct(full({}, { deadline: '2026-08-01' }), () => `s${++n}`);
  const half = { ...p, milestones: p.milestones.map(m => (m.key === 'cung@s1' ? { ...m, done: '2026-07-30' } : m)) };
  assert.deepEqual([L.dueOf(half, DEFAULTS), L.isWorking(half, DEFAULTS), L.deadlineState(half, '2026-09-01', DEFAULTS)], ['', true, '']);
  assert.equal(L.dueOf({ ...half, deadline: '2027-01-01' }, DEFAULTS), '2027-01-01', 'còn hạn chung thì theo hạn chung');
  const all = { ...half, milestones: half.milestones.map(m => (m.key === 'cung@s2' ? { ...m, done: '2026-08-20' } : m)) };
  assert.equal(L.dueOf(all, DEFAULTS), '2026-08-01', 'giao hết thì lấy hạn cuối');
});

test('tính hạn theo ngày, ngày làm việc và tháng', () => {
  assert.equal(L.addSpan('2026-11-25', 15, 'lamviec'), '2026-12-16', 'tình huống A');
  assert.equal(L.addSpan('2026-11-27', 1, 'lamviec'), '2026-11-30', 'thứ 6 sang thứ 2');
  assert.equal(L.addSpan('2026-11-28', 1, 'lamviec'), '2026-11-30', 'bắt đầu từ thứ 7');
  assert.equal(L.addSpan('2026-01-10', 75, 'ngay'), '2026-03-26');
  assert.equal(L.addSpan('2027-01-31', 1, 'thang'), '2027-02-28');
  assert.equal(L.addSpan('2026-11-15', 12, 'thang'), '2027-11-15');
});

test('sản phẩm lặp hằng năm', () => {
  let n = 0;
  let p = L.addProduct(full({ mem: '2026-12-20' }, { deadline: '2027-01-15' }), () => `s${++n}`);
  p = L.repeatProduct(L.repeatProduct({ ...p, products: p.products.map((x, i) => (i ? x : { ...x, name: 'Báo cáo năm 2026' })) }, 's1', 's3'), 's3', 's4');
  assert.deepEqual(p.products.map(x => [x.id, x.name, x.deadline]), [['s1', 'Báo cáo năm 2026', '2027-01-15'], ['s3', 'Báo cáo năm 2027', '2028-01-15'], ['s4', 'Báo cáo năm 2028', '2029-01-15'], ['s2', '', '']]);
  assert.equal(L.validate({ ...base(), projects: [p] }), '');
  assert.equal(p.milestones.find(m => m.key === 'mem@s3')?.done, '');
});

test('đếm ngày chờ, không tính dự án đã xong', () => {
  const p = project({ waiting: 'khach', waitingSince: '2026-12-10' });
  assert.deepEqual([L.waited(p, '2026-12-24'), L.waited({ ...p, status: 'xong' }, '2026-12-24'), L.waited(project(), '2026-12-24')], [14, null, null]);
});

test('B. hạn giải trình sắp tới không bị mốc chung trễ che mất', () => {
  let n = 0;
  let p = L.addProduct(full({}, { signed: '2026-05-01', deadline: '2026-08-01' }), () => `s${++n}`);
  const at: Record<string, object> = { solieu: { plan: '2026-09-01' }, 'mem@s1': { done: '2026-07-01' }, 'cung@s1': { done: '2026-07-20' }, 'nop@s1': { done: '2026-07-25' }, 'thamdinh@s1': { from: '2026-12-01', plan: '2026-12-29' } };
  p = { ...p, products: p.products.map(x => (x.id === 's2' ? { ...x, name: 'KKKNK', deadline: '2027-03-31' } : x)), milestones: p.milestones.map(m => ({ ...m, ...at[m.key] })) };
  const due = (q: Project) => L.dueSteps(alone(q), q, '2026-12-24', 14).map(s => s.key);
  assert.deepEqual(due(p), ['solieu', 'thamdinh@s1']);
  assert.deepEqual(due({ ...p, status: 'tamdung' }), []);
});

test('C. gói 13 báo cáo', () => {
  let n = 0, p = full();
  for (let i = 0; i < 12; i++) p = L.addProduct(p, () => `s${++n}`);
  p.products = p.products.map((x, i) => ({ ...x, name: `Báo cáo ${i + 1}`, deadline: `2027-${String((i % 12) + 1).padStart(2, '0')}-10` }));
  assert.lengthOf(p.products, 13);
  assert.equal(L.validate({ ...base(), projects: [p] }), '');
  assert.equal(L.dueOf(p, DEFAULTS), '2027-01-10');
});

test('D. dự án cũ ba mốc giữ nguyên trạng thái', () => {
  const at = (...done: string[]) => { const p = project({ tech: 'a', milestones: withDone(...done) }); return [L.stageOf(alone(p), p, '2026-05-10'), L.openCount(alone(p), 'a')]; };
  assert.deepEqual([at(), at('khaosat', 'mem'), at('cung'), at('mem', 'cung')], [['sap', 1], ['viet', 1], ['sap', 1], ['xong', 0]]);
});

test('dự án mới có ba mốc, mốc thêm tay chưa xong thì dự án chưa xong', () => {
  assert.deepEqual(L.blankProject().milestones.map(m => m.name), ['Khảo sát', 'Gửi BC', 'In BC']);
  const extra = { key: 'm-1', name: 'Bàn giao', plan: '2026-06-20', done: '' };
  const p = project({ tech: 'a', deadline: '2026-05-06', milestones: [...withDone('khaosat', 'mem', 'cung'), extra] });
  assert.deepEqual([L.stageOf(alone(p), p, '2026-05-10'), L.isWorking(p, DEFAULTS), L.deadlineState(p, '2026-05-10', DEFAULTS)], ['duyet', false, '']);
  const end = { ...p, milestones: p.milestones.map(m => ({ ...m, done: '2026-05-09' })) };
  assert.equal(L.stageOf(alone(end), end, '2026-05-10'), 'xong');
  const two = L.addProduct(project(), (() => { let n = 0; return () => `s${++n}`; })());
  assert.deepEqual(two.milestones.map(m => m.key), ['khaosat', 'mem@s1', 'cung@s1', 'mem@s2', 'cung@s2']);
});

test('đọc ngày gõ tay theo thứ tự ngày, tháng, năm', () => {
  const read = (s: string) => L.parseDate(s, '2026-12-25');
  assert.deepEqual(['5/1', '5/1/27', '05-01-2027', '050127', '05012027', '2027-01-05', ' 5.1.2027 ', ''].map(read),
    ['2026-01-05', '2027-01-05', '2027-01-05', '2027-01-05', '2027-01-05', '2027-01-05', '2027-01-05', '']);
  assert.deepEqual(['31/2/2027', '12/25/2026', '5/1/', 'mai', '5'].map(read), [null, null, null, null, null]);
});

test('tích đã xong thì lấy ngày của mốc, không lấy ngày bấm', () => {
  assert.equal(L.doneDay({ plan: '2026-12-24' }, '2026-12-25'), '2026-12-24');
  assert.equal(L.doneDay({ plan: '2026-12-30' }, '2026-12-25'), '2026-12-25', 'chưa tới ngày');
  assert.equal(L.doneDay({ plan: '' }, '2026-12-25'), '2026-12-25', 'chưa có ngày');
});

test('mỗi loại mốc xếp lịch cho những vai đã chọn trong Cài đặt', () => {
  const site = { id: 'p', company: 'X', tech: 'a', sales: 'k', helpers: ['b'], milestones: [{ key: 'khaosat', from: '', plan: '2026-12-25', done: '' }, { key: 'cung', from: '', plan: '2026-12-26', done: '' }] };
  const run = (khaosat?: string[], cung?: string[]) => L.surveyWork([site], [], [], '2026-12-24', '2026-12-31', { ...EARLIER, steps: EARLIER.steps.map(x => (x.key === 'khaosat' ? { ...x, who: khaosat } : x.key === 'cung' ? { ...x, mark: 'CT', who: cung } : x)) }).map(a => a.person + a.date.slice(8)).join(' ');
  assert.equal(run(), 'a25 b25 a26 b26', 'chưa đặt thì như trước');
  assert.equal(run(['KT', 'KD', 'helpers'], ['KD']), 'a25 k25 b25 k26');
});

test('mốc khảo sát thành lịch của người phụ trách và người hỗ trợ', () => {
  const site = (over: object) => ({ id: 'p', company: 'X', tech: 'a', helpers: ['b', 'a'], milestones: [{ key: 'khaosat@s1', from: '2026-12-23', plan: '2026-12-25', done: '' }], ...over });
  const said = (list: { person: string; date: string }[]) => list.map(x => `${x.person}${x.date.slice(8)}`).join(' ');
  const run = (over = {}, have: Parameters<typeof L.surveyWork>[1] = []) => said(L.surveyWork([site(over)], have, [], '2026-12-24', '2026-12-31', EARLIER));
  assert.equal(run(), 'a24 b24 a25 b25', 'cắt theo khung, không lặp người');
  assert.equal(run({}, [{ id: 'x', person: 'a', date: '2026-12-24', kind: 'khaosat', project: 'p' }]), '', 'đã xếp tay một ngày trong khoảng của mốc thì cả mốc theo phần xếp tay');
  assert.equal(run({}, [{ id: 'x', person: 'a', date: '2026-12-23', kind: 'khaosat', project: 'p' }]), '', 'kể cả ngày nằm ngoài khung đang xem');
  assert.equal(run({}, [{ id: 'x', person: 'a', date: '2026-12-20', kind: 'khaosat', project: 'p' }]), 'a24 b24 a25 b25', 'ngoài khoảng của mốc thì không tính');
  assert.equal(run({}, [{ id: 'x', person: 'a', date: '2026-12-24', kind: 'hientruong', project: 'q' }]), 'a24 b24 a25 b25', 'việc khác cùng ngày thì thấy cả hai');
  assert.equal(run({ status: 'tamdung' }), '');
  assert.equal(run({ tech: '', helpers: [] }), '');
  assert.equal(run({ milestones: [{ key: 'khaosat', plan: '2026-12-28', done: '2026-12-26' }] }), 'a26 b26', 'đã xong thì ở ngày xong');
  assert.equal(run({ milestones: [{ key: 'mem', plan: '2026-12-28', done: '' }, { key: 'khaosat', plan: '', done: '' }] }), '');
});

test('mốc gõ nhầm năm: chặn khi vừa nhập, dữ liệu có sẵn không làm chậm', () => {
  const m = (from: string, plan: string) => ({ key: 'khaosat', name: 'Khảo sát', from, plan, done: '' });
  const wrong = m('2026-12-30', '2926-01-05');
  assert.isTrue(L.tooLong(wrong));
  assert.isFalse(L.tooLong(wrong, wrong), 'có từ trước thì vẫn lưu được phần khác');
  assert.isTrue(L.tooLong({ ...wrong, plan: '2927-01-05' }, wrong));
  assert.isFalse(L.tooLong(m('2026-12-30', '2031-12-30')));
  assert.isFalse(L.tooLong(m('', '2926-01-05')));
  const db = makeSeed('2026-12-28'), p = { ...db.projects[3], milestones: [wrong] };
  const days = new Set(L.surveyWork([p], [], [], '1000-01-01', '9000-01-01', settingsOf(db)).map(a => a.date));
  assert.equal(days.size, L.MAX_STEP_DAYS + 1);
});

test('mốc trễ tính cho mọi người phụ trách kỹ thuật', () => {
  const db = makeSeed('2026-12-28'), s = settingsOf(db);
  const p = withUnits(s, { ...db.projects[0], deadline: '', products: [], milestones: [{ key: 'm1', name: 'Việc', plan: '2026-12-01', done: '' }] }, [{ key: 'KT', n: 2, people: ['kt1', 'kt2'] }]);
  const late = L.lateCounts({ ...db, trips: [], assignments: [], projects: [p] }, '2026-12-28');
  assert.equal(late.get('kt1'), 1);
  assert.equal(late.get('kt2'), 1);
});

test('chuyến đi gõ nhầm năm có từ trước không bung ra quá nhiều ngày', () => {
  const db = makeSeed('2026-12-28'), t = { ...db.trips[0], survey: false, step: '', from: '2026-12-30', to: '2926-01-05' };
  assert.equal(new Set(L.tripWork([t], settingsOf(db)).map(a => a.date)).size, L.MAX_STEP_DAYS + 1);
});

test('về một sản phẩm khi đã có mốc chung cùng loại: không có hai mốc trùng khoá', () => {
  let n = 0;
  const p = L.addProduct(full({}, {}), () => `s${++n}`), step = { key: 'mem', name: 'Gửi BC', plan: '2027-03-01', done: '' };
  const one = L.removeProduct({ ...p, milestones: [...p.milestones, step] }, 's2');
  const kept = one.milestones.filter(m => L.kindOf(m) === 'mem');
  assert.equal(kept.length, 2);
  assert.ok(kept.some(m => m.key === 'mem' && m.plan === '2027-03-01'));
  const same = (list: { key: string }[]) => assert.equal(new Set(list.map(m => m.key)).size, list.length);
  same(one.milestones);
  // Tách và làm lại cho năm sau từ đó cũng không trùng.
  const again = L.addProduct(one, () => `s${++n}`);
  same(again.milestones);
  same(L.repeatProduct(again, again.products[0].id, 's9').milestones);
});
