// @vitest-environment happy-dom
import { useState } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import type { Period } from './period';
import { button, buttons, click, clickAgain, show } from './testui';
import { PeriodPicker } from './views/PeriodPicker';

beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

function Tool({ compact }: { compact: boolean }) {
  const [value, setValue] = useState<Period | null>({ unit: 'thang', at: '2026-12-30' });
  return <PeriodPicker compact={compact} units={['thang', 'quy', 'nam']} value={value} onChange={setValue} />;
}
const label = () => document.querySelector('.period-now')!.textContent;

test('rời kỳ hiện tại không hiện thêm nút nào, nên cụm Lùi, Tiến đứng yên dưới con trỏ đang bấm', () => {
  for (const compact of [false, true]) {
    const draw = show(<Tool compact={compact} />), count = buttons().length;
    assert.isTrue(button('Hiện tại').disabled, 'đang ở kỳ hiện tại');
    click(button('Tiến'));
    assert.deepEqual([label(), buttons().length, button('Hiện tại').disabled], ['Tháng 1/2027', count, false]);
    click(button('Tiến'));
    assert.equal(label(), 'Tháng 2/2027');
    click(button('Hiện tại'));
    assert.deepEqual([label(), buttons().length, button('Hiện tại').disabled], ['Tháng 12/2026', count, true]);
    draw(null);
  }
});

test('bấm đúp một đơn vị lúc chưa chọn khoảng nào: cú thứ hai không trúng Lùi, Tiến vừa hiện ra', () => {
  const Empty = () => { const [value, setValue] = useState<Period | null>(null); return <PeriodPicker none="Tất cả" units={['thang', 'quy', 'nam']} value={value} onChange={setValue} />; };
  show(<Empty />);
  click(button('Quý'));
  clickAgain(button('Tiến'));
  assert.equal(label(), 'Quý 4/2026');
  click(button('Tiến'));
  assert.equal(label(), 'Quý 1/2027', 'cú bấm riêng thì vẫn ăn');
});
