// @vitest-environment happy-dom
// Chưa có gì, tìm không ra và đang tải là ba chuyện khác nhau, màn hình phải nói đúng chuyện nào. Ở chế độ kiểm thử, máy chủ không bao giờ trả lời nên trang cần máy chủ luôn đang tải.
import { act, type ReactNode } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { addDays, today, weekday } from './logic';
import { replaceAll } from './store';
import { makeSeed } from './seed';
import { button, click, field, show, type } from './testui';
import { visitsOf } from './trips';
import type { Db } from './types';
import { Accounts } from './views/Accounts';
import { AssignForm } from './views/AssignForm';
import { ByPerson } from './views/ByPerson';
import { ByProject } from './views/ByProject';
import { Customers } from './views/Customers';
import { Docs } from './views/Docs';
import { Finder } from './views/Finder';
import { Load } from './views/Load';
import { Overview } from './views/Overview';
import { People } from './views/People';
import { Projects } from './views/Projects';
import { Storage } from './views/Storage';
import { Team } from './views/Team';
import { TripCalendar, TripList } from './views/TripViews';

const NOW = '2026-12-30', SPAN = { start: '2026-12-28', end: '2027-01-24' };
const NOTHING: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); });
const fill = (db: Db) => act(() => replaceAll(db));
const text = () => document.body.textContent!;

test('công ty chưa có dữ liệu thì nói là chưa có, không nói là không khớp', () => {
  assert.equal(today(), NOW);
  fill(NOTHING);
  const draw = show(<Projects />);
  assert.include(text(), 'Chưa có dự án nào');
  draw(<Customers words="" />);
  assert.equal(text(), 'Chưa có khách hàng nào.');
  draw(<People />);
  assert.include(text(), 'Chưa có ai');
  draw(<Load span={SPAN} by="week" onPick={() => {}} />);
  assert.include(text(), 'Chưa có ai');
  draw(<TripList find="" />);
  assert.include(text(), 'Chưa có chuyến nào');
  assert.notInclude(text(), 'khớp');
});

test('Dự án: người đang lọc bị nơi khác xoá thì danh sách đúng với ô lọc, không trống trơn', () => {
  const db = makeSeed(NOW), who = db.people.find(p => db.projects.some(x => x.tech === p.id))!.id;
  fill(db);
  show(<Projects />);
  const pick = (name: string) => document.querySelector<HTMLSelectElement>(`[aria-label="${name}"]`)!;
  const choose = (name: string, v: string) => act(() => { pick(name).value = v; pick(name).dispatchEvent(new Event('change', { bubbles: true })); });
  const count = () => pick('Giai đoạn').selectedOptions[0].textContent, all = count();
  choose('Người tham gia', who);
  assert.notEqual(count(), all);
  fill({ ...db, people: db.people.filter(p => p.id !== who), projects: db.projects.map(x => (x.tech === who ? { ...x, tech: '' } : x)) });
  assert.equal(pick('Người tham gia').selectedOptions[0].textContent, 'Mọi người');
  assert.equal(count(), all);
  assert.notInclude(text(), 'Không có dự án nào khớp bộ lọc');
});

test('có dữ liệu mà tìm không ra thì nói là không khớp', () => {
  fill(makeSeed(NOW));
  const draw = show(<Customers words="zzzzqq" />);
  assert.equal(text(), 'Không có khách hàng nào khớp.');
  draw(<Load span={SPAN} by="week" find="zzzzqq" onPick={() => {}} />);
  assert.include(text(), 'Không có ai khớp');
  draw(<TripList find="zzzzqq" />);
  assert.include(text(), 'Không có chuyến nào khớp');
  draw(<TripCalendar span={SPAN} find="zzzzqq" />);
  assert.include(text(), 'Không có chuyến nào khớp trong khoảng này');
  draw(<TripCalendar span={SPAN} find="" />);
  assert.notInclude(text(), 'khớp', 'không tìm gì thì lịch trống là bình thường');
  // Có chuyến khớp nhưng nằm ngoài những tuần đang xem thì lịch cũng trống.
  const all = visitsOf(makeSeed(NOW), []), one = all.find(v => v.from && !all.some(x => !x.from && x.title === v.title))!;
  const far = addDays(NOW, 4000);
  draw(<TripCalendar span={{ start: far, end: addDays(far, 27) }} find={one.title} />);
  assert.include(text(), 'Không có chuyến nào khớp trong khoảng này');
  draw(<TripCalendar span={{ start: addDays(one.from, -weekday(one.from)), end: addDays(one.from, 27) }} find={one.title} />);
  assert.notInclude(text(), 'khớp');
});

test('tìm nhanh không ra thì nói ra, và không để lại danh sách rỗng', () => {
  fill(makeSeed(NOW));
  show(<Finder tabs={[]} />);
  click(button('Tìm'));
  const box = document.querySelector('[role=combobox]')!, list = document.querySelector<HTMLElement>('[role=listbox]')!, said = document.querySelector('[role=status]')!;
  type(field('Tìm'), 'nhà máy');
  assert.deepEqual([box.getAttribute('aria-expanded'), list.hidden, said.textContent], ['true', false, '']);
  type(field('Tìm'), 'zzzzqq');
  assert.deepEqual([box.getAttribute('aria-expanded'), list.hidden, said.textContent], ['false', true, 'Không tìm thấy']);
});

test('Điều phối: gõ không dấu cũng tìm ra như gõ có dấu', () => {
  fill(makeSeed(NOW));
  const none = () => {}, names = (ui: ReactNode, at: string) => { const draw = show(ui), all = [...document.querySelectorAll(at)].map(x => x.textContent!); draw(null); return all; };
  const views: [string, string, string, (find: string) => ReactNode][] = [
    ['Phúc', 'phuc', 'tbody .name', find => <ByPerson span={SPAN} find={find} open={none} />],
    ['Hữu Phúc', 'huu phuc', 'tbody .name', find => <Load span={SPAN} by="week" find={find} onPick={none} />],
    ['Xi măng', 'xi mang', '.gname .link', find => <ByProject span={null} find={find} open={none} tools={null} />],
    ['Xi măng', 'xi mang', '[data-trip]', find => <TripList find={find} />],
    ['Đăng', 'dang', '.trip', find => <TripCalendar span={SPAN} find={find} />],
  ];
  for (const [said, plain, at, view] of views) {
    const all = names(view(''), at), found = names(view(plain), at);
    assert.ok(found.length > 0 && found.length < all.length, `${plain}: ${found.length}/${all.length}`);
    for (const x of names(view(said), at)) assert.include(found, x);
    assert.deepEqual(names(view(` ${plain.replace(' ', '  ')} `), at), found, 'thừa dấu cách');
  }
});

test('bấm số dự án của một người thì ra đúng chừng ấy dự án', () => {
  fill(makeSeed(NOW));
  /** Chữ của mục lọc đang chọn khi mở từ địa chỉ này, kèm số dự án. */
  const opened = (href: string) => {
    location.hash = href;
    const draw = show(<Projects key={href} />), said = document.querySelector<HTMLSelectElement>('[aria-label="Giai đoạn"]')!.selectedOptions[0].textContent;
    draw(null);
    return said;
  };
  /** Mọi con số trong cột dự án của bảng này, mỗi số là một liên kết. */
  const numbers = (ui: ReactNode, kind: string) => {
    const draw = show(ui), all = [...document.querySelectorAll<HTMLAnchorElement>(`td a[href^="#du-an/${kind}/"]`)].map(a => ({ href: a.getAttribute('href')!, n: parseInt(a.textContent!) }));
    draw(null);
    return all;
  };
  const people = numbers(<People />, 'phu-trach'), team = numbers(<Team />, 'lam-bao-cao');
  assert.ok(people.length > 10 && team.length > 10);
  assert.deepEqual(people.map(x => opened(x.href)), people.map(x => `Đang phụ trách (${x.n})`));
  assert.deepEqual(team.map(x => opened(x.href)), team.map(x => `Còn phải làm báo cáo (${x.n})`));
  location.hash = '';
  assert.notInclude(opened('#du-an'), 'phụ trách');
});

test('đang tải thì nói là đang tải, trang Hồ sơ không bày dự án ra như chưa có hồ sơ', () => {
  fill(makeSeed(NOW));
  const draw = show(<Docs />), waiting = () => [...document.querySelectorAll('[role=status], .tag')].map(x => x.textContent);
  assert.deepEqual([waiting(), !!document.querySelector('.docs-table')], [['Đang mở...'], false]);
  draw(<Accounts />);
  assert.deepEqual(waiting(), ['Đang mở...']);
  draw(<Storage />);
  assert.deepEqual(waiting(), ['Đang kiểm tra', 'Đang kiểm tra']);
});

test('mở lại từ một con số thì theo đúng con số, bộ lọc đổi lần trước không dính lại. Thẻ Dự án thì vẫn nhớ', () => {
  fill(makeSeed(NOW));
  const chosen = () => (document.querySelector('[aria-label="Giai đoạn"]') as HTMLSelectElement).value;
  const change = (v: string) => act(() => { const el = document.querySelector<HTMLSelectElement>('[aria-label="Giai đoạn"]')!; el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); });
  const visit = (hash: string, then = () => {}) => { location.hash = hash; const draw = show(<Projects />), seen = chosen(); then(); draw(null); return seen; };
  assert.equal(visit('#du-an/late', () => change('')), 'late');
  assert.equal(visit('#du-an/late'), 'late');
  assert.equal(visit('#du-an', () => change('waiting')), 'open');
  assert.equal(visit('#du-an/open'), 'open', 'con số "dự án chưa kết thúc" không theo bộ lọc của thẻ Dự án');
  assert.equal(visit('#du-an'), 'waiting');
  location.hash = '';
});

test('người đã chấm nghỉ cả ngày không được đếm là còn trống', () => {
  const seed = makeSeed(NOW), [a, b] = seed.people.filter(p => p.dept === 'KT' && p.active), quiet: Db = { ...seed, projects: [], assignments: [], duties: [], trips: [] };
  const duty = (person: string, shift: 'S' | 'C', place: string) => ({ id: person + shift, person, date: NOW, shift, place, note: '' });
  const free = () => Number(document.querySelector('[aria-label$="người còn trống"][aria-label^="30/12"]')!.getAttribute('aria-label')!.match(/(\d+) người/)![1]);
  const idle = () => [Number(document.querySelector('.count-pill')!.textContent!.split(' ')[0]), document.querySelector(`[data-person="${a.id}"] .team-free`)!.textContent, document.querySelector(`[data-person="${b.id}"] .team-free`)!.textContent];
  fill(quiet);
  const draw = show(<ByPerson span={SPAN} find="" open={() => {}} />), all = free();
  fill({ ...quiet, duties: [duty(a.id, 'S', 'NP'), duty(a.id, 'C', 'NP'), duty(b.id, 'S', 'NP'), duty(b.id, 'C', 'VP')] });
  assert.equal(free(), all - 1, 'nghỉ một buổi thì vẫn đếm');
  draw(<Team />);
  assert.deepEqual(idle(), [all - 1, 'Nghỉ', 'Trống']);
  draw(<AssignForm draft={{ people: [a.id, b.id], from: NOW, to: NOW }} onClose={() => {}} />);
  assert.deepEqual([a, b].map(p => [...document.querySelectorAll('fieldset label')].find(l => l.textContent!.startsWith(p.name))!.querySelector('small')?.textContent), ['Đã có việc', undefined]);
});

test('lịch tô đỏ người đã chấm nghỉ ở chuyến đã nhập, không tô ở chuyến mới suy ra từ mốc', () => {
  const seed = makeSeed(NOW), p = seed.projects[0], step = { key: 'khaosat', name: 'Khảo sát', plan: NOW, done: '' };
  const bare: Db = { ...seed, projects: [{ ...p, status: 'auto', milestones: [step] }], assignments: [], trips: [], duties: [{ id: 'd', person: p.tech, date: NOW, shift: 'S', place: 'NP' }] };
  const red = () => [...document.querySelectorAll('.red')].map(x => x.textContent);
  fill(bare);
  const draw = show(<TripCalendar span={SPAN} find="" />);
  assert.include(text(), p.company);
  assert.deepEqual(red(), []);
  const { rows: _, source: __, ...trip } = visitsOf(bare)[0];
  fill({ ...bare, trips: [{ ...trip, id: 't' }] });
  draw(<TripCalendar key="2" span={SPAN} find="" />);
  assert.deepEqual(red(), [seed.people.find(x => x.id === p.tech)!.short]);
});

test('Tổng quan, biểu đồ theo quý: bấm một con số thì danh sách mở ra đúng chừng ấy dự án', () => {
  fill(makeSeed(NOW));
  location.hash = '';
  for (const unit of ['Hiện tại', 'Tháng', 'Quý', 'Năm']) {
    const draw = show(<Overview />);
    click([...document.querySelectorAll<HTMLButtonElement>('.charts-head .seg button')].find(b => b.textContent === unit)!);
    const all = [...document.querySelectorAll<HTMLAnchorElement>('.charts a.load-name')].map(a => ({ href: a.getAttribute('href')!, n: Number(a.closest('li')!.querySelector('.load-val b')!.textContent) }));
    draw(null);
    assert.ok(all.length > 8);
    for (const { href, n } of all) {
      location.hash = href;
      const close = show(<Projects key={href} />), said = document.querySelector<HTMLSelectElement>('[aria-label="Giai đoạn"]')!.selectedOptions[0].textContent!;
      close(null);
      assert.ok(said.endsWith(`(${n})`), `${unit}, ${href}: ${n}, mở ra ${said}`);
    }
  }
  location.hash = '';
});

test('Từng người: lọc dự án đã hoàn thành thì thấy các dự án đó, không ra trang trắng', () => {
  fill(makeSeed(NOW));
  localStorage.setItem('quan-ly-du-an/goc-nhin', 'board');
  location.hash = '#du-an/xong';
  show(<Projects />);
  assert.ok(document.querySelectorAll('.board .card').length > 0);
  location.hash = '';
});

test('Danh sách chuyến: lần nào bấm Xem cũ hơn cũng có thêm chuyến, tới khi hết', () => {
  const db = makeSeed(NOW), trip = db.trips.find(t => t.from && t.to)!;
  fill({ ...db, trips: [...db.trips, ...['2020-03-02', '2022-08-01', '2024-05-06'].map((d, i) => ({ ...trip, id: `cu${i}`, project: '', step: '', from: d, to: d }))] as Db['trips'] });
  show(<TripList find="" />);
  const count = () => document.querySelectorAll('[data-day=done] tbody tr').length, more = () => [...document.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === 'Xem cũ hơn');
  let n = count(), times = 0;
  while (more()) { click(more()!); assert.ok(count() > n, `lần ${++times}`); n = count(); }
  assert.ok(n >= 3 && times >= 0);
});
