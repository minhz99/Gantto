// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { makeSeed } from './seed';
import { filled, ready, wrongWith } from './company';
import { allRoles, holidayOn, marksOf, settingsOf, tasksOf, unitsOf, useOf, worksOf } from './settings';
import { hasDraft } from './draft';
import { refusedHeard, replaceAll, undo, update, useStore } from './store';
import { button, buttons, click, clickAgain, field, focused, show, type } from './testui';
import type { Db, Settings as Values } from './types';
import { Settings } from './views/Settings';

vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => ({ ...real.useAccess(), admin: true }) };
});
let saved: Values;
const Peek = () => { const { db } = useStore(); useEffect(() => { saved = settingsOf(db); }, [db]); return null; };
beforeEach(() => { act(() => replaceAll(makeSeed('2026-12-30'))); show(<><Peek /><Settings /></>); });

test('bỏ thay đổi thì mọi ô về đúng số đang lưu, kể cả ô số công', () => {
  const day = () => field('Công một ngày Chấm công');
  assert.equal(day().value, '1');
  type(day(), '0,8');
  click(button('Bỏ thay đổi'));
  assert.deepEqual([day().value, saved.marks.find(m => m.name === 'Chấm công')!.day], ['1', 1]);
  assert.notInclude(buttons(), 'Bỏ thay đổi');
});

/** Xoá một dòng chưa ai dùng, trong lúc đó `other` là phần nơi khác vừa ghi, rồi Lưu. */
function dropWhile(part: string, own: (s: Values) => Partial<Values>, drop: string, other: (d: Db) => Partial<Db>) {
  act(() => update(d => ({ ...d, settings: d.settings.map(s => ({ ...s, ...own(s) })) })));
  click(button(part));
  const row = () => document.querySelector<HTMLButtonElement>(`[aria-label="${drop}"]`);
  click(row()!);
  assert.equal(row(), null);
  act(() => update(d => ({ ...d, ...other(d) })));
  click(button('Chung'));
  type(field('Số dự án tối đa'), '7');
  click(button('Lưu cài đặt'));
  assert.equal(document.querySelector('.save-row [role=alert]'), null);
  assert.equal(saved.max, 7, 'phần sửa khác vẫn được lưu');
}
const first = <T,>(list: T[], part: Partial<T>) => list.map((x, i) => (i ? x : { ...x, ...part }));
const CASES: [string, string, (s: Values) => Partial<Values>, string, (d: Db) => Partial<Db>, (s: Values) => boolean | undefined][] = [
  ['loại chấm công', 'Lịch và chấm công', s => ({ marks: [...s.marks, { key: 'x', name: 'Mới', short: 'M', base: 'lam', day: 1, sat: 0.5 }] }), 'Xoá loại chấm công Mới',
    d => ({ duties: [...d.duties, { id: 'c1', person: d.people[0].id, date: '2026-12-30', place: 'x', shift: 'S' }] }), s => s.marks.find(x => x.key === 'x')?.off],
  ['loại việc', 'Lịch và chấm công', s => ({ works: [...worksOf(s), { key: 'x', name: 'Mới', color: 2, use: 'ca-hai' }] }), 'Xoá loại việc Mới',
    d => ({ assignments: [...d.assignments, { ...d.assignments[0], id: 'v1', work: 'x' }] }), s => tasksOf(s).filter(x => x.key === 'x').map(x => !useOf(x))[0]],
  ['loại hình', 'Dự án', s => ({ types: [...s.types, { key: 'x', name: 'Mới' }] }), 'Xoá loại hình Mới', d => ({ projects: first(d.projects, { type: 'Mới' }) }), s => s.types.find(x => x.key === 'x')?.off],
  ['mục thông tin', 'Dự án', s => ({ fields: [...s.fields, { key: 'x', name: 'Mới', kind: 'chu' }] }), 'Xoá mục Mới', d => ({ projects: first(d.projects, { extra: { x: 'đã điền' } }) }), s => s.fields.find(x => x.key === 'x')?.off],
  ['lý do chờ', 'Dự án', s => ({ rules: { ...s.rules, waits: [{ key: 'x', name: 'Mới' }] } }), 'Xoá lý do Mới', d => ({ projects: first(d.projects, { waiting: 'x', waitingSince: '2026-12-30' }) }), s => s.rules.waits?.find(x => x.key === 'x')?.off],
  ['vai trò', 'Dự án', s => ({ rules: { ...s.rules, roles: [...allRoles(s), { key: 'x', name: 'Mới', n: 1, unit: 'KT' }] } }), 'Xoá vai trò Mới',
    d => ({ projects: first(d.projects, { units: [{ key: 'x', n: 1, people: [d.people[0].id] }] }) }), s => allRoles(s).find(x => x.key === 'x')?.off],
  ['loại mốc', 'Mốc và giai đoạn', s => ({ steps: [...s.steps, { key: 'x', name: 'Mới', range: false }] }), 'Xoá mốc Mới',
    d => ({ projects: first(d.projects, { milestones: [{ key: 'x', name: 'Mới', plan: '2027-01-05', done: '' }] }) }), s => s.steps.find(x => x.key === 'x')?.off],
  ['giai đoạn', 'Mốc và giai đoạn', s => ({ rules: { ...s.rules, phases: [{ key: 'x', name: 'Mới' }] } }), 'Xoá giai đoạn Mới', d => ({ projects: first(d.projects, { status: 'lam', phase: 'x' }) }), s => s.rules.phases?.find(x => x.key === 'x')?.off],
  ['bộ phận', 'Chung', s => ({ rules: { ...s.rules, teams: [{ key: 'x', name: 'Mới', base: 'KT' }] } }), 'Xoá bộ phận Mới', d => ({ people: first(d.people, { team: 'x', dept: 'KT' }) }), s => unitsOf(s).some(x => x.key === 'x')],
];
test.each(CASES)('xoá %s mà nơi khác vừa dùng tới: Lưu thì chỉ ngừng dùng, các phần sửa khác vẫn được lưu', (_, part, own, drop, other, kept) => {
  dropWhile(part, own, drop, other);
  assert.equal(kept(saved), true);
});
test.each(CASES)('xoá %s không ai dùng thì xoá hẳn', (_, part, own, drop, __, kept) => {
  dropWhile(part, own, drop, () => ({}));
  assert.isNotOk(kept(saved));
  assert.notInclude(JSON.stringify(saved), '"key":"x"');
});
test('công ty chưa có dự án, lịch đang có loại việc riêng: chọn bộ mẫu rồi lưu thì loại việc đó chỉ ẩn đi', () => {
  act(() => update(d => ({ ...d, projects: [], trips: [], settings: d.settings.map(s => ({ ...s, works: [...worksOf(s), { key: 'x', name: 'Mới', color: 2, use: 'ca-hai' as const }] })), assignments: [{ ...d.assignments[0], id: 'v1', project: '', work: 'x' }] })));
  click(button('Tư vấn, kiểm toán'));
  click(button('Lưu cài đặt'));
  assert.deepEqual(tasksOf(saved).filter(x => x.key === 'x').map(x => [x.name, useOf(x)]), [['Mới', '']]);
  assert.equal(saved.steps.length, 4);
});

test('loại việc có sẵn đang có trong lịch: xoá, hoặc đổi nơi dùng, thì Lưu xong vẫn đúng như vừa chọn', () => {
  const works = () => tasksOf(saved).filter(useOf).map(x => [x.name, useOf(x)]), select = (name: string) => document.querySelector<HTMLSelectElement>(`[aria-label="${name}"]`)!;
  click(button('Lịch và chấm công'));
  act(() => { const el = select('Nơi dùng Hiện trường'); el.value = 'ngay'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  click(document.querySelector<HTMLButtonElement>('[aria-label="Xoá loại việc Khảo sát"]')!);
  click(button('Lưu cài đặt'));
  assert.notInclude(works().map(x => x[0]), 'Khảo sát');
  assert.deepInclude(works(), ['Hiện trường', 'ngay']);
  assert.notInclude(buttons(), 'Lưu cài đặt');
});
const staffed = (d: Db) => ({ people: first(d.people, { team: 'x', dept: 'KT' as const }) }), teamNames = () => [...document.querySelectorAll<HTMLInputElement>('.teams input')].map(x => x.value);
test('xoá bộ phận mà nơi khác vừa xếp người vào: bấm Lưu thì bộ phận hiện lại, không còn gì để lưu', () => {
  act(() => update(d => ({ ...d, settings: d.settings.map(s => ({ ...s, rules: { ...s.rules, teams: [{ key: 'x', name: 'Giám sát', base: 'KT' }] } })) })));
  click(document.querySelector<HTMLButtonElement>('[aria-label="Xoá bộ phận Giám sát"]')!);
  act(() => update(d => ({ ...d, ...staffed(d) })));
  click(button('Lưu cài đặt'));
  assert.equal(teamNames().at(-1), 'Giám sát');
  assert.notInclude(buttons(), 'Lưu cài đặt');
});
test('xoá bộ phận rồi thêm bộ phận cùng tên, nơi khác vừa xếp người vào bộ phận cũ: cả hai dòng cùng hiện để sửa', () => {
  act(() => update(d => ({ ...d, settings: d.settings.map(s => ({ ...s, rules: { ...s.rules, teams: [{ key: 'x', name: 'Giám sát', base: 'KT' }] } })) })));
  click(document.querySelector<HTMLButtonElement>('[aria-label="Xoá bộ phận Giám sát"]')!);
  click(button('Thêm bộ phận'));
  type([...document.querySelectorAll<HTMLInputElement>('.teams input')].at(-1)!, 'Giám sát');
  act(() => update(d => ({ ...d, ...staffed(d) })));
  click(button('Lưu cài đặt'));
  assert.match(document.querySelector('.save-row [role=alert]')!.textContent, /trùng tên/);
  assert.equal(teamNames().filter(x => x === 'Giám sát').length, 2);
  click(button('Bỏ thay đổi'));
});
test('dòng vừa có nơi dùng không làm cả trang hết lưu được: tên vai trò quá dài, danh sách đã đủ số dòng', () => {
  const long = 'Tư vấn giám sát chất lượng công trình', waits = Array.from({ length: 20 }, (_, i) => ({ key: `w${i}`, name: `Lý do ${i}` }));
  act(() => update(d => ({ ...d, settings: d.settings.map(s => ({ ...s, rules: { ...s.rules, waits, teams: [{ key: 'x', name: long, base: 'KT' }], roles: [...allRoles(s), { key: 'x', n: 1 }] } })) })));
  click(button('Dự án'));
  click(document.querySelector<HTMLButtonElement>(`[aria-label="Xoá vai trò ${long} phụ trách"]`)!);
  click(document.querySelector<HTMLButtonElement>('[aria-label="Xoá lý do Lý do 5"]')!);
  click(button('Thêm lý do'));
  type([...document.querySelectorAll<HTMLInputElement>('[aria-label="Lý do chờ"]')].at(-1)!, 'Lý do mới');
  act(() => update(d => ({ ...d, projects: first(d.projects, { waiting: 'w5', waitingSince: '2026-12-30', units: [{ key: 'x', n: 1, people: [d.people[3].id] }] }) })));
  click(button('Lưu cài đặt'));
  assert.equal(document.querySelector('.save-row [role=alert]'), null);
  assert.deepEqual([saved.rules.waits?.length, saved.rules.waits?.at(-1)?.name, allRoles(saved).find(x => x.key === 'x')?.off], [20, 'Lý do mới', true]);
});

const own = (f: (s: Values) => Partial<Values>) => act(() => update(d => ({ ...d, settings: d.settings.map(s => ({ ...s, ...f(s) })) })));
const press = (label: string) => click(document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!), wrong = () => document.querySelector('.save-row [role=alert]')?.textContent ?? '';
test('hai bên cùng sửa cài đặt, lưu xong mà không còn gì khác thì câu báo cũng hết', () => {
  own(s => ({ max: 6, rules: { ...s.rules, teams: [{ key: 'x', name: 'Mới', base: 'KT' }] } }));
  press('Xoá bộ phận Mới');
  type(field('Số dự án tối đa'), '7');
  act(() => update(d => ({ ...d, ...staffed(d), settings: d.settings.map(s => ({ ...s, max: 8 })) })));
  assert.match(wrong(), /Nơi khác vừa lưu/);
  click(button('Lưu cài đặt'));
  assert.deepEqual([wrong(), saved.max, teamNames().at(-1), buttons().includes('Lưu cài đặt')], ['', 8, 'Mới', false]);
});
test('đã có đủ 50 bộ phận tự thêm thì bộ phận vừa có người vẫn được giữ', () => {
  own(s => ({ rules: { ...s.rules, teams: Array.from({ length: 50 }, (_, i) => ({ key: i ? `t${i}` : 'x', name: `Tổ ${i}`, base: 'KT' as const })) } }));
  press('Xoá bộ phận Tổ 0');
  act(() => update(d => ({ ...d, ...staffed(d) })));
  click(button('Lưu cài đặt'));
  assert.deepEqual([saved.rules.teams?.length, teamNames().at(-1)], [50, 'Tổ 0']);
});
test('lần lưu bị chặn không để lại loại hình ẩn: thêm lại loại hình cùng tên vẫn lưu được', () => {
  own(s => ({ types: [{ key: 'a', name: 'Mới' }, { key: 'b', name: 'Cũ' }], rules: { ...s.rules, teams: [{ key: 'x', name: 'Tổ đo', base: 'KT' }] } }));
  const team = (name: string) => { click(button('Chung')); type([...document.querySelectorAll<HTMLInputElement>('.teams input')].at(-1)!, name); click(button('Dự án')); };
  team('Kỹ thuật');
  press('Xoá loại hình Mới');
  act(() => update(d => ({ ...d, projects: first(d.projects, { type: 'Mới' }) })));
  click(button('Lưu cài đặt'));
  assert.match(wrong(), /trùng tên/);
  team('Kỹ thuật hai');
  click(button('Thêm loại hình'));
  type([...document.querySelectorAll<HTMLInputElement>('[aria-label="Tên loại hình"]')].at(-1)!, 'Mới');
  click(button('Lưu cài đặt'));
  assert.deepEqual([wrong(), saved.types.map(x => [x.name, !!x.off])], ['', [['Cũ', false], ['Mới', false]]]);
});
test('xoá bộ phận tên dài mà vai trò đang có trong dự án: vẫn lưu được, tên vai trò không trùng, không mất dấu, không cắt đôi ký tự', () => {
  const long = 'Tư vấn giám sát chất lượng công trình', names = [`${long} số 1`, `${long} số 2`, 'Tư vấn giám sát chất lượng nhà'.normalize('NFD'), `${long} ở🏗️`], keys = names.map((_, i) => `x${i}`);
  own(s => ({ rules: { ...s.rules, teams: names.map((name, i) => ({ key: keys[i], name, base: 'KT' })), roles: [...allRoles(s), ...keys.map(key => ({ key, n: 1 }))] } }));
  act(() => update(d => ({ ...d, projects: first(d.projects, { units: keys.map(key => ({ key, n: 1, people: [d.people[3].id] })) }) })));
  for (const name of names) press(`Xoá bộ phận ${name}`);
  click(button('Lưu cài đặt'));
  assert.equal(wrong(), '');
  const got = keys.map(key => allRoles(saved).find(x => x.key === key)!.name!);
  assert.deepEqual(got, [`${long} số`, `${long} 2`, 'Tư vấn giám sát chất lượng nhà phụ trách', `${long} ở`]);
  assert.ok(got.every(x => x.length <= 40 && encodeURIComponent(x)), 'nửa ký tự thì encodeURIComponent báo lỗi');
});

test('xoá số cũ rồi gõ số mới thì ra đúng số đã gõ', () => {
  for (const name of ['Số dự án tối đa', 'Báo sắp đến hạn trước', 'Hiện chuyến đã thực hiện trong']) {
    type(field(name), '');
    assert.equal(field(name).value, '', name);
    assert.isFalse(field(name).checkValidity(), `${name}: để trống thì chưa lưu được`);
    type(field(name), '8');
    assert.equal(field(name).value, '8', name);
  }
  click(button('Lưu cài đặt'));
  assert.deepEqual([saved.max, saved.rules.near, saved.rules.recent], [8, 8, 8]);
});

test('nhập Tết của năm sau thì cả năm không thành ngày nghỉ, ô vẫn hiện năm vừa gõ', () => {
  const at = () => ['Từ', 'Đến'].map(x => field(`${x} ngày của Tết Âm lịch`).value);
  type(field('Từ ngày của Tết Âm lịch'), '02/02/2027');
  assert.deepEqual(at(), ['02/02/2027', '09/02/2027']);
  type(field('Đến ngày của Tết Âm lịch'), '10/02/2027');
  click(button('Lưu cài đặt'));
  assert.deepEqual(at(), ['02/02/2027', '10/02/2027']);
  assert.deepEqual(['2027-02-02', '2027-02-10', '2026-02-13', '2026-12-30', '2027-02-01', '2027-02-11'].map(d => holidayOn(saved, d)), ['Tết Âm lịch', 'Tết Âm lịch', 'Tết Âm lịch', '', '', '']);
});

/** Cài đặt đổi từ nơi khác, hoặc máy chủ trả bản mới về. */
const land = (next: Values) => act(() => update(d => ({ ...d, settings: [next] })));
/** Database trả các mục trong một dòng theo thứ tự khác lúc gửi. */
const shuffled = (x: Values) => JSON.parse(JSON.stringify(x), (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)) as Values;
const type1 = () => document.querySelector<HTMLInputElement>('[aria-label="Tên loại hình"]')!;
const said = () => document.querySelector('.save-row [role=alert]')?.textContent ?? '';

test('lưu xong gõ tiếp: máy chủ trả bản vừa lưu về thì chữ đang gõ và con trỏ còn nguyên', () => {
  type(field('Số dự án tối đa'), '8');
  click(button('Lưu cài đặt'));
  type(type1(), 'Tư vấn năng lượng');
  land(shuffled(saved));
  assert.deepEqual([type1().value, focused(), buttons().includes('Lưu cài đặt')], ['Tư vấn năng lượng', 'Tên loại hình', true]);
  click(button('Lưu cài đặt'));
  assert.deepEqual([saved.max, saved.types[0].name], [8, 'Tư vấn năng lượng']);
});

test('lưu, gõ tiếp rồi bấm Hoàn tác: chỉ phần vừa lưu về như cũ, chữ đang gõ còn nguyên', () => {
  const was = saved;
  type(type1(), 'Tư vấn năng lượng');
  click(button('Lưu cài đặt'));
  type(field('Số dự án tối đa'), '9');
  act(undo);
  assert.deepEqual([type1().value, field('Số dự án tối đa').value, said()], [was.types[0].name, '9', '']);
  click(button('Bỏ thay đổi'));
});

test('nơi khác lưu cài đặt lúc đang sửa dở: phần đang sửa ghép vào bản mới, cùng sửa một chỗ thì theo bản đã lưu và có báo', () => {
  type(type1(), 'Tư vấn năng lượng');
  land({ ...saved, max: 7 });
  assert.deepEqual([type1().value, field('Số dự án tối đa').value, said()], ['Tư vấn năng lượng', '7', '']);
  type(field('Báo sắp đến hạn trước'), '9');
  land({ ...saved, types: saved.types.map((t, i) => (i ? t : { ...t, name: 'Tư vấn thiết kế' })) });
  assert.deepEqual([type1().value, field('Báo sắp đến hạn trước').value], ['Tư vấn thiết kế', '9']);
  assert.match(said(), /Nơi khác vừa lưu/);
  click(button('Lưu cài đặt'));
  assert.deepEqual([saved.max, saved.types[0].name, saved.rules.near], [7, 'Tư vấn thiết kế', 9]);
});

test('máy chủ không nhận: phần vừa sửa thành bản nháp lại, gồm cả chỗ gõ sau khi bấm lưu', () => {
  const was = saved;
  type(type1(), 'Tư vấn năng lượng');
  click(button('Lưu cài đặt'));
  assert.isFalse(hasDraft());
  type(field('Số dự án tối đa'), '9');
  const batch = [{ table: 'settings', id: 'x', before: was, after: saved }] as unknown as Parameters<Parameters<typeof refusedHeard.add>[0]>[0];
  refusedHeard.forEach(f => f(batch));
  land(was);
  assert.deepEqual([type1().value, field('Số dự án tối đa').value, hasDraft()], ['Tư vấn năng lượng', '9', true]);
  click(button('Bỏ thay đổi'));
  assert.deepEqual([type1().value, hasDraft()], [was.types[0].name, false]);
});

const refuse = (was: Values) => {
  click(button('Lưu cài đặt'));
  const batch = [{ table: 'settings', id: 'x', before: was, after: saved }] as unknown as Parameters<Parameters<typeof refusedHeard.add>[0]>[0];
  act(() => refusedHeard.forEach(f => f(batch)));
  land(was);
};

test('máy chủ từ chối tên vai trò: nội dung còn nguyên và nút lưu hiện lại', () => {
  const was = saved;
  click(button('Dự án'));
  const name = [...document.querySelectorAll<HTMLInputElement>('[aria-label="Tên vai trò"]')][0];
  type(name, 'Điều phối dự án');
  refuse(was);
  assert.deepEqual([([...document.querySelectorAll<HTMLInputElement>('[aria-label="Tên vai trò"]')][0]).value, buttons().includes('Lưu cài đặt')], ['Điều phối dự án', true]);
});

test('máy chủ từ chối nhắc việc: lựa chọn còn nguyên và nút lưu hiện lại', () => {
  const was = saved;
  click(button('Dự án'));
  const reminder = field('Người hỗ trợ được nhắc việc');
  click(reminder);
  const expected = reminder.checked;
  refuse(was);
  assert.deepEqual([field('Người hỗ trợ được nhắc việc').checked, buttons().includes('Lưu cài đặt')], [expected, true]);
});

test('máy chủ từ chối quyền dự án: lựa chọn còn nguyên và nút lưu hiện lại', () => {
  const was = saved;
  click(button('Dự án'));
  const permission = field('Người hỗ trợ: Nộp hồ sơ');
  click(permission);
  const expected = permission.checked;
  refuse(was);
  assert.deepEqual([field('Người hỗ trợ: Nộp hồ sơ').checked, buttons().includes('Lưu cài đặt')], [expected, true]);
});

test('máy chủ từ chối thêm vai trò: vai trò còn nguyên và nút lưu hiện lại', () => {
  const was = saved;
  click(button('Dự án'));
  click(button('Thêm vai trò'));
  const names = [...document.querySelectorAll<HTMLInputElement>('[aria-label="Tên vai trò"]')];
  type(names[names.length - 1], 'Điều phối');
  refuse(was);
  assert.deepEqual([([...document.querySelectorAll<HTMLInputElement>('[aria-label="Tên vai trò"]')].at(-1))!.value, buttons().includes('Lưu cài đặt')], ['Điều phối', true]);
});

test('bản của nơi khác về trước, máy chủ mới từ chối: phần vừa lưu hiện lại, gồm cả chỗ gõ trong lúc chờ', () => {
  const was = saved, credit = [...document.querySelectorAll<HTMLInputElement>('input')].find(x => x.inputMode === 'decimal')!.getAttribute('aria-label')!;
  type(field(credit), '0,25');
  type(type1(), 'Tư vấn năng lượng');
  click(button('Lưu cài đặt'));
  const batch = [{ table: 'settings', id: 'x', before: was, after: saved }] as unknown as Parameters<Parameters<typeof refusedHeard.add>[0]>[0];
  land({ ...was, max: 7 });
  assert.notEqual(field(credit).value, '0,25');
  assert.equal(type1().value, was.types[0].name);
  type(field('Báo sắp đến hạn trước'), '9');
  act(() => refusedHeard.forEach(f => f(batch)));
  assert.deepEqual([type1().value, field('Số dự án tối đa').value, field('Báo sắp đến hạn trước').value, field(credit).value, buttons().includes('Lưu cài đặt')], ['Tư vấn năng lượng', '7', '9', '0,25', true]);
  assert.equal(document.activeElement, field('Báo sắp đến hạn trước'), 'con trỏ vẫn ở ô đang gõ');
  click(button('Lưu cài đặt'));
  assert.deepEqual([saved.types[0].name, saved.max, saved.rules.near], ['Tư vấn năng lượng', 7, 9]);
});

test('bấm đúp Lưu cài đặt: cú thứ hai trúng nút xoá của dòng nằm dưới thì bỏ qua', () => {
  const rows = () => [...document.querySelectorAll<HTMLButtonElement>('[aria-label^="Xoá ngày lễ"]')], n = rows().length;
  type(field('Số dự án tối đa'), '9');
  click(button('Lưu cài đặt'));
  assert.equal(saved.max, 9);
  clickAgain(rows()[0]);
  assert.equal(rows().length, n);
  click(rows()[0]);
  assert.equal(rows().length, n - 1);
});

test('xoá trắng tên rồi ngừng dùng dòng đó: vẫn lưu được, dòng giữ tên cũ', () => {
  const draft = filled({ ...settingsOf(makeSeed('2026-12-30')) }, settingsOf(makeSeed('2026-12-30')));
  const now = ready(draft), [step, ...steps] = now.steps, mark = marksOf(now)[0], phase: { key: string; name: string; off?: boolean } = { key: 'g1', name: 'Chờ duyệt' };
  const had = { ...now, rules: { ...now.rules, phases: [phase], lock: { by: 'ngay' as const, n: 7 } } } satisfies Values;
  const typed: Values = { ...had, steps: [{ ...step, name: '', off: true }, ...steps], marks: marksOf(had).map(x => (x === mark || x.key === mark.key ? { ...x, name: '', day: NaN } : x)),
    fields: [...had.fields, { key: 'moi', name: '', kind: 'chu' as const }],
    rules: { ...had.rules, phases: [{ ...phase, name: '', off: true }], stages: { duyet: { name: '', off: true } }, lock: { by: 'thang' as const, n: 0 } } };
  assert.notEqual(wrongWith(ready(typed), had), '');
  const next = ready(filled(typed, had));
  assert.equal(wrongWith(next, had), '');
  assert.deepEqual([next.steps[0].name, next.steps[0].off, next.marks[0].name, next.marks[0].day, next.rules.phases![0].name, next.rules.lock!.n, next.fields.length], [step.name, true, mark.name, mark.day, 'Chờ duyệt', 7, had.fields.length]);
  assert.notEqual(wrongWith(ready(filled({ ...had, steps: [{ ...step, key: 'moi', name: '  ' }, ...steps] }, had)), had), '', 'dòng mới chỉ có dấu cách thì vẫn phải báo');
});

test('số công, lựa chọn và ký hiệu sai thì bị chặn ngay ở ô, hoặc nói rõ trùng gì', () => {
  const ok = (el: HTMLInputElement, text: string) => new RegExp(`^(?:${el.pattern})$`, 'v').test(text), day = field('Công một ngày Chấm công');
  assert.deepEqual(['0', '0,8', '1.25', '10', '11', '10,5'].map(x => ok(day, x)), [true, true, true, true, false, false]);
  const now = settingsOf(makeSeed('2026-12-30')), marks = marksOf(now), same = { ...now, marks: [...marks, { ...marks[0], key: 'moi', name: 'Loại mới' }] };
  assert.include(wrongWith(ready(same), now), 'Ký hiệu chấm công');
  act(() => update(d => ({ ...d, settings: d.settings.map(s => ({ ...s, fields: [{ key: 'x', name: 'Kiểu', kind: 'chu' as const, options: ['a'] }] })) })));
  const list = field('Các lựa chọn của Kiểu');
  assert.deepEqual([ok(list, ' , '), ok(list, 'a, b')], [false, true]);
});

test('lưu hai lần liền rồi máy chủ từ chối: phần của cả hai lần còn nguyên', () => {
  const was = saved, log = (before: Values, after: Values) => [{ table: 'settings', id: 'x', before, after }] as unknown as Parameters<Parameters<typeof refusedHeard.add>[0]>[0];
  for (const both of [false, true]) {
    land(was);
    type(type1(), 'Tư vấn năng lượng');
    click(button('Lưu cài đặt'));
    const one = saved;
    type(field('Báo sắp đến hạn trước'), '9');
    click(button('Lưu cài đặt'));
    const two = saved;
    act(() => refusedHeard.forEach(f => f(log(was, one))));
    land({ ...was, max: 7, ...(both ? {} : { rules: { ...was.rules, near: 9 } }) }); // lần sau được nhận, hoặc cũng bị từ chối
    if (both) act(() => refusedHeard.forEach(f => f(log(one, two))));
    assert.deepEqual([type1().value, field('Báo sắp đến hạn trước').value, field('Số dự án tối đa').value, hasDraft()], ['Tư vấn năng lượng', '9', '7', true], both ? 'cả hai bị từ chối' : 'chỉ lần đầu bị từ chối');
    click(button('Bỏ thay đổi'));
  }
});

test('đang gõ mà bấm Ctrl+S hoặc nơi khác vừa lưu: con trỏ vẫn ở ô đó, gõ tiếp không mất', () => {
  type(field('Số dự án tối đa'), '9');
  const box = field('Số dự án tối đa');
  act(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true })); });
  assert.equal(saved.max, 9);
  assert.strictEqual(document.activeElement, box);
  type(box, '95');
  land({ ...saved, rules: { ...saved.rules, near: 4 } });
  assert.strictEqual(document.activeElement, box);
  assert.deepEqual([field('Số dự án tối đa').value, field('Báo sắp đến hạn trước').value], ['95', '4']);
  click(button('Bỏ thay đổi'));
});

test('câu nhắc nơi khác vừa lưu còn đó khi nơi khác lưu thêm lần nữa, tới khi xem lại', () => {
  type(type1(), 'Tư vấn năng lượng');
  type(field('Báo sắp đến hạn trước'), '9');
  land({ ...saved, types: saved.types.map((t, i) => (i ? t : { ...t, name: 'Tư vấn thiết kế' })) });
  assert.match(said(), /Nơi khác vừa lưu/);
  land({ ...saved, max: 7 });
  assert.match(said(), /Nơi khác vừa lưu/);
  type(field('Báo sắp đến hạn trước'), '8');
  assert.equal(said(), '');
  click(button('Bỏ thay đổi'));
});

test('vai trò mới: đổi bộ phận xong con trỏ vẫn ở ô bộ phận', async () => {
  click(button('Dự án'));
  click(button('Thêm vai trò'));
  const pick = [...document.querySelectorAll<HTMLSelectElement>('.roles select')].filter(x => !x.disabled).at(-1)!, next = [...pick.options].find(o => o.value && o.value !== pick.value)!.value;
  await act(async () => { pick.focus(); pick.value = next; pick.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => { requestAnimationFrame(() => r(null)); }); });
  const now = document.activeElement as HTMLSelectElement;
  assert.deepEqual([now.tagName, now.value], ['SELECT', next]);
  click(button('Bỏ thay đổi'));
});

test('loại hình trùng tên loại đã ngừng, ngày lễ nhập hai lần: báo rõ. Cùng tên khác ngày thì được', () => {
  const day = { key: 'a', name: 'Nghỉ bù', from: '2027-05-04', to: '2027-05-04', yearly: false }, type = { key: 'cu', name: 'Tư vấn cũ', off: true };
  const plus = (holidays: object[], types: object[] = []) => ready({ ...saved, types: [...saved.types, ...types], rules: { ...saved.rules, holidays } } as Values);
  assert.match(wrongWith(plus([], [type, { key: 'moi', name: 'tư vấn cũ' }]), saved), /trong mục Dùng lại/);
  assert.match(wrongWith(plus([day, { ...day, key: 'b' }]), saved), /nhập hai lần/);
  assert.equal(wrongWith(plus([day, { ...day, key: 'b', from: '2027-09-03', to: '2027-09-03' }]), saved), '');
});
