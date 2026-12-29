import { assert, test, vi } from 'vitest';
vi.mock('./store', () => ({ autoDuties: () => {}, useStore: () => ({}) }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { presence } = await import('./present');

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

test('mở phần mềm hoặc máy ngủ dậy là đã mở máy, để máy chạy qua đêm thì không', () => {
  const p = presence(at(1, 8), true);
  assert.isTrue(p.here(at(1, 9)));
  for (let t = at(1, 8); t <= at(2, 10); t += 60_000) p.look(t);
  assert.isFalse(p.here(at(2, 10)), 'máy chạy suốt, chưa ai chạm vào');
  p.use(at(2, 10, 1));
  assert.isTrue(p.here(at(2, 10, 1)));
  p.look(at(2, 17));
  p.look(at(3, 8));
  assert.isTrue(p.here(at(3, 8)), 'máy ngủ qua đêm rồi dậy');
});

test('tự cài bản mới rồi mở lại, hoặc máy thức lúc nửa đêm, thì chưa tính', () => {
  assert.isFalse(presence(at(1, 8), false).here(at(1, 8)));
  const p = presence(at(1, 2), true);
  assert.isFalse(p.here(at(1, 8)));
});
