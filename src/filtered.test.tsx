// @vitest-environment happy-dom
// Đang lọc mà thêm hoặc sửa: dòng vừa lưu không được biến mất mà không nói gì.
import { act } from 'react';
import { assert, beforeEach, test } from 'vitest';
import { makeSeed } from './seed';
import { replaceAll, useStore } from './store';
import { button, click, field, show, type } from './testui';
import { People } from './views/People';
import { Projects } from './views/Projects';

const Said = () => <p id="said">{useStore().said?.text}</p>;
const said = () => document.querySelector('#said')!.textContent;
const save = () => act(() => { document.querySelector('dialog form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
const pick = (name: string, value: string) => act(() => { const el = field(name); el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); });
beforeEach(() => { location.hash = ''; localStorage.clear(); localStorage.setItem('quan-ly-du-an/goc-nhin', 'table'); act(() => replaceAll(makeSeed('2026-12-30'))); });

test('Nhân sự: lọc bộ phận rồi thêm người thì bộ phận chọn sẵn theo bộ lọc, người mới luôn hiện', () => {
  show(<><Said /><People /></>);
  pick('Bộ phận', 'KD');
  click(button('Thêm người'));
  const unit = document.querySelector<HTMLSelectElement>('dialog select')!;
  assert.equal(unit.value, 'KD');
  act(() => { unit.value = 'KT'; unit.dispatchEvent(new Event('change', { bubbles: true })); });
  type(document.querySelector<HTMLInputElement>('dialog input')!, 'Người Mới');
  save();
  assert.include(document.querySelector('table.people')!.textContent, 'Người Mới');
});

test('Nhân sự: đang tìm mà đổi tên thì báo đã lưu', () => {
  show(<><Said /><People /></>);
  type(field('Tìm người'), 'Trần Gia Bảo');
  click(button('Trần Gia Bảo'));
  type(document.querySelector<HTMLInputElement>('dialog input')!, 'Lê Văn An');
  save();
  assert.equal(said(), 'Đã lưu Lê Văn An');
});

/** Chọn khách khác với khách đang ghi. */
const client = (not: string) => {
  click(document.querySelector<HTMLElement>('dialog .pick-open')!);
  const one = [...document.querySelectorAll<HTMLElement>('.pick-one')].find(x => x.querySelector('span')!.textContent !== not)!, name = one.querySelector('span')!.textContent!;
  click(one);
  return name;
};
const rows = () => [...document.querySelectorAll('main [data-project]')].length;

test('Dự án: đang tìm mà thêm dự án thì bỏ lọc, dự án mới hiện ra', () => {
  show(<main><Said /><Projects /></main>);
  const all = rows();
  type(field('Tìm dự án'), 'không có ai tên này');
  assert.equal(rows(), 0);
  click(button('Thêm dự án'));
  client('');
  save();
  assert.isNull(document.querySelector('dialog'), 'lưu xong thì biểu mẫu đóng');
  assert.equal(field('Tìm dự án').value, '');
  assert.isAbove(rows(), all);
});

test('Dự án: đang tìm mà đổi khách thì báo đã lưu', () => {
  show(<main><Said /><Projects /></main>);
  const link = document.querySelector<HTMLElement>('main [data-project] .link')!, was = link.textContent!;
  type(field('Tìm dự án'), was);
  click(document.querySelector<HTMLElement>('main [data-project] .link')!);
  const name = client(was);
  save();
  assert.equal(said(), `Đã lưu ${name}`);
});
