// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { show } from './testui';
import { DuePopup } from './views/Reminder';

test('thẻ nhắc: con trỏ bàn phím vào chỗ thẻ đang che thì thẻ tránh sang đầu kia, chỗ khác thì đứng yên', async () => {
  show(<main><button type="button">Bị che</button><button type="button">Ở ngoài</button><DuePopup due={[]} onOpen={() => {}} onAll={() => {}} onClose={() => {}} /></main>);
  const [under, clear] = document.querySelectorAll<HTMLElement>('main > button'), card = document.querySelector<HTMLElement>('.due-pop')!;
  const at = (el: HTMLElement, box: () => [number, number, number, number]) => vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => new DOMRect(...box()));
  at(card, () => (card.classList.contains('up') ? [1000, 76, 340, 250] : [1000, 590, 340, 250]));
  at(under, () => [1171, 640, 95, 36]);
  at(clear, () => [400, 640, 95, 36]);
  const go = async (el: HTMLElement) => { await act(async () => { el.focus(); await new Promise(r => requestAnimationFrame(r)); }); return card.classList.contains('up'); };
  assert.deepEqual([await go(clear), await go(under), await go(clear), await go(under)], [false, true, true, true]);
});
