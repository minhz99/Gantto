// @vitest-environment happy-dom
import { act, useEffect, useState } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { dayMenu, workMenu } from './actions';
import * as L from './logic';
import { undo, update, useStore } from './store';
import { store } from './personal';
import { MenuHost } from './menu';
import { settingsOf, skipped } from './settings';
import { blankTrip, visitsOf } from './trips';
import { button, click, field, focused, press, show, type } from './testui';
import type { Db } from './types';
import { findClient, saveClient } from './customers';
import { AssignForm } from './views/AssignForm';
import { Attendance } from './views/Attendance';
import { CustomerForm } from './views/Customers';
import { GroupsForm } from './views/GroupsForm';
import { PersonForm } from './views/People';
import { ProjectForm } from './views/ProjectForm';
import { openTrip } from './views/TripForm';
import { AddStep, AfterSigned, StepDates, StepForm } from './views/StepForm';

const NOW = '2026-12-30';
let db: Db;
const Peek = () => { const now = useStore().db; useEffect(() => { db = now; }, [now]); return null; };
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); show(<Peek />); });
afterEach(() => { vi.useRealTimers(); });

const asked = () => document.querySelector('dialog h2')?.textContent === 'Chưa lưu thay đổi';
/** Mốc chưa xong đầu tiên có ngày, trên một dự án đang mở. */
function someStep() {
  const p = db.projects.find(x => L.isOpen(x) && x.milestones.some(m => m.plan && !m.done))!, m = p.milestones.find(x => x.plan && !x.done)!;
  return { id: p.id, key: m.key, step: { ...m, state: 'todo' } as unknown as L.Step, now: () => db.projects.find(x => x.id === p.id)!.milestones.find(x => x.key === m.key)! };
}

test('mốc: chọn ngày trên lịch rồi đóng thì hỏi lại, chưa đổi gì thì đóng luôn', () => {
  const { id, step, now } = someStep(), before = now().plan, close = vi.fn();
  const draw = show(<StepForm project={id} step={step} onClose={close} />);
  click(button('Đóng'));
  assert.deepEqual([asked(), close.mock.calls.length], [false, 1]);
  draw(<StepForm key="2" project={id} step={step} onClose={close} />);
  const cal = document.querySelectorAll<HTMLButtonElement>('[aria-label="Chọn trên lịch"]')[1];
  click(cal);
  click(button('Tháng sau'));
  click(button('15'));
  click(button('Đóng'));
  assert.deepEqual([asked(), close.mock.calls.length], [true, 1]);
  click(button('Bỏ thay đổi'));
  assert.deepEqual([close.mock.calls.length, now().plan], [2, before], 'bỏ thì mốc giữ nguyên');
});

test('sau ngày ký: xoá hết ô để gõ số khác được, bỏ trống rồi rời ô thì hiện lại số cũ', () => {
  let due = '';
  function Due() { const [day, setDay] = useState('2026-03-08'); return <AfterSigned signed="2026-01-01" value={day} onChange={d => { due = d; setDay(d); }} />; }
  show(<Due />);
  const at = field('Số, tính từ ngày ký');
  assert.equal(at.value, '66');
  type(at, '6');
  type(at, '');
  assert.deepEqual([at.value, due], ['', '2026-01-07']);
  type(at, '9');
  type(at, '90');
  assert.deepEqual([at.value, due], ['90', '2026-04-01']);
  type(at, '');
  act(() => { at.focus(); at.blur(); });
  assert.deepEqual([at.value, due], ['90', '2026-04-01']);
});

test('mốc đã xong trễ: xoá trống Đến ngày rồi gõ lại thì ngày xong giữ nguyên, mốc xong đúng hẹn thì đi theo', () => {
  let step: L.Step;
  function Dates({ from }: { from: L.Step }) { const [m, setM] = useState(from); return <StepDates value={m} tick onChange={x => { step = x as L.Step; setM(step); }} />; }
  const m = { ...someStep().step, from: '', plan: '2026-12-15', done: '2026-12-16' }, draw = show(<Dates from={m} />);
  type(field('Đến ngày'), '');
  type(field('Đến ngày'), '14/12/2026');
  assert.deepEqual([step!.plan, step!.done], ['2026-12-14', '2026-12-16']);
  draw(<Dates key="2" from={{ ...m, done: '2026-12-15' }} />);
  type(field('Đến ngày'), '');
  type(field('Đến ngày'), '14/12/2026');
  assert.deepEqual([step!.plan, step!.done], ['2026-12-14', '2026-12-14']);
});

test('mốc: không ghi được ngày xong sau hôm nay, mốc đã lỡ ghi thì vẫn sửa được phần khác', () => {
  const { id, key, step, now } = someStep(), close = vi.fn();
  const draw = show(<StepForm project={id} step={step} onClose={close} />);
  click(field('Đã xong'));
  type(field('Ngày xong'), '01/01/2030');
  click(button('Lưu'));
  assert.deepEqual([field('Ngày xong').validationMessage, close.mock.calls.length, now().done], ['Không được sau 30/12/2026', 0, '']);
  type(field('Ngày xong'), '29/12/2026');
  click(button('Lưu'));
  assert.deepEqual([close.mock.calls.length, now().done], [1, '2026-12-29']);
  act(() => update(d => ({ ...d, projects: d.projects.map(p => (p.id === id ? { ...p, milestones: p.milestones.map(m => (m.key === key ? { ...m, done: '2027-02-01' } : m)) } : p)) })));
  draw(<StepForm key="2" project={id} step={step} onClose={close} />);
  assert.equal(field('Ngày xong').validationMessage, '');
  click(button('Lưu'));
  assert.equal(close.mock.calls.length, 2);
});

test('phân công: đổi ngày bằng lịch rồi đóng thì hỏi lại', () => {
  const close = vi.fn();
  show(<AssignForm draft={{ people: [], from: NOW, to: NOW }} onClose={close} />);
  click(document.querySelector<HTMLButtonElement>('[aria-label="Chọn trên lịch"]')!);
  click(button('31'));
  assert.equal(field('Từ ngày').value, '31/12/2026');
  press('Escape');
  assert.deepEqual([asked(), close.mock.calls.length], [true, 0]);
});

/** Các câu báo đang hiện trong biểu mẫu. */
const alerts = () => [...document.querySelectorAll('dialog [role=alert]')].map(x => x.textContent);
const choose = (el: HTMLElement, value: string) => act(() => { Object.assign(el, { value }); el.dispatchEvent(new Event('change', { bubbles: true })); });

test('phân công: còn thiếu thì bấm vẫn được, báo thiếu gì và đưa con trỏ tới ô đầu tiên còn thiếu', () => {
  const close = vi.fn(), before = db.assignments.length, p = db.projects.find(x => L.isOpen(x) && !db.assignments.some(a => a.date === NOW && a.project === x.id))!;
  show(<AssignForm draft={{ people: [], from: NOW, to: NOW }} onClose={close} />);
  assert.deepEqual(alerts(), [], 'chưa bấm thì chưa báo');
  click(button('Phân công'));
  assert.deepEqual(alerts(), ['Chưa chọn dự án.', 'Chưa chọn người tham gia.']);
  assert.deepEqual([document.activeElement === field('Dự án'), field('Dự án').getAttribute('aria-invalid')], [true, 'true']);
  choose(field('Dự án'), p.id);
  assert.deepEqual([alerts(), field('Dự án').getAttribute('aria-invalid')], [['Chưa chọn người tham gia.'], null]);
  click(button('Phân công'));
  const person = document.querySelector<HTMLInputElement>('dialog fieldset input')!;
  assert.strictEqual(document.activeElement, person);
  assert.deepEqual([close.mock.calls.length, db.assignments.length], [0, before], 'còn thiếu thì chưa ghi gì');
  click(person);
  click([...document.querySelectorAll<HTMLButtonElement>('dialog footer button.primary')][0]);
  assert.deepEqual([close.mock.calls.length, db.assignments.length, db.assignments.at(-1)!.project], [1, before + 1, p.id]);
});

test('phân công: toàn ngày nghỉ, đã có sẵn việc, hoặc quá 3 tháng thì nói rõ', () => {
  const s = settingsOf(db), all = L.range('2027-01-01', '2027-12-30'), off = all.find(d => skipped(s, d) && skipped(s, L.addDays(d, 1)))!, a = db.assignments.find(x => x.kind === 'hientruong' && !x.work && x.project && L.isOpen(db.projects.find(p => p.id === x.project)!))!;
  const close = vi.fn(), go = () => click(button('Phân công')), draw = show(<AssignForm draft={{ people: [a.person], from: off, to: L.addDays(off, 1), project: a.project }} onClose={close} />);
  go();
  assert.deepEqual([alerts(), document.activeElement?.closest('label')?.textContent?.startsWith('Tính cả')], [['Các ngày đã chọn đều là ngày nghỉ.'], true]);
  draw(<AssignForm key="2" draft={{ people: [a.person], from: a.date, to: a.date, project: a.project }} onClose={close} />);
  go();
  assert.deepEqual(alerts(), ['Người đã chọn đều có sẵn việc này trong các ngày đó.']);
  draw(<AssignForm key="3" draft={{ people: [a.person], from: NOW, to: L.addDays(NOW, 93), project: a.project }} onClose={close} />);
  go();
  assert.deepEqual([alerts(), field('Đến ngày').validationMessage], [['Mỗi lần chỉ xếp được tối đa 3 tháng.'], 'Không được sau 01/04/2027']);
  assert.equal(close.mock.calls.length, 0);
});

test('phân công: xoá một việc thì hỏi lại trước', async () => {
  const a = db.assignments[0], close = vi.fn(), left = () => db.assignments.some(x => x.id === a.id);
  show(<AssignForm draft={{ people: [a.person], from: a.date, to: a.date }} onClose={close} />);
  const first = (name: string) => [...document.querySelectorAll('button')].find(b => b.textContent === name)!;
  click(first('Xoá'));
  assert.deepEqual([left(), focused()], [true, 'Giữ lại']);
  const rest = document.querySelectorAll('dialog .list button.danger').length - 1;
  click(first('Xoá việc này'));
  await act(() => new Promise<void>(done => requestAnimationFrame(() => done())));
  assert.deepEqual([left(), rest, document.activeElement?.hasAttribute('data-first')], [false, 0, true], 'hết việc thì con trỏ vào ô đầu của biểu mẫu bên dưới');
});

test('thêm dự án: đổi khách hàng thì thông tin liên hệ theo khách mới, phần tự gõ vẫn giữ', () => {
  const [a, b] = db.projects, close = vi.fn(), pick = (name: string) => { click(document.querySelector<HTMLElement>('.pick-open')!); click([...document.querySelectorAll<HTMLElement>('.pick-one')].find(x => x.querySelector('span')!.textContent === name)!); };
  act(() => update(d => ({ ...d, customers: [{ id: 'moi', name: 'Khách chưa có dự án', short: '' }] })));
  show(<ProjectForm initial={L.blankProject()} onClose={close} />);
  const now = () => ['Ngành nghề', 'Địa chỉ', 'Người liên hệ', 'Số điện thoại'].map(k => (field(k) as HTMLInputElement).value), of = (p: typeof a) => [p.industry, p.address, p.contact, p.phone].map(x => x.replace(/\n+/g, ', '));
  const last = (p: typeof a) => findClient(db, p.company)!.projects[0];
  pick(a.company);
  assert.deepEqual(now(), of(last(a)));
  pick(b.company);
  assert.deepEqual(now(), of(last(b)));
  pick('Khách chưa có dự án');
  assert.deepEqual(now(), ['', '', '', '']);
  type(field('Địa chỉ'), 'Lô 5, KCN Mới');
  pick(a.company);
  assert.deepEqual(now(), of({ ...last(a), address: 'Lô 5, KCN Mới' }));
});

test('sửa dự án: tên chuyến chỉ đổi theo lần đổi tên khách của chính biểu mẫu này', () => {
  const trip = db.trips.find(t => db.projects.some(p => p.id === t.project && t.title.startsWith(p.company)))!, project = () => db.projects.find(p => p.id === trip.project)!;
  const title = () => db.trips.find(t => t.id === trip.id)!.title, old = project().company, longer = `${old} cơ sở 2`, rest = title().slice(old.length), close = vi.fn();
  let draw = show(<ProjectForm initial={project()} onClose={close} />);
  type(field('Ghi chú'), 'Gõ trong lúc máy khác đổi tên khách');
  act(() => update(d => ({ ...d, projects: d.projects.map(p => (p.company === old ? { ...p, company: longer } : p)), trips: d.trips.map(t => (t.id === trip.id ? { ...t, title: longer + rest } : t)) })));
  const trips = db.trips;
  click(button('Lưu'));
  assert.deepEqual([close.mock.calls.length, project().company, project().note], [1, longer, 'Gõ trong lúc máy khác đổi tên khách']);
  assert.deepEqual(db.trips, trips, 'nhân viên không được sửa chuyến, nên đụng tới chuyến là cả lần lưu bị từ chối');
  draw(null);

  act(() => update(d => ({ ...d, customers: [...d.customers, { id: 'khac', name: 'Khách khác', short: '' }] })));
  draw = show(<ProjectForm initial={project()} onClose={close} />);
  click(document.querySelector<HTMLElement>('.pick-open')!);
  click([...document.querySelectorAll<HTMLElement>('.pick-one')].find(x => x.querySelector('span')!.textContent === 'Khách khác')!);
  click(button('Lưu'));
  assert.deepEqual([close.mock.calls.length, project().company, title()], [2, 'Khách khác', `Khách khác${rest}`]);
  draw(null);
});

test('người đã nghỉ việc: xem được việc cũ, không có đường nào giao thêm việc', () => {
  const a = db.assignments.find(x => x.kind === 'hientruong')!, access = { edit: true, own: () => true } as unknown as Parameters<typeof dayMenu>[1], labels = () => dayMenu(db, access, db.people.find(p => p.id === a.person)!, a.date, []).flatMap(x => (x && x !== '-' ? [x.label] : []));
  const copy = () => workMenu(db, access, db.projects[0], a.date, [a]).some(x => x && x !== '-' && x.label.startsWith('Chép cả nhóm'));
  assert.ok(labels().includes('Phân công') && copy());
  act(() => update(d => ({ ...d, people: d.people.map(p => (p.id === a.person ? { ...p, active: false } : p)) })));
  assert.ok(!copy());
  assert.deepEqual(labels().filter(x => !/^(Mở|Xoá) /.test(x)), ['Xem ngày này']);
  const draw = show(<AssignForm draft={{ people: [a.person], from: a.date, to: a.date }} onClose={() => {}} />);
  assert.deepEqual([document.querySelectorAll('dialog form').length, document.querySelectorAll('dialog .list li').length > 0], [0, true]);
  const still = db.people.find(p => p.active && p.dept === 'KT')!;
  draw(<AssignForm key="2" draft={{ people: [a.person, still.id], from: NOW, to: NOW }} onClose={() => {}} />);
  assert.equal(document.querySelectorAll('dialog fieldset input:checked').length, 1, 'chỉ còn người đang làm được chọn');
});

test('chấm công: điền ngày trống thì báo đã điền bao nhiêu ngày, và hoàn tác được', () => {
  const said = () => useSaid.now, useSaid = { now: ['', ''] };
  const Said = () => { const { said: x, notice } = useStore(); useEffect(() => { useSaid.now = [x?.text ?? '', notice]; }); return null; };
  store('quan-ly-du-an/cham-cong', null);
  show(<Said />);
  show(<Attendance />);
  const days = () => new Set(db.duties.filter(d => d.place).map(d => d.person + d.date)).size, before = days();
  click(button('Chấm cho người khác'));
  click(button('Điền ngày trống theo lịch'));
  const n = days() - before;
  assert.ok(n > 0);
  assert.equal(said()[0], `Đã điền ${n} ngày công`);
  click(button('Điền ngày trống theo lịch'));
  assert.deepEqual([said()[1], days() - before], ['Không còn ngày trống nào để điền.', n]);
  act(() => undo());
  assert.equal(days(), before);
});

test('chấm công: đang lọc bộ phận và thứ thì chỉ điền ngày trống đang hiện trong bảng', () => {
  store('quan-ly-du-an/cham-cong', null);
  show(<Attendance />);
  act(() => update(d => ({ ...d, duties: [] })));
  choose(field('Lọc bộ phận'), 'KD');
  choose(field('Lọc ngày'), '3');
  click(button('Chấm cho người khác'));
  click(button('Điền ngày trống theo lịch'));
  const of = (id: string) => db.people.find(p => p.id === id)!;
  assert.deepEqual([...new Set(db.duties.map(d => of(d.person).dept))], ['KD']);
  assert.deepEqual([...new Set(db.duties.map(d => L.weekday(d.date)))], [3]);
  act(() => undo());
  assert.equal(db.duties.length, 0);
  choose(field('Lọc bộ phận'), ''); choose(field('Lọc ngày'), '');
  click(button('Điền ngày trống theo lịch'));
  assert.ok(new Set(db.duties.map(d => of(d.person).dept)).size > 1);
});

test('chấm công theo nơi: nơi không có ai xuống dưới cùng, sau cả Chưa chấm', () => {
  store('quan-ly-du-an/cham-cong', 'noi');
  const before = db.duties, [p] = db.people;
  act(() => update(d => ({ ...d, duties: [{ id: 'd-noi', person: p.id, date: NOW, shift: 'S', place: 'CT' }] })));
  show(<Attendance />);
  const lines = [...document.querySelectorAll('.places tbody tr')].map(r => ({ name: r.querySelector('th')!.textContent, empty: !r.querySelector('li') }));
  assert.equal(lines[0].name, 'Công tác');
  assert.isTrue(lines.some(l => l.empty));
  assert.deepEqual(lines.map(l => l.empty), lines.map(l => l.empty).sort((a, b) => Number(a) - Number(b)));
  act(() => update(d => ({ ...d, duties: before })));
  store('quan-ly-du-an/cham-cong', null);
});

test('chấm công: người vừa thêm thì không điền những ngày trước đó, và nói ra', () => {
  let text = ['', ''];
  const Said = () => { const { said: x, notice } = useStore(); useEffect(() => { text = [x?.text ?? '', notice]; }); return null; };
  const add = (i: number, name: string) => update(d => ({ ...d, people: [...d.people, { ...d.people[0], id: `n${(Date.now() + i).toString(36)}abcdefgh`, name, short: name, active: true }] }));
  const fresh = () => db.duties.filter(d => db.people.slice(-1)[0].id === d.person).map(d => d.date);
  store('quan-ly-du-an/cham-cong', null);
  show(<Said />);
  act(() => add(0, 'Đỗ Văn Mới'));
  show(<Attendance />);
  click(button('Chấm cho người khác'));
  click(button('Điền ngày trống theo lịch'));
  assert.match(text[0], /^Đã điền \d+ ngày công, không tính những ngày trước khi thêm Đỗ Văn Mới vào Nhân sự$/);
  assert.deepEqual([...new Set(fresh())], [NOW]);
  click(button('Điền ngày trống theo lịch'));
  assert.equal(text[1], 'Không còn ngày trống nào để điền, không tính những ngày trước khi thêm Đỗ Văn Mới vào Nhân sự.');
  act(() => { add(1, 'Vũ Thị Hai'); });
  click(button('Điền ngày trống theo lịch'));
  assert.equal(text[0], 'Đã điền 1 ngày công, không tính những ngày trước khi thêm 2 người vào Nhân sự');
});

test('nhóm người xem: xoá một nhóm rồi đóng thì hỏi lại, và chưa mất nhóm nào', () => {
  const close = vi.fn();
  update(d => ({ ...d, groups: [{ id: 'g1', name: 'Tổ 1', members: [] }, { id: 'g2', name: 'Tổ 2', members: [] }] }));
  show(<Peek />);
  show(<GroupsForm picked={[]} onClose={close} />);
  click([...document.querySelectorAll('button')].filter(b => b.textContent === 'Xoá')[0]);
  click(button('Đóng'));
  assert.deepEqual([asked(), close.mock.calls.length, db.groups.length], [true, 0, 2]);
});

test('nhóm người xem: sửa nhóm có sẵn thì lưu được, nhóm trống tự thêm chỉ bắt đặt tên khi dùng tới', () => {
  const close = vi.fn(), names = () => [...document.querySelectorAll<HTMLInputElement>('dialog .ms > li > label input')], form = () => document.querySelector('form')!;
  update(d => ({ ...d, groups: [{ id: 'g1', name: 'Tổ 1', members: [] }] }));
  show(<Peek />);
  show(<GroupsForm picked={[db.people[0].id]} onClose={close} />);
  assert.isFalse(form().checkValidity(), 'chưa sửa gì thì bấm Lưu là muốn đặt tên nhóm mới');
  type(names()[0], 'Tổ một');
  assert.isTrue(form().checkValidity());
  act(() => form().requestSubmit());
  assert.deepEqual([db.groups.map(g => g.name), close.mock.calls.length], [['Tổ một'], 1]);
});

test('ô tên chỉ gõ dấu cách thì bị chặn như ô trống, không im lặng khi bấm Lưu', () => {
  const p = someStep(), project = db.projects.find(x => x.id === p.id)!;
  for (const [ui, name] of [
    [<CustomerForm key="a" initial={{ id: '', name: '', short: '', projects: [] }} onClose={() => {}} />, 'Tên công ty'],
    [<PersonForm key="b" initial={{ ...db.people[0], id: '', name: '' }} onClose={() => {}} />, 'Họ tên'],
    [<AddStep key="c" project={p.id} day={NOW} onClose={() => {}} />, 'Tên mốc'],
    [<ProjectForm key="d" initial={{ ...project, products: [{ id: 'x', name: '', deadline: '', copies: 0 }] }} onClose={() => {}} />, 'Tên sản phẩm'],
  ] as const) {
    show(ui);
    for (const [typed, ok] of [['   ', false], [' Bình Minh ', true]] as const) {
      type(field(name), typed);
      assert.equal(field(name).checkValidity(), ok, `${name}: "${typed}"`);
    }
  }
});

test('sửa năm của Từ ngày trước rồi mới sửa ngày, tháng: Đến ngày không nhảy theo ngày giữa chừng', () => {
  let step = { key: 'a', name: 'Viết báo cáo', from: '2026-12-25', plan: '2027-01-07', done: '' } as unknown as L.Step;
  function Dates() { const [m, setM] = useState(step); return <StepDates value={m} tick onChange={x => { step = x as L.Step; setM(step); }} />; }
  show(<Dates />);
  type(field('Từ ngày'), '25/12/2027');
  assert.equal(step.plan, '2027-12-25');
  type(field('Từ ngày'), '03/01/2027');
  assert.deepEqual([step.from, step.plan], ['2027-01-03', '2027-01-07']);
  type(field('Đến ngày'), '09/01/2027');
  type(field('Từ ngày'), '12/01/2027');
  assert.equal(step.plan, '2027-01-12', 'vượt qua thì vẫn đẩy');
  type(field('Từ ngày'), '08/01/2027');
  assert.equal(step.plan, '2027-01-09');
});

test('mốc nhiều ngày: xoá trống Từ ngày thì ô để trống cho gõ lại, Đến ngày giữ nguyên', () => {
  let step = { key: 'a', name: 'Viết báo cáo', from: '2026-12-16', plan: '2026-12-29', done: '' } as unknown as L.Step;
  function Dates() { const [m, setM] = useState(step); return <StepDates value={m} tick onChange={x => { step = x as L.Step; setM(step); }} />; }
  const draw = show(<Dates />);
  type(field('Từ ngày'), '');
  assert.deepEqual([field('Từ ngày').value, field('Đến ngày').value], ['', '29/12/2026']);
  type(field('Đến ngày'), '30/12/2026');
  assert.equal(field('Từ ngày').value, '');
  type(field('Từ ngày'), '20/12/2026');
  assert.deepEqual([step.from, step.plan], ['2026-12-20', '2026-12-30']);
  step = { ...step, from: '', plan: '' };
  draw(<Dates key="2" />);
  type(field('Đến ngày'), '30/12/2026');
  assert.equal(field('Từ ngày').value, '30/12/2026', 'chưa đụng tới Từ ngày thì vẫn theo Đến ngày');
});

test('chuyến: sửa năm của Từ ngày trước thì Đến ngày cũng không nhảy theo', () => {
  show(<MenuHost />);
  act(() => openTrip({ ...blankTrip('2026-12-25'), to: '2027-01-07', title: 'Đi Vinh' }));
  type(field('Từ ngày'), '25/12/2027');
  type(field('Từ ngày'), '03/01/2027');
  assert.equal(field('Đến ngày').value, '07/01/2027');
});

test('sửa tên khách: nơi khác bỏ dự án cùng khách chỉ khác cách viết thì vẫn lưu được', () => {
  const close = vi.fn(), [p, q] = db.projects, OLD = 'Kính Pha Lê';
  act(() => update(d => ({ ...d, customers: [], projects: d.projects.map(x => x.id === p.id ? { ...x, company: OLD } : x.id === q.id ? { ...x, company: 'KÍNH PHA LÊ' } : x) })));
  const initial = findClient(db, OLD)!;
  show(<CustomerForm initial={initial} onClose={close} />);
  type(field('Tên công ty'), 'Mới');
  act(() => update(d => ({ ...d, projects: d.projects.filter(x => x.id !== p.id) })));
  click(button('Lưu'));
  assert.deepEqual([db.projects.find(x => x.id === q.id)?.company, db.customers.map(x => x.name), close.mock.calls.length], ['Mới', ['Mới'], 1]);
  assert.notMatch(document.querySelector('[role=alert]')?.textContent ?? '', /Người khác vừa sửa/);
});

test('sửa tên khách: nơi khác đổi sang đúng tên vừa gõ thì đóng hộp thay vì gộp', () => {
  const [p, q] = db.projects, OLD = 'Kính Pha Lê', mine = () => db.projects.filter(x => x.id === p.id || x.id === q.id).map(x => x.company);
  for (const typed of ['Mới', OLD]) { // không gõ gì mà nơi khác bấm Lưu thì khách cũng có dòng riêng
    const close = vi.fn();
    act(() => update(d => ({ ...d, customers: [], projects: d.projects.map(x => (x.id === p.id || x.id === q.id ? { ...x, company: OLD } : x)) })));
    const initial = findClient(db, OLD)!, draw = show(<CustomerForm initial={initial} onClose={close} />);
    type(field('Tên công ty'), typed);
    act(() => update(d => saveClient(d, initial, typed, '', () => 'noi-khac')));
    click(button('Gộp vào khách hàng này'));
    assert.deepEqual([mine(), db.customers.map(x => x.name), close.mock.calls.length], [[typed, typed], [typed], 1]);
    draw(null);
  }
});

test('khách chỉ có tên trong dự án: sửa riêng chữ hoa vẫn được lưu', () => {
  const [p] = db.projects;
  act(() => update(d => ({ ...d, customers: [], projects: d.projects.map(x => (x.id === p.id ? { ...x, company: 'Kính pha lê' } : x)) })));
  show(<CustomerForm initial={findClient(db, 'Kính pha lê')!} onClose={() => {}} />);
  type(field('Tên công ty'), 'Kính Pha Lê');
  click(button('Lưu'));
  assert.equal(db.projects.find(x => x.id === p.id)!.company, 'Kính Pha Lê');
});

test('sửa khách hàng chỉ mới có tên trong dự án: máy khác vừa đổi tên thì báo, không đè và không sinh thêm khách', () => {
  const close = vi.fn(), [p, q, r] = db.projects, OLD = 'Kính Pha Lê', seen = () => [db.projects.slice(0, 3).map(x => x.company), db.customers.map(c => c.name), db.trips.map(t => t.title)];
  const trip = { id: 't1', project: p.id, survey: false, step: '', title: OLD, place: '', from: NOW, to: NOW, month: '', firm: true, people: [], works: [], gear: [] };
  const set = (...names: string[]) => act(() => update(d => ({ ...d, trips: [{ ...trip, title: names[0] }], customers: [{ id: 'kh9', name: 'Bê tông Sông Lam', short: '' }, ...(names[0] === OLD ? [] : [{ id: 'kh8', name: names[0], short: '' }])], projects: [p, q, r].map((x, i) => ({ ...x, company: names[i] })) })));
  /** Mở hộp Sửa, gõ tên mới, nơi khác đổi dữ liệu rồi mới bấm nút. */
  const run = (name: string, meanwhile: () => void, press: string) => {
    document.body.replaceChildren();
    set(OLD, OLD, 'Khách khác');
    show(<CustomerForm initial={findClient(db, OLD)!} onClose={close} />);
    type(field('Tên công ty'), name);
    meanwhile();
    const was = seen();
    click(button(press));
    return was;
  };
  for (const [name, press] of [['Pha Lê Miền Bắc', 'Lưu'], ['Bê tông Sông Lam', 'Gộp vào khách hàng này']]) {
    const was = run(name, () => set('Pha Lê HN', 'Pha Lê HN', 'Khách khác'), press);
    assert.deepEqual([seen(), close.mock.calls.length, field('Tên công ty').value], [was, 0, name], press);
    assert.match([...document.querySelectorAll('dialog [role=alert]')].map(x => x.textContent).join(), /Người khác vừa sửa/);
  }
  run('Pha Lê Miền Bắc', () => set(OLD, 'Khách khác', 'Khách khác'), 'Lưu');
  assert.deepEqual([seen(), close.mock.calls.length], [[['Pha Lê Miền Bắc', 'Khách khác', 'Khách khác'], ['Bê tông Sông Lam', 'Pha Lê Miền Bắc'], ['Pha Lê Miền Bắc']], 1], 'một dự án chuyển sang khách khác thì phần còn lại vẫn đổi tên');
});

test('sửa khách hàng: máy khác vừa đổi ô kia thì giữ cả hai, cùng đổi một ô thì báo, khách bị xoá thì không mất phần đang gõ', () => {
  const close = vi.fn(), first = { id: 'kh1', name: 'Công ty An Phú', short: 'An Phú' };
  const other = (list: Db['customers']) => act(() => update(d => ({ ...d, customers: list }))), now = () => db.customers.map(c => [c.name, c.short]);
  const open = () => { document.body.replaceChildren(); show(<CustomerForm initial={{ ...first, projects: [] }} onClose={close} />); };
  other([first]);
  open();
  type(field('Tên gọi'), 'AP');
  other([{ ...first, name: 'Công ty TNHH An Phú' }]);
  click(button('Lưu'));
  assert.deepEqual([now(), close.mock.calls.length], [[['Công ty TNHH An Phú', 'AP']], 1]);
  for (const list of [[{ ...first, short: 'APG' }], []]) {
    other([first]);
    open();
    type(field('Tên gọi'), 'AP');
    other(list);
    click(button('Lưu'));
    assert.deepEqual([now(), close.mock.calls.length, field('Tên gọi').value], [list.map(c => [c.name, c.short]), 1, 'AP']);
    assert.match(document.querySelector('dialog [role=alert]')!.textContent!, list.length ? /Người khác vừa sửa đúng phần này/ : /Người khác vừa xoá mục này/);
  }
});

test('chuyến của mốc đã xong thì không có nút Xoá, vì xoá rồi lịch vẫn dựng lại chuyến đó', () => {
  const [p, q] = db.projects.filter(x => L.isOpen(x)), day = '2026-12-22', done = { key: 'khaosat', name: 'Khảo sát', plan: day, done: day }, open = { ...done, done: '' };
  const own = (id: string, project: string) => ({ id, project, survey: true, step: '', title: `Chuyến ${id}`, place: 'Vinh', from: day, to: day, month: '', firm: true, people: [{ person: q.tech, role: 'Trưởng nhóm' }], works: ['khaosat'], gear: [] });
  /** Mở chuyến của dự án `p`, trả về có nút Xoá hay không. `moved`: máy khác sửa mốc lúc hộp đang mở. */
  const canDelete = (step: typeof done, trips: ReturnType<typeof own>[], at = 0, moved?: typeof done) => {
    act(() => update(d => ({ ...d, assignments: [], trips, projects: d.projects.map(x => (x.id === p.id ? { ...x, status: 'auto', milestones: [step] } : { ...x, milestones: [] })) })));
    const host = show(<MenuHost />);
    act(() => openTrip(visitsOf(db).filter(v => v.project === (trips[at]?.project ?? p.id))[at]));
    if (moved) act(() => update(d => ({ ...d, projects: d.projects.map(x => (x.id === p.id ? { ...x, milestones: [moved] } : x)) })));
    const has = [...document.querySelectorAll('dialog footer button')].map(b => b.textContent).includes('Xoá');
    click(button('Đóng'));
    host(null);
    return has;
  };
  assert.deepEqual([canDelete(done, []), canDelete(open, [])], [false, true], 'chuyến suy ra từ mốc');
  assert.deepEqual([canDelete(done, [own('a', p.id)]), canDelete(open, [own('a', p.id)])], [false, true], 'chuyến đã nhập, gắn với mốc');
  const loose = { ...own('a', p.id), survey: false }, later = { ...done, plan: '2026-12-23', done: '2026-12-23' };
  assert.deepEqual([canDelete(done, [loose]), canDelete(later, [loose])], [false, true], 'chuyến khảo sát không gắn mốc, trùng ngày và khác ngày');
  assert.deepEqual([canDelete(done, [], 0, later), canDelete(open, [own('a', p.id)], 0, later)], [false, false], 'máy khác vừa đổi ngày xong, vừa tích xong');
  assert.isTrue(canDelete(done, [own('a', p.id), own('b', p.id)], 1), 'mốc còn chuyến khác giữ thì xoá là mất hẳn');
});

test('dự án: bấm Lưu mà còn sai thì cuộn tới câu báo, không để khuất trong thẻ dài', () => {
  const seen: (string | null)[] = [], scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) { seen.push(this.textContent); });
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  const draw = show(<ProjectForm initial={L.newProject(settingsOf(db), NOW)} onClose={() => {}} />);
  const save = () => { click(button('Lưu')); act(() => { vi.runAllTimers(); }); };
  save();
  assert.deepEqual(seen, ['Chưa chọn khách hàng.']);
  seen.length = 0;
  const p = db.projects.find(x => x.signed && x.deadline && !x.products.length)!;
  draw(<ProjectForm key="2" initial={p} onClose={() => {}} />);
  type(field('Ngày ký hợp đồng'), '01/01/2040');
  save();
  assert.deepEqual(seen, ['Thời hạn đang sớm hơn ngày ký.']);
  vi.useRealTimers();
  scroll.mockRestore();
});

test('nhóm trùng tên: câu báo nằm cạnh nút Lưu đang khoá, không khuất cuối danh sách dài', () => {
  show(<GroupsForm picked={[]} onClose={() => {}} />);
  type(field('Tên nhóm'), 'Ban giám đốc');
  click(button('Thêm nhóm'));
  type([...document.querySelectorAll<HTMLInputElement>('dialog li input')].at(-1)!, 'ban giám đốc');
  assert.deepEqual([button('Lưu').disabled, document.querySelector('dialog footer [role=alert]')?.textContent], [true, 'Đã có nhóm ban giám đốc.']);
});

test('dự án: thêm khách hàng ngay trong ô chọn, lưu xong con trỏ về ô Khách hàng', () => {
  show(<ProjectForm initial={L.newProject(settingsOf(db), NOW)} onClose={() => {}} />);
  click(button('Chọn khách hàng'));
  type(document.querySelector<HTMLInputElement>('[aria-label="Tìm khách hàng"]')!, 'Khách mới tinh');
  act(() => button('Thêm khách hàng “Khách mới tinh”').focus());
  click(button('Thêm khách hàng “Khách mới tinh”'));
  click([...document.querySelectorAll<HTMLButtonElement>('dialog footer button.primary')].at(-1)!);
  assert.deepEqual([document.querySelectorAll('dialog').length, document.activeElement?.getAttribute('aria-label')], [1, 'Khách hàng: Khách mới tinh']);
});

test('gõ nhầm năm của thời hạn thì báo ở đúng ô ngày, không báo ở ô Sau ngày ký', () => {
  const p = db.projects.find(x => x.signed && x.deadline && !x.products.length)!, due = (at: string) => [...document.querySelectorAll<HTMLInputElement>('.due-pair input')].filter(x => x.validationMessage).map(x => x.closest('.field')!.textContent!.slice(0, at.length));
  show(<ProjectForm initial={{ ...p, signed: '2026-10-28' }} onClose={() => {}} />);
  type(document.querySelector<HTMLInputElement>('.due-pair input')!, '01/01/2927');
  assert.equal(due('Thời hạn')[0], 'Thời hạn');
  type(document.querySelector<HTMLInputElement>('.due-pair input')!, '01/01/2029');
  assert.deepEqual(due('Thời hạn'), []);
});

test('tên dán từ nơi khác: tên gọi trên lịch vẫn là chữ cuối, dự án có dấu cách lạ trong tên vẫn xoá được', () => {
  show(<PersonForm initial={{ id: '', name: '', short: '', dept: 'KT', team: '', active: true }} onClose={() => {}} />);
  type(field('Họ tên'), 'Ngô\u00a0Văn\u00a0Tổ\u200b'.normalize('NFD'));
  click(button('Lưu'));
  const { name, short } = db.people.at(-1)!;
  assert.deepEqual([name, short], ['Ngô Văn Tổ', 'Tổ']);
  document.body.replaceChildren();
  show(<ProjectForm initial={{ ...db.projects[0], company: 'Nhà máy\u00a0Dệt  Sông' }} onClose={() => {}} />);
  type(field('Tên dự án'), 'Nhà máy Dệt Sông');
  assert.isFalse([...document.querySelectorAll<HTMLButtonElement>('.danger-body .danger')].at(-1)!.disabled);
});
