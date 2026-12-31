// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { makeSeed } from './seed';
import { holidayOn, settingsOf } from './settings';
import { hasDraft } from './draft';
import { refusedHeard, replaceAll, undo, update, useStore } from './store';
import { button, buttons, click, field, focused, show, type } from './testui';
import type { Settings as Values } from './types';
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
