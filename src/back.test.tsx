// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { watchBack } from './back';
import { button, click, field, show, type } from './testui';
import { dropMenu, MenuHost } from './menu';
import { Modal } from './ui';

/** Lịch sử duyệt web giả: trang giả của bộ kiểm thử không lùi trang được. */
let pages: ({ at?: number } | null)[] = [null], now = 0;
const turned = vi.fn();
const fire = () => act(() => { dispatchEvent(new Event('hashchange')); });
const go = (by: number) => { now += by; void Promise.resolve().then(fire); };
const visit = () => { pages = [...pages.slice(0, now + 1), null]; now++; fire(); };
const back = async (by = -1) => { now += by; fire(); await act(async () => {}); };
vi.stubGlobal('history', { get state() { return pages[now]; }, replaceState: (s: { at: number }) => { pages[now] = s; }, go });
watchBack();
beforeEach(() => { visit(); visit(); addEventListener('hashchange', turned); turned.mockClear(); });
afterEach(() => removeEventListener('hashchange', turned));

const title = () => document.querySelector('dialog h2')?.textContent;

test('đang gõ trong hộp thoại mà lùi trang thì ở lại trang và hỏi có bỏ thay đổi không', async () => {
  const close = vi.fn(), stay = now;
  show(<Modal title="Thêm người" guard onClose={close}><label>Họ tên<input /></label></Modal>);
  type(field('Họ tên'), 'Trần Gia Bảo');
  await back();
  assert.deepEqual([now, turned.mock.calls.length, close.mock.calls.length, title(), field('Họ tên').value], [stay, 0, 0, 'Chưa lưu thay đổi', 'Trần Gia Bảo']);
  click(button('Sửa tiếp'));
  await back();
  click(button('Bỏ thay đổi'));
  assert.deepEqual([now, close.mock.calls.length], [stay, 1]);
});

test('hộp thoại chưa sửa gì thì lùi trang là đóng hộp, lùi lần nữa mới sang trang trước', async () => {
  const stay = now, close = vi.fn(), draw = show(<Modal title="Chuyến đi" onClose={() => { close(); draw(null); }}>...</Modal>);
  await back();
  assert.deepEqual([now, turned.mock.calls.length, close.mock.calls.length, title()], [stay, 0, 1, undefined]);
  await back();
  assert.deepEqual([now, turned.mock.calls.length], [stay - 1, 1]);
});

test('tiến trang lúc mở hộp thoại cũng ở lại, còn bấm sang trang mới thì vẫn đi', async () => {
  await back();
  turned.mockClear();
  const stay = now, close = vi.fn();
  show(<Modal title="Chuyến đi" onClose={close}>...</Modal>);
  await back(1);
  assert.deepEqual([now, turned.mock.calls.length, close.mock.calls.length], [stay, 0, 1]);
  visit();
  assert.deepEqual([now, turned.mock.calls.length, close.mock.calls.length], [stay + 1, 1, 1]);
});

test('menu đang mở mà lùi trang thì chỉ đóng menu, lùi lần nữa mới sang trang trước', async () => {
  const stay = now;
  show(<><MenuHost /><button type="button" onClick={e => dropMenu(e, 'Tài khoản', [{ label: 'Một', run: () => {} }])}>Tên</button></>);
  click(button('Tên'));
  assert.ok(document.querySelector('[role=menu]'));
  await back();
  assert.deepEqual([now, turned.mock.calls.length, document.querySelector('[role=menu]')], [stay, 0, null]);
  await back();
  assert.deepEqual([now, turned.mock.calls.length], [stay - 1, 1]);
});

test('đang khoá mà lùi trang: hộp thoại nằm dưới màn hình khoá còn nguyên', async () => {
  const close = vi.fn(), stay = now;
  show(<><dialog open className="lock" aria-label="Đã khoá" onCancel={e => e.preventDefault()} /><Modal title="Sao lưu" onClose={close}><p>Nội dung</p></Modal></>);
  await back();
  assert.deepEqual([now, close.mock.calls.length, title()], [stay, 0, 'Sao lưu']);
});
