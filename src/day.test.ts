import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { watchDay } from './day';
import { today } from './logic';

const page = new EventTarget();
beforeEach(() => { vi.stubGlobal('document', page); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('để mở qua nửa đêm thì thấy ngày mới trong vòng một phút', () => {
  vi.setSystemTime(new Date(2026, 11, 30, 23, 59, 30));
  let shown = today();
  const stop = watchDay(() => { shown = today(); });
  assert.equal(shown, '2026-12-30');
  vi.advanceTimersByTime(60_000);
  assert.equal(shown, '2026-12-31');
  stop();
});

test('điện thoại ngủ cả đêm, mở lại là thấy ngày mới ngay, không chờ hẹn giờ', () => {
  vi.setSystemTime(new Date(2026, 11, 30, 23, 50));
  let shown = today();
  const stop = watchDay(() => { shown = today(); });
  vi.setSystemTime(new Date(2026, 11, 31, 7, 50)); // hẹn giờ đứng yên trong lúc máy ngủ
  assert.equal(shown, '2026-12-30');
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(shown, '2026-12-31');
  stop();
  vi.setSystemTime(new Date(2027, 0, 1, 8, 0));
  page.dispatchEvent(new Event('visibilitychange'));
  vi.advanceTimersByTime(120_000);
  assert.equal(shown, '2026-12-31', 'đã ngừng nghe');
});
