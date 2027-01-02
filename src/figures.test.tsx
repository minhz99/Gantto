// @vitest-environment happy-dom
// Số đếm, ngày và tên đã nhập phải đúng trên mọi màn hình.
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { find } from './find';
import * as L from './logic';
import { MenuHost } from './menu';
import { makeSeed } from './seed';
import { holidayIn, settingsOf } from './settings';
import { replaceAll } from './store';
import { blankTrip } from './trips';
import { button, buttons, click, field, show, type } from './testui';
import { prefsKey, readPrefs } from './reminders';
import type { User } from './access';
import type { Db, Milestone } from './types';
import { AssignForm } from './views/AssignForm';
import { ByPerson } from './views/ByPerson';
import { ByProject } from './views/ByProject';
import { Customers } from './views/Customers';
import { DataList } from './views/DataList';
import { GroupsForm } from './views/GroupsForm';
import { Overview } from './views/Overview';
import { ReminderForm } from './views/Reminder';
import { StepDates, StepForm } from './views/StepForm';
import { openTrip } from './views/TripForm';

const NOW = '2026-12-30';
let db: Db;
const put = (next: Partial<Db>) => { db = { ...db, ...next }; act(() => replaceAll(db)); };
const text = () => document.body.textContent!;
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); localStorage.clear(); location.hash = ''; db = makeSeed(NOW); act(() => replaceAll(db)); });
afterEach(() => { vi.useRealTimers(); });

test('hai nhóm người xem không được trùng tên, nút Xoá nói rõ của nhóm nào', () => {
  put({ groups: [{ id: 'g1', name: 'Kỹ thuật', members: [] }, { id: 'g2', name: 'Khác', members: [] }] });
  show(<GroupsForm picked={[]} onClose={() => {}} />);
  assert.include(buttons(), 'Xoá nhóm Khác');
  type(document.querySelectorAll<HTMLInputElement>('.ms input')[1], ' kỹ  thuật ');
  assert.include(text(), 'Đã có nhóm');
  assert.isTrue(button('Lưu').disabled);
});

test('ngày lễ âm lịch: năm dương có hai kỳ thì giữ kỳ đã chọn', () => {
  const at = (from: string) => holidayIn({ key: 'x', name: 'Lễ', from, to: from, yearly: false, lunar: true }, 2026).from;
  const two = L.range('2026-12-20', '2026-12-31').find(d => at(d) === d);
  assert.ok(two);
  for (const d of L.range('2026-12-20', '2026-12-31')) assert.equal(at(d), d);
  assert.equal(at('2026-02-17'), '2026-02-17');
});

test('người đã nghỉ việc còn phụ trách dự án thì vẫn tìm ra', () => {
  const p = db.projects.find(x => L.isOpen(x) && x.tech)!, one = db.people.find(x => x.id === p.tech)!, hits = (d: Db) => find(d, one.name).filter(h => h.kind === 'person').length;
  const gone = { ...db, people: db.people.map(x => (x === one ? { ...x, active: false } : x)) };
  assert.equal(hits(gone), 1);
  assert.equal(hits({ ...gone, projects: [] }), 0);
});

test('số liệu cần xin không nhận tên chỉ có dấu cách', () => {
  show(<DataList value={[{ name: '   ', state: 'thieu' }]} onChange={() => {}} />);
  const { pattern } = field('Tên số liệu');
  assert.ok(pattern);
  assert.isFalse(new RegExp(`^(?:${pattern})$`).test('   '));
});

test('mốc đã xong mà chưa có ngày dự kiến: điền ngày dự kiến thì ngày xong giữ nguyên', () => {
  let m: Milestone = { key: 'x', name: 'Mốc', plan: '', done: '2026-10-23' };
  const draw = show(null), again = () => draw(<StepDates value={m} tick onChange={v => { m = v; }} />);
  again();
  type(field('Đến ngày'), '21/10/2026');
  assert.deepEqual([m.plan, m.done], ['2026-10-21', '2026-10-23']);
});

test('sửa mốc: ngày đang báo sai thì nút Đã xong không lưu', () => {
  const p = db.projects.find(x => L.steps(db, x, NOW).some(s => s.plan && !s.done))!, step = L.steps(db, p, NOW).find(s => s.plan && !s.done)!, close = vi.fn();
  show(<StepForm project={p.id} step={step} onClose={close} />);
  type(field('Đến ngày'), '31/02/2027');
  click(button(buttons().find(b => b.startsWith('Đã xong ngày'))!));
  assert.equal(close.mock.calls.length, 0);
});

test('thêm chuyến: tick rồi bỏ tick Chưa có ngày thì về đúng ngày và Kế hoạch chính thức', () => {
  show(<MenuHost />);
  act(() => openTrip({ ...blankTrip('2027-01-12'), title: 'A', to: '2027-01-14', firm: true }));
  const tick = () => click([...document.querySelectorAll('label')].find(x => x.textContent === 'Chưa có ngày')!.querySelector('input')!);
  tick();
  tick();
  assert.deepEqual([field('Từ ngày').value, field('Đến ngày').value], ['12/01/2027', '14/01/2027']);
  assert.isTrue([...document.querySelectorAll('label')].find(x => x.textContent === 'Kế hoạch chính thức')!.querySelector('input')!.checked);
});

test('Theo dự án: tìm không ra và công ty chưa có dự án là hai câu khác nhau, hai dự án cùng khách phân biệt được', () => {
  const draw = show(<ByProject find="zzz" span={null} tools={null} open={() => {}} />);
  assert.include(text(), 'Không có dự án nào khớp');
  const [a] = db.projects.filter(L.isOpen);
  put({ projects: [{ ...a, id: 'a', signed: '2025-05-01' }, { ...a, id: 'b', signed: '2026-05-01' }] });
  draw(<ByProject find="" span={null} tools={null} open={() => {}} />);
  const names = buttons().filter(b => b.startsWith('Thành viên của'));
  assert.deepEqual([names.length, new Set(names).size], [2, 2]);
  put({ projects: [] });
  assert.include(text(), 'Chưa có dự án nào');
});

test('Khách hàng: nút Sửa tên nói rõ của khách nào', () => {
  show(<Customers words="" />);
  const names = buttons().filter(b => b.startsWith('Sửa tên'));
  assert.equal(new Set(names).size, names.length);
});

test('khoảng trống công tác không tính là bận ở dòng Còn trống', () => {
  put({ assignments: [], trips: [], projects: [], duties: [] });
  const span = { start: '2026-12-28', end: '2027-01-03' }, free = () => document.querySelector('tr.free td button')!.textContent;
  const draw = show(<ByPerson span={span} open={() => {}} />), all = free();
  const id = db.people.find(p => p.dept === 'KT' && p.active)!.id, work = (kind: 'trong' | 'baocao') => [{ id: 'w', person: id, date: span.start, kind, project: '' }];
  put({ assignments: work('trong') });
  draw(<ByPerson span={span} open={() => {}} />);
  assert.equal(free(), all);
  put({ assignments: work('baocao') });
  draw(<ByPerson span={span} open={() => {}} />);
  assert.equal(Number(free()), Number(all) - 1);
});

test('Cơ cấu lịch: chuyến nhiều loại việc có màu riêng như trên Lịch, không trùng màu Khảo sát', () => {
  const who = db.people.find(x => x.dept === 'KT' && x.active)!.id, trip = (id: string, works: string[]) => ({ ...blankTrip(NOW, [who]), id, title: id, works, firm: true });
  put({ projects: [], assignments: [], duties: [], trips: [trip('t1', ['khaosat']), trip('t2', ['khaosat', 'hientruong'])] as unknown as Db['trips'] });
  show(<Overview />);
  const look = Object.fromEntries([...document.querySelectorAll('.mix-item')].map(x => [x.querySelector('.label')!.textContent, x.querySelector('i')!.className]));
  assert.deepEqual(look, { 'Khảo sát': 'mix-k-khaosat', 'Khảo sát + Hiện trường': 'mix-own w-many' });
});

test('mốc khảo sát tự thành lịch được tính ở Cơ cấu lịch và ở Phân công. Chuyến Sự kiện không bị gộp vào Hiện trường', () => {
  const p = { ...db.projects.find(x => L.isOpen(x) && x.tech)!, status: 'auto' as const, helpers: [], milestones: [{ key: 'khaosat', name: 'Khảo sát', plan: NOW, done: '' }] };
  const event = settingsOf(db).works.find(w => w.key === 'sukien') ?? { key: 'sukien', name: 'Sự kiện' };
  put({ projects: [p], assignments: [], duties: [], trips: [{ id: 't1', project: '', title: 'Hội thảo', place: '', works: [event.key], from: NOW, to: NOW, month: '', firm: true, people: [{ person: p.tech, role: '' }], note: '' }] as unknown as Db['trips'] });
  const draw = show(<Overview />), mix = [...document.querySelectorAll('.mix-item')].map(x => x.textContent);
  assert.isTrue(mix.some(x => x!.startsWith('Khảo sát')), mix.join());
  assert.isTrue(mix.some(x => x!.startsWith('Sự kiện')), mix.join());
  assert.isFalse(mix.some(x => x!.startsWith('Hiện trường')), mix.join());
  put({ trips: [] });
  draw(<AssignForm draft={{ people: [], from: NOW, to: NOW }} onClose={() => {}} />);
  const name = db.people.find(x => x.id === p.tech)!.name;
  assert.include([...document.querySelectorAll('fieldset label')].find(x => x.textContent!.startsWith(name))!.textContent, 'Đã có việc');
});

test('Báo trước: gõ số quá lớn thì giữ số cũ, không lưu phần gõ dở', () => {
  const user: User = { id: 'u', username: 'a@vi-du.vn', name: 'Lan', role: 'dieuphoi', person: 'kt1', mustChange: false }, kept = () => readPrefs(localStorage.getItem(prefsKey('u'))).days;
  show(<ReminderForm user={user} />);
  type(field('Báo trước'), '5');
  act(() => { field('Báo trước').blur(); });
  type(field('Báo trước'), '9');
  type(field('Báo trước'), '91');
  assert.equal(kept(), 5);
});

test('5 tuần tới: người có việc Di chuyển được tính là đi công tác, bấm vào ngày thì thấy đúng những người đó', () => {
  const [a, b] = db.people.filter(p => p.active), day = '2026-12-31', one = { ...db.assignments[0], date: day, project: db.projects[0].id };
  put({ trips: [], projects: db.projects.map(p => ({ ...p, milestones: [] })), assignments: [{ ...one, id: 'd1', person: a.id, kind: 'dichuyen' }, { ...one, id: 'd2', person: b.id, kind: 'baocao' }] as Db['assignments'] });
  show(<Overview />);
  const at = [...document.querySelectorAll<HTMLButtonElement>('.ahead-days button')].find(x => x.title.includes('31/12'))!;
  assert.include(at.title, '1 người đi công tác');
  click(at);
  const rows = [...document.querySelectorAll('.work-trip')];
  assert.equal(rows.length, 1);
  assert.include(rows[0].textContent, 'Di chuyển');
  assert.include(rows[0].textContent, a.short);
});
