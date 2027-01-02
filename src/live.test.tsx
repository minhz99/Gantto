// @vitest-environment happy-dom
// Đang mở hộp hoặc đang kéo mà nơi khác sửa, xoá đúng mục đó.
import { act, useEffect, useState } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { ready } from './company';
import { clientOf } from './customers';
import { draftFor, keepDraft } from './draft';
import * as L from './logic';
import { MenuHost } from './menu';
import { makeSeed } from './seed';
import { HOLIDAYS, settingsOf } from './settings';
import { replaceAll, update, useStore } from './store';
import { button, click, field, show, type } from './testui';
import { blankTrip, freeSteps } from './trips';
import type { Db, Milestone, Project, Settings, Trip } from './types';
import { AssignForm } from './views/AssignForm';
import { ClientDialog, CustomerForm, Customers } from './views/Customers';
import { DataList } from './views/DataList';
import { GroupsForm } from './views/GroupsForm';
import { PersonForm } from './views/People';
import { ProjectForm } from './views/ProjectForm';
import { AddStep, StepDates, StepForm } from './views/StepForm';
import { openTrip } from './views/TripForm';
import { TripCalendar, TripList } from './views/TripViews';

const NOW = '2026-12-30';
let db: Db;
const Peek = () => { const now = useStore(); useEffect(() => { db = now.db; }, [now]); return null; };
/** Thay đổi tới từ máy khác. */
const other = (change: (d: Db) => Partial<Db>) => act(() => update(d => ({ ...d, ...change(d) })));
const text = () => document.body.textContent!;
const alerts = () => [...document.querySelectorAll('[role=alert]')].map(x => x.textContent);
const submit = () => act(() => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
const frame = () => act(() => new Promise<void>(done => { requestAnimationFrame(() => done()); }));
const project = (part: Partial<Project> = {}): Project => ({ ...L.blankProject(), id: 'p', company: 'Dệt Sông Xanh', ...part });
const step = (key: string, name: string, plan: string, more: Partial<Milestone> = {}): Milestone => ({ key, name, plan, done: '', ...more });
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] });
  localStorage.clear();
  act(() => replaceAll(makeSeed(NOW)));
  show(<><Peek /><MenuHost /></>);
});
afterEach(() => { vi.useRealTimers(); keepDraft(null); });

/** Kéo bằng chuột từ một chỗ tới ô có `data-day`. `during` là việc xảy ra lúc đang giữ chuột. */
function drag(el: HTMLElement, from: HTMLElement, to: HTMLElement, during: () => void = () => {}) {
  const fire = (name: string, at: EventTarget, x: number) => act(() => { at.dispatchEvent(Object.assign(new MouseEvent(name, { bubbles: true, clientX: x, clientY: 300, button: 0 }), { pointerType: 'mouse' })); });
  document.elementsFromPoint = x => [x < 50 ? from : to];
  fire('pointerdown', el, 0);
  fire('pointermove', window, 100);
  during();
  fire('pointerup', window, 100);
}
const trip = (part: Partial<Trip>): Trip => { const { source: _, rows: __, ...t } = blankTrip('2027-01-05'); return { ...t, id: 't', title: 'Chuyến thử', ...part }; };
const day = (d: string) => document.querySelector<HTMLElement>(`[data-day="${d}"]`)!;

test('Lịch: đang kéo chuyến mà máy khác đổi nơi đến thì giữ phần đó, máy khác xoá thì không dựng lại', () => {
  other(() => ({ trips: [trip({ place: 'Hà Nội' })] }));
  show(<TripCalendar span={{ start: '2027-01-04', end: '2027-01-17' }} find="Chuyến thử" />);
  const chip = () => document.querySelector<HTMLElement>('[data-trip="t"]')!;
  drag(chip(), day('2027-01-05'), day('2027-01-07'), () => other(d => ({ trips: d.trips.map(t => ({ ...t, place: 'Huế' })) })));
  assert.deepEqual(db.trips.map(t => [t.from, t.place]), [['2027-01-07', 'Huế']]);
  drag(chip(), day('2027-01-07'), day('2027-01-08'), () => other(() => ({ trips: [] })));
  assert.deepEqual(db.trips, []);
});

test('Danh sách: thả sang nhóm khác cũng lấy bản mới nhất, chuyến chưa có ngày thì mở ra với Kế hoạch chính thức đã tick', () => {
  other(() => ({ trips: [trip({ place: 'Hà Nội' }), trip({ id: 'm', title: 'Chỉ có tháng', from: '', to: '', month: '2027-02' })] }));
  show(<TripList find="" />);
  const row = (id: string) => document.querySelector<HTMLElement>(`[data-trip="${id}"]`) ?? [...document.querySelectorAll<HTMLElement>('.trip-list li, .trip-list [role=button]')].find(x => x.textContent!.includes(id === 't' ? 'Chuyến thử' : 'Chỉ có tháng'))!;
  drag(row('t'), day('plan'), day('firm'), () => other(d => ({ trips: d.trips.map(t => (t.id === 't' ? { ...t, place: 'Huế' } : t)) })));
  assert.deepEqual([db.trips[0].firm, db.trips[0].place], [true, 'Huế']);
  drag(row('m'), day('plan'), day('firm'));
  const box = (name: string) => [...document.querySelectorAll('dialog label')].find(l => l.textContent === name)!.querySelector('input')!;
  click(box('Chưa có ngày'));
  assert.isTrue(box('Kế hoạch chính thức').checked);
  submit();
  assert.deepEqual([db.trips[1].from !== '', db.trips[1].firm], [true, true]);
});

test('thêm chuyến: mốc đầu đã có ngày thì vẫn thấy mốc còn trống cùng loại', () => {
  const p = project({ products: [{ id: 'a', name: 'A', deadline: '', note: '' }, { id: 'b', name: 'B', deadline: '', note: '' }] as unknown as Project['products'],
    milestones: [step('khaosat@a', 'Khảo sát', '2027-01-05', { product: 'a' }), step('khaosat@b', 'Khảo sát', '', { product: 'b' })] });
  assert.deepEqual(freeSteps({ ...db, projects: [p], trips: [], assignments: [] }, 'p', '').filter(x => x.key === 'khaosat').map(x => x.open), [true]);
});

test('ngày khảo sát vẫn là ngày công tác khi hôm đó có chuyến gắn với mốc khác', () => {
  const p = project({ tech: 'kt2', milestones: [step('khaosat', 'Khảo sát', '2026-12-30', { from: '2026-12-28' }), step('guibc', 'Gửi BC', '2026-12-29')] });
  const at: Trip = trip({ project: 'p', step: 'guibc', from: '2026-12-29', to: '2026-12-29', works: ['khaosat'], people: [{ person: 'kt2', role: '' }] });
  const days = (trips: Trip[]) => { const d: Db = { ...db, projects: [p], trips, assignments: [] }, all = L.withTrips(d).assignments; return L.surveyWork(d.projects, all, d.trips, '2026-12-01', '2027-01-31', settingsOf(d)).filter(a => a.kind === 'khaosat').map(a => a.date).sort(); };
  assert.include(days([]), '2026-12-29');
  assert.deepEqual(days([at]), days([]));
});

test('mốc một ngày: sửa Đến ngày sang sau thì Từ ngày ở lại', () => {
  let now = step('bc', 'Gửi BC', '2027-01-09');
  const One = () => { const [m, setM] = useState(now); useEffect(() => { now = m; }); return <StepDates value={m} tick onChange={setM} />; };
  show(<One />);
  type(field('Đến ngày'), '20/01/2027');
  act(() => { field('Đến ngày').blur(); });
  assert.deepEqual([now.from, now.plan], ['2027-01-09', '2027-01-20']);
});

test('mục đang mở bị nơi khác xoá: hộp nói là đã xoá, không bảo đóng rồi mở lại', () => {
  const GONE = 'Người khác vừa xoá mục này.', p = db.projects.find(x => x.milestones.some(m => !m.done && m.plan))!, m = p.milestones.find(x => !x.done && x.plan)!;
  const draw = show(<StepForm project={p.id} step={{ ...m, state: 'later' } as unknown as L.Step} onClose={() => {}} />);
  assert.notInclude(alerts(), GONE);
  other(d => ({ projects: d.projects.filter(x => x.id !== p.id) }));
  assert.include(alerts(), GONE);
  const q = db.projects[0];
  draw(<ProjectForm key="2" initial={q} onClose={() => {}} />);
  other(d => ({ projects: d.projects.filter(x => x.id !== q.id) }));
  assert.include(alerts(), GONE);
  const who = db.people[0];
  draw(<PersonForm key="3" initial={who} onClose={() => {}} />);
  other(d => ({ people: d.people.filter(x => x.id !== who.id) }));
  assert.include(alerts(), GONE);
});

test('sửa chuyến: bấm Lưu mà không lưu được thì cuộn tới câu báo, không để khuất dưới hộp', () => {
  const seen: (string | null)[] = [], scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) { seen.push(this.textContent); });
  other(() => ({ trips: [trip({ place: 'Hà Nội' })] }));
  act(() => openTrip({ ...trip({ place: 'Hà Nội' }), source: 'trip', rows: [] }));
  type(field('Nơi đến'), 'Huế');
  other(d => ({ trips: d.trips.map(t => ({ ...t, place: 'Vinh' })) }));
  assert.deepEqual(seen, []);
  submit();
  assert.match(seen.join(), /^Người khác vừa sửa đúng phần này/);
  seen.length = 0;
  act(() => openTrip(blankTrip('2027-01-05')));
  type(field('Tên chuyến'), 'Dài');
  type(field('Đến ngày'), '01/12/2027');
  submit();
  assert.deepEqual(seen, ['Mỗi chuyến dài tối đa 3 tháng.']);
  scroll.mockRestore();
});

test('mốc đang sửa bị nơi khác xoá, dự án vẫn còn: hộp nói là đã xoá', () => {
  const p = db.projects.find(x => x.milestones.some(m => !m.done && m.plan))!, m = p.milestones.find(x => !x.done && x.plan)!;
  let closed = false;
  show(<StepForm project={p.id} step={{ ...m, state: 'later' } as unknown as L.Step} onClose={() => { closed = true; }} />);
  other(d => ({ projects: d.projects.map(x => (x.id === p.id ? { ...x, milestones: x.milestones.filter(y => y.key !== m.key) } : x)) }));
  assert.include(alerts(), 'Người khác vừa xoá mục này.');
  submit();
  assert.include(alerts(), 'Người khác vừa xoá mục này.');
  assert.isFalse(closed);
});

test('thêm mốc: dự án vừa bị nơi khác xoá thì báo, không đóng như đã lưu', () => {
  const p = db.projects[0];
  let closed = false;
  show(<AddStep project={p.id} day="2027-01-09" onClose={() => { closed = true; }} />);
  type(field('Tên mốc'), 'Bàn giao');
  other(d => ({ projects: d.projects.filter(x => x.id !== p.id) }));
  assert.include(alerts(), 'Người khác vừa xoá mục này.');
  submit();
  assert.isFalse(closed);
});

test('phân công: dự án đang chọn bị xoá thì báo chưa chọn dự án, không gửi việc của dự án đã mất', () => {
  const p = db.projects.find(L.isOpen)!;
  show(<AssignForm draft={{ people: ['kt2'], from: '2027-01-05', to: '2027-01-05', project: p.id }} onClose={() => {}} />);
  other(d => ({ projects: d.projects.filter(x => x.id !== p.id), assignments: [], trips: [] }));
  submit();
  assert.deepEqual(db.assignments, []);
  assert.ok(document.querySelector('form'));
});

test('phân công: bấm Thêm chuyến thì chuyến mang theo dự án đang chọn', () => {
  const p = db.projects.find(L.isOpen)!;
  const draw = show(<AssignForm draft={{ people: ['kt2'], from: '2027-01-05', to: '2027-01-06', project: p.id }} onClose={() => {}} />);
  click(button('Thêm chuyến'));
  draw(null);
  assert.deepEqual([field('Dự án').value, field('Tên chuyến').value], [p.id, p.company]);
});

test('nhân sự: thêm người trùng tên thì nhắc, sửa họ tên thì tên gọi tự đặt đổi theo, tên gọi tự gõ thì giữ', () => {
  const blank = { ...db.people[0], id: '', name: '', short: '' }, had = db.people[1];
  const draw = show(<PersonForm initial={blank} onClose={() => {}} />);
  type(field('Họ tên'), had.name.toUpperCase());
  assert.match(text(), /Nhân sự đã có người tên/);
  for (const [short, want] of [['Tuan', 'Tuấn'], ['Anh Tư', 'Anh Tư']]) {
    const who = { ...db.people[0], id: 'moi', name: 'Nguyen Van Tuan', short };
    other(d => ({ people: [...d.people.filter(x => x.id !== 'moi'), who] }));
    draw(<PersonForm key={short} initial={who} onClose={() => {}} />);
    type(field('Họ tên'), 'Nguyễn Văn Tuấn');
    submit();
    assert.equal(db.people.find(x => x.id === 'moi')!.short, want);
  }
});

test('hộp xem khách hàng: nơi khác đổi tên khách thì các dự án vẫn còn đó', () => {
  const p = project({ id: 'rieng', company: 'Khách chưa có dòng riêng' });
  other(d => ({ projects: [...d.projects, p] }));
  show(<ClientDialog client={clientOf(db, 'rieng')!} onClose={() => {}} />);
  other(d => ({ projects: d.projects.map(x => (x.id === 'rieng' ? { ...x, company: 'Tên mới' } : x)) }));
  assert.include(text(), 'Tên mới');
  assert.notInclude(text(), 'Chưa có dự án');
});

test('thêm mốc, thêm số liệu xong thì gõ được tên ngay', async () => {
  const draw = show(<ProjectForm initial={project({ id: '' })} onClose={() => {}} />);
  click(button('Mốc'));
  click(button('Thêm mốc'));
  await frame();
  assert.include([document.activeElement?.tagName, document.activeElement?.hasAttribute('data-name')], true);
  draw(null);
  const List = () => { const [v, setV] = useState<Project['data']>([]); return <DataList value={v} onChange={setV} />; };
  show(<List />);
  click([...document.querySelectorAll('button')].find(b => /^Thêm/.test(b.textContent!))!);
  await frame();
  assert.equal(document.activeElement?.tagName, 'INPUT');
});

test('hai nơi cùng thêm ngày lễ khi công ty còn dùng danh sách mặc định: giữ cả hai', () => {
  const base = settingsOf(db), add = (key: string, name: string): Settings => ({ ...base, rules: { ...base.rules, holidays: [...HOLIDAYS, { ...HOLIDAYS[0], key, name }] } });
  assert.isUndefined(base.rules.holidays);
  keepDraft({ user: 'u', base, value: add('a', 'Của tôi') });
  const got = draftFor('u', add('b', 'Nơi khác'));
  assert.includeMembers(got.value.rules.holidays!.map(h => h.name), ['Của tôi', 'Nơi khác']);
});

test('đổi một mục cài đặt rồi đổi lại thì coi như chưa đổi', () => {
  const s = settingsOf(db), back = { ...s, steps: s.steps.map((x, i) => (i ? x : { ...x, off: undefined })) } as Settings;
  assert.equal(JSON.stringify(ready(back)), JSON.stringify(ready(s)));
  assert.notProperty(ready(back).steps[0], 'off');
});

test('thêm dự án: khách vừa chọn bị nơi khác đổi tên thì dự án theo tên mới, không sinh thêm khách', () => {
  other(d => ({ customers: [...d.customers, { id: 'kh', name: 'Khách Thử', short: '' }] as Db['customers'] }));
  show(<ProjectForm initial={project({ id: '', company: '' })} onClose={() => {}} />);
  click(document.querySelector<HTMLElement>('.client-row button')!);
  const pick = [...document.querySelectorAll<HTMLElement>('.client-row button, .client-row [role=option], .client-row li')].find(x => x.textContent!.startsWith('Khách Thử'))!;
  click(pick);
  other(d => ({ customers: d.customers.map(c => (c.id === 'kh' ? { ...c, name: 'Khách Đổi Tên' } : c)) }));
  submit();
  assert.equal(db.projects.at(-1)!.company, 'Khách Đổi Tên');
});

test('khách hàng: sửa tên xong thì dòng đang mở vẫn mở', () => {
  other(d => ({ projects: [...d.projects, project({ id: 'rieng', company: 'Khách chưa có dòng riêng' })] }));
  show(<Customers words="" />);
  click(button('Dự án của Khách chưa có dòng riêng'));
  other(d => ({ projects: d.projects.map(x => (x.id === 'rieng' ? { ...x, company: 'Tên mới' } : x)), customers: [...d.customers, { id: 'moi', name: 'Tên mới', short: '' }] as Db['customers'] }));
  assert.equal(button('Dự án của Tên mới').getAttribute('aria-expanded'), 'true');
});

test('phân công: người đã tick bị nơi khác xoá thì không gửi việc cho người đó', () => {
  show(<AssignForm draft={{ people: ['kt1', 'kt2'], from: '2027-01-05', to: '2027-01-05', project: db.projects.find(L.isOpen)!.id }} onClose={() => {}} />);
  other(d => ({ people: d.people.filter(x => x.id !== 'kt1'), assignments: [], trips: [] }));
  submit();
  assert.deepEqual(db.assignments.map(a => a.person), ['kt2']);
});

test('thêm chuyến: dự án và người đang chọn bị nơi khác xoá thì lưu đúng những gì màn hình đang ghi', () => {
  const p = db.projects.find(L.isOpen)!;
  act(() => openTrip({ ...blankTrip('2027-01-05', ['kt1', 'kt2']), title: 'Chuyến thử', project: p.id, survey: true }));
  other(d => ({ projects: d.projects.filter(x => x.id !== p.id), people: d.people.filter(x => x.id !== 'kt1'), trips: [], assignments: [] }));
  submit();
  assert.deepEqual(db.trips.map(t => [t.title, t.project, t.survey, t.people.map(c => c.person)]), [['Chuyến thử', '', false, ['kt2']]]);
});

test('sửa dự án: người vừa chọn bị nơi khác xoá thì không lưu người đó, người có sẵn thì giữ', () => {
  const p = project({ tech: 'kt2', helpers: ['cu'], viewers: ['cu'] }), draw = show(null);
  other(() => ({ projects: [p], people: [...db.people, { ...db.people[0], id: 'moi', name: 'Người Mới' }, { ...db.people[0], id: 'kd', name: 'Người Kinh Doanh', dept: 'KD' as const }] }));
  draw(<ProjectForm initial={p} onClose={() => {}} />);
  click(button('Người hỗ trợ: chưa chọn ai'));
  const box = [...document.querySelectorAll<HTMLElement>('.pick-list label')].find(x => x.textContent === 'Người Mới')!;
  click(box.querySelector('input')!);
  const sales = [...document.querySelectorAll<HTMLSelectElement>('.lead-units .slots select')].at(-1)!;
  act(() => { sales.value = 'kd'; sales.dispatchEvent(new Event('change', { bubbles: true })); });
  other(d => ({ people: d.people.filter(x => x.id !== 'moi' && x.id !== 'kd') }));
  submit();
  const now = db.projects[0];
  assert.deepEqual([now.tech, now.sales, now.helpers, now.viewers], ['kt2', '', ['cu'], ['cu']]);
});

test('nhóm người xem: thành viên bị nơi khác xoá thì không lưu vào nhóm mới', () => {
  other(() => ({ groups: [] }));
  show(<GroupsForm picked={['kt1', 'kt2']} onClose={() => {}} />);
  type(field('Tên nhóm'), 'Nhóm thử');
  other(d => ({ people: d.people.filter(x => x.id !== 'kt1') }));
  submit();
  assert.deepEqual(db.groups.map(g => g.members), [['kt2']]);
});

test('sửa khách hàng: nơi khác vừa thêm dự án thì không xoá được nữa, khách bị xoá thì hộp nói là đã xoá', () => {
  const c = { id: 'kx', name: 'Công ty Cổ phần Sông Xanh', short: 'Sông Xanh' }, drop = () => [...document.querySelectorAll('button')].some(b => b.textContent === 'Xoá khách hàng');
  other(d => ({ customers: [...d.customers, c] }));
  show(<CustomerForm initial={{ ...c, projects: [] }} onClose={() => {}} />);
  assert.ok(drop());
  other(d => ({ projects: [...d.projects, project({ id: 'moi', company: 'Sông Xanh' })] }));
  assert.notOk(drop());
  other(d => ({ projects: d.projects.filter(p => p.id !== 'moi'), customers: d.customers.filter(x => x.id !== 'kx') }));
  assert.notOk(drop());
  assert.include(alerts(), 'Người khác vừa xoá mục này.');
});
