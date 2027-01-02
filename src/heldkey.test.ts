// @vitest-environment happy-dom
import { assert, test, vi } from 'vitest';
import { watchHeldKey } from './heldkey';

test('giữ Enter: con trỏ đã sang nút khác thì nhịp lặp không bấm nút đó, còn ở nút cũ thì vẫn lặp', () => {
  watchHeldKey();
  const [a, b] = ['a', 'b'].map(() => document.body.appendChild(document.createElement('button'))), heard = vi.fn();
  b.addEventListener('keydown', heard);
  const press = (el: HTMLElement, repeat: boolean) => { const e = new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
  assert.deepEqual([press(a, false), press(a, true), press(b, true), heard.mock.calls.length], [false, false, true, 0]);
  assert.deepEqual([press(b, false), press(b, true), heard.mock.calls.length], [false, false, 2]);
});
