// @vitest-environment happy-dom
// Hộp Thông báo trên bản web: không bao giờ đứng yên mà không nói gì.
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { button, buttons, show } from './testui';
import { Notify } from './views/Notify';

const at = vi.hoisted(() => ({ joined: 0 }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return {
    ...real,
    useStore: () => ({ ...real.useStore(), user: { id: 'u', person: 'p1', role: 'nhanvien', name: 'Lê Hữu Phúc' } }),
    backend: Promise.resolve({ pushKey: async () => 'AAAA', pushMine: async () => null, pushJoin: async () => { at.joined++; } }),
  };
});
const sub = { endpoint: 'https://day.invalid/1', options: {}, toJSON: () => ({ keys: { p256dh: 'AAAA', auth: 'AAAA' } }), unsubscribe: async () => true };
const reg = { pushManager: { getSubscription: async () => null, subscribe: async () => sub } };
/** Trình duyệt nhận được thông báo đẩy. `ready` là service worker đã cài xong. */
function browser(worker: { register: () => Promise<unknown>; ready: Promise<unknown>; getRegistration: () => Promise<unknown> }) {
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: async () => 'granted' });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: worker });
}
const never = new Promise<never>(() => {});
const errors = () => [...document.querySelectorAll('[role=alert]')].map(x => x.textContent);
const press = (name: string) => act(async () => { button(name).click(); });
beforeEach(() => { at.joined = 0; });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); Reflect.deleteProperty(navigator, 'serviceWorker'); });
async function open() { await act(async () => { show(<Notify />); }); await press('Thông báo'); }

test('bật thông báo khi phần nhận thông báo chưa tải xong: báo lỗi và bấm lại được', async () => {
  browser({ register: async () => { throw new TypeError('mất mạng'); }, ready: never, getRegistration: async () => undefined });
  await open();
  await press('Bật thông báo');
  assert.include(errors()[0], 'Kiểm tra mạng rồi thử lại.');
  assert.isFalse(button('Bật thông báo').disabled);

  browser({ register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg });
  await press('Bật thông báo');
  assert.deepEqual([errors().length, at.joined, buttons().includes('Tắt')], [0, 1, true]);
});

test('bật thông báo khi mạng quá chậm: chờ có hạn', async () => {
  browser({ register: async () => reg, ready: never, getRegistration: async () => reg });
  await open();
  vi.useFakeTimers();
  await press('Bật thông báo');
  assert.isTrue(button('Bật thông báo').disabled);
  await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
  assert.include(errors()[0], 'Kiểm tra mạng rồi thử lại.');
  assert.isFalse(button('Bật thông báo').disabled);
});

test('bấm việc khác thì câu báo của lần trước mất, đổi giờ thì chữ Đã lưu mất', async () => {
  browser({ register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg });
  await open();
  await press('Bật thông báo');
  assert.include(document.body.textContent, 'Đã lưu.');
  act(() => { const el = document.querySelector('select')!; el.value = '9'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.notInclude(document.body.textContent, 'Đã lưu.');
  await press('Gửi thử');
  assert.lengthOf(errors(), 1);
  await press('Lưu');
  assert.lengthOf(errors(), 0);
});
