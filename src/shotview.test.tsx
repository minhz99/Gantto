// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test } from 'vitest';
import { button, click, focused, press, show } from './testui';
import { ShotButton } from './views/Shot';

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
