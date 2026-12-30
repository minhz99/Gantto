import { afterEach, assert, test, vi } from 'vitest';
import { setUp } from './install';
import { fakeCall, fakeSend, SAMPLE_TOKEN } from './preview';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

test('bản xem thử: cài tới bước cuối mà không gọi ra mạng', async () => {
  vi.useFakeTimers();
  const real = vi.fn(async () => { throw new TypeError('mất mạng'); }), steps: string[] = [];
  vi.stubGlobal('fetch', real);
  const done = setUp({ target: { name: 'Công ty Thử', organization: '' }, admin: { name: 'Sếp', email: 'sep@vi-du.vn', password: '123456' } },
    { call: fakeCall(SAMPLE_TOKEN), sources: { migrations: [], accounts: '' }, send: fakeSend, on: s => steps.push(s), wait: async () => {} }, () => {});
  await vi.runAllTimersAsync();
  assert.match((await done).url, /^https:/);
  assert.equal(steps.at(-1), 'lock');
  assert.equal(real.mock.calls.length, 0);
});
