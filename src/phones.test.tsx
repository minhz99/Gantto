// @vitest-environment happy-dom
// Hộp Điện thoại: máy chủ xoá mã ngay khi điện thoại vào, y như khi mã hết hạn. Máy tính phải phân biệt được hai trường hợp.
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import type { Pairing, Phone } from './backend';
import { button, clickAgain, field, show, type } from './testui';
import { Phones } from './views/Phones';

const server = vi.hoisted(() => ({ pair: null as Pairing | null, phones: [] as Phone[], sent: [] as unknown[], deny: false, onAllow: async () => {} }));
vi.mock('./store', async load => ({
  ...await load<typeof import('./store')>(),
  backend: Promise.resolve({
    phones: async () => server.phones, pairStart: async () => 'ma', pairState: async () => server.pair,
    pairAnswer: async (_: string, number: string, allow: boolean) => { server.sent.push([number, allow]); if (allow) await server.onAllow(); else if (server.deny) throw new Error('Mất mạng.'); },
  }),
}));
const old = { id: 'cu', device: 'iPad', at: '2026-12-01T00:00:00Z' }, fresh = { id: 'moi', device: 'iPhone', at: '2026-12-30T00:00:00Z' };
beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(server, { pair: { device: 'iPhone', number: '482', allowed: false }, phones: [old], sent: [], onAllow: async () => {} });
  return () => { vi.useRealTimers(); };
});
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const title = () => document.querySelector('.pair-title')?.textContent;
const open = async () => {
  let draw!: ReturnType<typeof show>;
  await act(async () => { draw = show(<Phones site="https://vi-du.workers.dev/" onClose={() => {}} />); });
  await wait(0);
  assert.equal(title(), 'iPhone đang xin vào');
  type(field('Gõ số'), '482');
  return draw;
};
const enter = () => act(async () => { document.querySelector('form')!.requestSubmit(); });

test('điện thoại vào xong giữa hai lần hỏi thì báo đã nối, không báo mã hết hạn', async () => {
  await open();
  await enter();
  server.pair = null;
  await wait(1500);
  assert.equal(title(), 'Đang mở trên iPhone...', 'mã đã được dùng nhưng điện thoại chưa đăng nhập xong');
  server.phones = [fresh, old];
  await wait(1500);
  assert.equal(title(), 'Đã nối iPhone');
});

test('cho vào rồi mà điện thoại mất mạng tới lúc mã hết hạn thì không báo đã nối', async () => {
  await open();
  await enter();
  server.pair = { device: 'iPhone', number: '482', allowed: true };
  await wait(3000);
  server.pair = null;
  await wait(30_000);
  assert.equal(title(), 'Mã đã hết hạn');
});

test('chưa cho vào mà mã hết hạn thì báo ngay', async () => {
  await open();
  server.pair = null;
  await wait(1500);
  assert.equal(title(), 'Mã đã hết hạn');
});

test('máy chủ trả lời chậm: chỉ gửi một lần, điện thoại vào trước thì vẫn báo đã nối, đóng hộp không từ chối điện thoại', async () => {
  let done = () => {};
  server.onAllow = () => new Promise(r => { done = r; });
  await open();
  await enter();
  clickAgain(button('Cho vào'));
  await enter();
  assert.deepEqual(server.sent, [['482', true]]);
  server.pair = null;
  server.phones = [fresh, old];
  await wait(1500);
  assert.equal(title(), 'Đã nối iPhone');
  await act(async () => done());
  assert.equal(title(), 'Đã nối iPhone');
});

test('bấm Cho vào rồi đóng hộp ngay thì điện thoại không bị từ chối', async () => {
  const draw = await open();
  server.onAllow = () => new Promise(() => {});
  await enter();
  await act(async () => { draw(<></>); });
  await wait(0);
  assert.deepEqual(server.sent, [['482', true]]);
});

test('gõ sai số rồi bấm Không phải tôi: câu báo sai số không ở lại cạnh câu báo mới', async () => {
  server.onAllow = async () => { throw new Error('Số chưa đúng.'); };
  await open();
  await enter();
  assert.include(document.body.textContent, 'Số chưa đúng.');
  server.deny = true;
  await act(async () => { button('Không phải tôi').click(); });
  assert.notInclude(document.body.textContent, 'Số chưa đúng.');
  assert.include(document.body.textContent, 'Mất mạng.');
  server.deny = false;
});
