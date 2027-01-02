// @vitest-environment happy-dom
// Những chỗ nhỏ trên nhiều màn hình: chọn lại, bấm nhầm.
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { linkOf } from './connection';
import { makeSeed } from './seed';
import { replaceAll } from './store';
import { button, click, field, show, type } from './testui';
import type { Db } from './types';
import { Modal } from './ui';
import { AGAIN, Finder } from './views/Finder';
import { OpenUp } from './views/OpenUp';
import { PeoplePicker } from './views/PeoplePicker';

const NOW = '2026-12-30';
let db: Db;
const put = (next: Partial<Db>) => { db = { ...db, ...next }; act(() => replaceAll(db)); };
const text = () => document.body.textContent!;
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); localStorage.clear(); location.hash = ''; db = makeSeed(NOW); act(() => replaceAll(db)); });
afterEach(() => { vi.useRealTimers(); });

test('danh sách chọn người: tìm không ra thì nói, mở lại thì chữ tìm cũ không còn', () => {
  show(<PeoplePicker label="Người" people={[{ id: 'a', name: 'Lan' }]} value={[]} onChange={() => {}} />);
  const open = () => click(document.querySelector<HTMLElement>('.pick-open')!);
  open();
  type(field('Tìm người'), 'zzz');
  assert.include(text(), 'Không tìm thấy');
  open();
  open();
  assert.equal(field('Tìm người').value, '');
});

test('chỉ gõ vào ô tìm trong hộp thoại thì đóng được ngay, gõ vào ô khác thì vẫn hỏi', () => {
  const close = vi.fn(), draw = show(<Modal guard title="Hộp" onClose={close}><input type="search" aria-label="Tìm" /><input aria-label="Tên" /></Modal>);
  type(field('Tìm'), 'x');
  click(button('Đóng'));
  assert.equal(close.mock.calls.length, 1);
  type(field('Tên'), 'x');
  click(button('Đóng'));
  assert.equal(close.mock.calls.length, 1);
  draw(null);
});

test('hộp Tìm: kéo chọn chữ rồi thả chuột ra ngoài thì không đóng, bấm hẳn ở ngoài mới đóng. Đang chụp ảnh thì Ctrl+K không mở', () => {
  show(<Finder tabs={[]} />);
  const key = () => act(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true })); });
  const cover = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'shot-cover' }));
  key();
  assert.isNull(document.querySelector('dialog'));
  cover.remove();
  key();
  const box = document.querySelector('dialog')!, mouse = (at: Element, name: string) => act(() => { at.dispatchEvent(new MouseEvent(name, { bubbles: true })); });
  mouse(box.querySelector('input')!, 'mousedown');
  mouse(box, 'click');
  assert.ok(document.querySelector('dialog'));
  mouse(box, 'mousedown');
  mouse(box, 'click');
  assert.isNull(document.querySelector('dialog'));
});

test('hộp Tìm: máy khác xoá bớt dự án thì dòng đang chọn vẫn là dòng đó, chính nó bị xoá thì Enter không mở nhầm dòng khác', () => {
  show(<Finder tabs={[]} />);
  act(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true })); });
  const input = document.querySelector<HTMLInputElement>('dialog input')!, press = (key: string) => act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
  type(input, 'nhà máy');
  press('ArrowDown');
  press('ArrowDown');
  const chosen = () => document.querySelector('dialog [aria-selected=true] span')?.textContent, was = chosen()!, first = document.querySelector('dialog [role=option] span')!.textContent;
  put({ projects: db.projects.filter(p => p.company !== first) });
  assert.equal(chosen(), was);
  put({ projects: db.projects.filter(p => p.company !== was) });
  press('Enter');
  assert.ok(document.querySelector('dialog'));
  press('ArrowDown');
  assert.ok(chosen());
});

test('mã công ty dính dấu câu hoặc ngoặc kép vẫn nhận ra', () => {
  const code = `QLDA-${'a'.repeat(20)}.khoa_cong-khai`;
  for (const said of [code, `${code}.`, `"${code}"`, `Mã: *${code}*,`, `“${code}”`]) assert.equal(linkOf(said)?.key, 'sb_publishable_khoa_cong-khai', said);
  assert.isNull(linkOf(`${code}/them`));
});

test('mở quyền xem: đã chọn dự án mà đóng thì hỏi lại, chưa chọn thì đóng luôn', () => {
  put({ projects: db.projects.map((p, i) => (i ? p : { ...p, shared: false })) });
  const close = vi.fn(), box = () => document.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
  show(<OpenUp onClose={close} />);
  click(button('Đóng'));
  assert.equal(close.mock.calls.length, 1);
  click(box()[0]);
  click(button('Đóng'));
  assert.equal(close.mock.calls.length, 1);
});

test('tìm lại đúng người vừa mở thì trang được mở lại, không đứng yên', () => {
  const again = vi.fn(), who = db.people.find(p => db.projects.some(x => x.tech === p.id))!;
  addEventListener(AGAIN, again);
  show(<Finder tabs={[]} />);
  for (const times of [0, 1]) {
    act(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true })); });
    type(document.querySelector<HTMLInputElement>('dialog input')!, who.name);
    click([...document.querySelectorAll<HTMLElement>('dialog [role=option]')].find(x => x.textContent!.startsWith(who.name))!);
    assert.deepEqual([location.hash, again.mock.calls.length], [`#du-an/open/${who.id}`, times]);
  }
  removeEventListener(AGAIN, again);
});
