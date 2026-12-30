// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { makeSeed } from './seed';
import { holidayOn, settingsOf } from './settings';
import { replaceAll, useStore } from './store';
import { button, buttons, click, field, show, type } from './testui';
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
