// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { button, click, focused, press, show } from './testui';
import { ShotButton } from './views/Shot';

const at = vi.hoisted(() => ({ pick: (_: boolean) => {}, tries: 0 }));
vi.mock('./shot', async load => ({ ...await load<typeof import('./shot')>(), shoot: async () => new Blob(['x']) }));
vi.mock('./pictures', () => ({ shotsDir: async () => 'E:/Anh', saveShot: async () => { if (!at.tries++) throw new Error('hỏng'); return 'D:/Anh/a.png'; }, pickShots: () => new Promise<boolean>(r => { at.pick = r; }) }));

test('chụp ảnh: Tab đi quanh hai nút của lớp chụp, không ra các nút bị che, Escape trả con trỏ về nút Chụp', () => {
  document.elementsFromPoint ??= () => [];
  show(<main><button type="button">Nút của trang</button><ShotButton label="Dự án" /></main>);
  click(button('Chụp'));
  const tab = (shiftKey = false) => { act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true })); }); return focused(); };
  assert.equal(focused(), 'Cả trang');
  assert.deepEqual([tab(), tab(), tab(true)], ['Huỷ', 'Cả trang', 'Huỷ']);
  press('Escape');
  assert.equal(focused(), 'Chụp');
});

test('đang chọn thư mục khác thì thẻ báo ảnh chụp không tự tắt', async () => {
  vi.useFakeTimers();
  URL.createObjectURL ??= () => 'blob:x';
  URL.revokeObjectURL ??= () => {};
  show(<main><ShotButton label="Dự án" /></main>);
  click(button('Chụp'));
  await act(async () => { button('Cả trang').click(); await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { button('Lưu file').click(); await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { button('Chọn thư mục khác').click(); await vi.advanceTimersByTimeAsync(30_000); });
  assert.include(document.body.textContent, 'Không lưu được vào E:/Anh');
  await act(async () => { at.pick(true); await vi.advanceTimersByTimeAsync(0); });
  assert.include(document.body.textContent, 'Đã lưu vào thư mục');
  const point = (to: 'over' | 'out') => act(() => { document.querySelector('.shot-done')!.dispatchEvent(new MouseEvent(`mouse${to}`, { bubbles: true })); });
  point('over');
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  assert.ok(document.querySelector('.shot-done'), 'con trỏ đang ở trên thẻ');
  point('out');
  await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
  assert.isNull(document.querySelector('.shot-done'));
  vi.useRealTimers();
});

test('bấm đúp nút Chụp thì chỉ mở lớp chụp, không chụp luôn', async () => {
  show(<main><ShotButton label="Dự án" /></main>);
  click(button('Chụp'));
  act(() => { button('Cả trang').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 })); });
  const cover = document.querySelector<HTMLElement>('.shot-cover')!;
  cover.setPointerCapture ??= () => {};
  await act(async () => { for (const name of ['pointerdown', 'pointerup']) cover.dispatchEvent(new PointerEvent(name, { bubbles: true, button: 0, clientX: 9, clientY: 9 })); });
  assert.ok(document.querySelector('.shot-cover'));
  assert.isNull(document.querySelector('.shot-done'));
});

test('Chép lại vẫn hỏng thì nói ra, đóng thẻ trong lúc đang chép thì thẻ không hiện lại', async () => {
  let fail = () => {};
  vi.stubGlobal('ClipboardItem', class {});
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: async () => { throw new Error('chặn'); } } });
  show(<main><ShotButton label="Dự án" /></main>);
  click(button('Chụp'));
  await act(async () => { button('Cả trang').click(); });
  await vi.waitFor(() => act(async () => { button('Chép lại'); }));
  await act(async () => { button('Chép lại').click(); });
  assert.include(document.body.textContent, 'Vẫn chưa chép được');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: () => new Promise<void>((_, no) => { fail = () => no(new Error('chặn')); }) } });
  await act(async () => { button('Chép lại').click(); });
  click(button('Đóng'));
  await act(async () => { fail(); });
  assert.isNull(document.querySelector('.shot-done'));
  vi.unstubAllGlobals();
});
