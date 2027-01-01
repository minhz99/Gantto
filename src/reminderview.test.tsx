// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { field, show, type } from './testui';
import { DuePopup, ReminderForm, timeOf } from './views/Reminder';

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

test('giờ báo: gõ kiểu nào cũng ra 24 giờ, gõ sai thì về giờ cũ', () => {
  assert.deepEqual(['8', '830', '8h30', '08:30', '8:', '24:00', '8:75', 'sáng', ''].map(timeOf), ['08:00', '08:30', '08:30', '08:30', '08:00', '', '', '', '']);
  show(<ReminderForm user={{ id: 'u', username: 'u', name: 'U', role: 'dieuphoi', person: '', mustChange: false }} />);
  const box = () => field('Giờ báo hằng ngày'), leave = () => act(() => { box().dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
  const was = box().value;
  type(box(), '1730');
  leave();
  assert.equal(box().value, '17:30');
  type(box(), '99');
  assert.equal(box().getAttribute('aria-invalid'), 'true');
  leave();
  assert.deepEqual([box().value, box().getAttribute('aria-invalid'), was !== '17:30'], ['17:30', null, true]);
});
