// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { useToday } from './day';
import { useKept } from './kept';
import { makeSeed } from './seed';
import { replaceAll, update } from './store';
import { show } from './testui';
import { Overview } from './views/Overview';

let set: (v: string) => void;
function Page() { const now = useToday(), [day, setDay] = useKept('thu/ngay', now); useEffect(() => { set = setDay; }, [setDay]); return <p>{day}</p>; }
const text = () => document.querySelector('p')!.textContent;
const sleepTo = (day: number) => act(() => { vi.setSystemTime(new Date(2026, 11, day, 8)); document.dispatchEvent(new Event('visibilitychange')); });
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 28, 17), toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

test('để mở qua đêm: đang ở hôm nay thì theo ngày mới, đã chọn ngày khác thì giữ tới khi rời trang', () => {
  const draw = show(<Page key="a" />);
  sleepTo(29);
  assert.equal(text(), '2026-12-29');
  act(() => set('2026-11-05'));
  draw(<Page key="b" />);
  assert.equal(text(), '2026-11-05', 'trong ngày thì sang trang khác về vẫn nhớ');
  sleepTo(30);
  assert.equal(text(), '2026-11-05', 'đang xem dở');
  draw(<Page key="c" />);
  assert.equal(text(), '2026-12-30', 'về lại trang thì theo ngày mới');
  act(() => set('2026-10-01'));
  act(() => set('2026-12-30'));
  draw(<Page key="d" />);
  sleepTo(31);
  assert.equal(text(), '2026-12-31', 'bấm về hôm nay rồi thì cũng theo ngày mới');
});

test('Tổng quan: người đang lọc hết việc thì ô chọn vẫn ghi tên người đó, bấm Mọi người là bỏ lọc', () => {
  act(() => replaceAll(makeSeed('2026-12-28')));
  show(<Overview />);
  const pick = () => document.querySelector<HTMLSelectElement>('[aria-label="Việc của ai"]')!;
  const choose = (v: string) => act(() => { pick().value = v; pick().dispatchEvent(new Event('change', { bubbles: true })); });
  const who = pick().options[1].value, all = document.querySelectorAll('.work li').length;
  choose(who);
  act(() => update(d => ({ ...d, projects: d.projects.map(p => ({ ...p, status: 'xong' as const })) })));
  assert.equal(pick().value, who);
  act(() => replaceAll(makeSeed('2026-12-28')));
  choose('');
  assert.equal(document.querySelectorAll('.work li').length, all);
});
