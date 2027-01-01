// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, assert, test, vi } from 'vitest';
import { makeSeed } from './seed';
import { replaceAll } from './store';
import { press, show } from './testui';
import { usePeek } from './views/Peek';

afterEach(() => { vi.useRealTimers(); });

test('thẻ khi rê chuột: bấm Escape thì tắt, chuột còn đứng đó thì không tự hiện lại', () => {
  vi.useFakeTimers();
  function Cell() { const peek = usePeek(); return <div data-cell onPointerOver={e => peek.point({ pointerType: 'mouse', buttons: 0 }, e.currentTarget, () => 'Dệt Sông Xanh')}>{peek.card}</div>; }
  show(<Cell />);
  const over = () => act(() => { document.querySelector('[data-cell]')!.dispatchEvent(new Event('pointerover', { bubbles: true })); vi.advanceTimersByTime(300); }), cards = () => document.querySelectorAll('.peek').length;
  over();
  assert.equal(cards(), 1);
  press('Escape');
  assert.equal(cards(), 0);
  over();
  assert.equal(cards(), 0);
});

test('thẻ khi rê chuột: dữ liệu vừa đổi thì thẻ đang hiện là bản cũ nên tắt', () => {
  vi.useFakeTimers();
  function Cell() { const peek = usePeek(); return <div data-cell onPointerOver={e => peek.point({ pointerType: 'mouse', buttons: 0 }, e.currentTarget, () => 'Dệt Sông Xanh')}>{peek.card}</div>; }
  show(<Cell />);
  act(() => { document.querySelector('[data-cell]')!.dispatchEvent(new Event('pointerover', { bubbles: true })); vi.advanceTimersByTime(300); });
  assert.equal(document.querySelectorAll('.peek').length, 1);
  act(() => replaceAll(makeSeed('2026-12-30')));
  assert.equal(document.querySelectorAll('.peek').length, 0);
});
