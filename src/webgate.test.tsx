// @vitest-environment happy-dom
// Mã QR hỏng ở bản web, lúc điện thoại đang đăng nhập và lúc chưa.
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { button, click, show } from './testui';
import { WebGate } from './views/Web';

const at = vi.hoisted(() => ({ phase: 'login', user: null as unknown, unsaved: 0, told: [] as string[] }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), CLOUD: { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'k', target: 'app' } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, tell: (x: string) => { at.told.push(x); }, useStore: () => ({ ...real.useStore(), phase: at.phase, user: at.user, unsaved: at.unsaved }),
    backend: Promise.resolve({ pairScan: () => Promise.reject(new Error('Mã đã dùng.')) }) };
});
vi.mock('./views/Overview', () => ({ Overview: () => <p>Trong phần mềm</p> }));
beforeEach(() => { at.told = []; });
/** Mở trang từ liên kết trong mã QR rồi chờ máy chủ trả lời. */
const scan = async () => {
  location.hash = `#noi=${'A'.repeat(43)}`;
  const draw = show(<WebGate />);
  await act(() => new Promise(r => setTimeout(r, 20)));
  return draw;
};

test('đang đăng nhập mà mở lại mã đã dùng: vào thẳng phần mềm, có câu báo', async () => {
  Object.assign(at, { phase: 'ready', user: { id: 'u', name: 'Trang', role: 'nhanvien' } });
  await scan();
  assert.include(document.body.textContent, 'Trong phần mềm');
  assert.deepEqual(at.told, ['Mã đã dùng.']);
});

test('chưa đăng nhập mà mã đã dùng: hiện câu báo và nút quét lại', async () => {
  Object.assign(at, { phase: 'login', user: null });
  await scan();
  assert.equal(document.querySelector('[role=alert]')!.textContent, 'Mã đã dùng.');
  assert.isNotNull(button('Quét mã QR'));
  assert.isEmpty(at.told);
});

test('đăng xuất khi chấm công còn chờ gửi: hỏi lại có nói, và màn hình quét mã nhắc', async () => {
  Object.assign(at, { phase: 'ready', user: { id: 'u', name: 'Trang', role: 'nhanvien' }, unsaved: 2 });
  const draw = show(<WebGate />), pick = () => [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(x => x.textContent!.startsWith('Đăng xuất'))!;
  click(button('Tài khoản Trang'));
  click(pick());
  assert.include(document.querySelector('.menu')!.textContent, 'Còn 2 thay đổi chưa gửi');
  at.phase = 'login';
  draw(<WebGate key="2" />);
  assert.equal(document.querySelector('.warn')!.textContent, 'Còn 2 thay đổi chưa gửi. Vào lại đúng tài khoản cũ để gửi tiếp.');
});
