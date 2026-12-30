// @vitest-environment happy-dom
// Mất mạng lúc mở trang thì phải có đường thử lại ngay tại chỗ.
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { buttons, focused, show } from './testui';
import { Accounts } from './views/Accounts';
import { Storage } from './views/Storage';

const net = vi.hoisted(() => ({ down: true }));
vi.mock('./store', async load => {
  const answer = <T,>(x: T) => async () => { if (net.down) throw new Error('Không kết nối được máy chủ.'); return x; };
  return {
    ...await load<typeof import('./store')>(),
    backend: Promise.resolve({
      openSignup: async () => false,
      users: answer([{ id: 'tk', username: 'a@vi-du.vn', name: 'Lê Hữu Phúc', role: 'dieuphoi', person: '', active: true, mustChange: false }]),
      storageUse: answer({ total: 1e8, quota: null, parts: { history: 0, snapshots: 0, projects: 0, duties: 0, other: 1e8 } }),
      health: answer({ backup: null, push: null, pull: 1e6, size: 1e8, waiting: 0 }),
    }),
  };
});
beforeEach(() => { net.down = true; });
const retries = () => [...document.querySelectorAll('button')].filter(b => b.textContent === 'Thử lại');

test('tài khoản: hỏng thì bấm Thử lại, vẫn hỏng thì con trỏ còn ở nút, được thì hiện danh sách', async () => {
  await act(async () => { show(<Accounts />); });
  assert.include(document.querySelector('[role=alert]')!.textContent, 'Không kết nối được máy chủ.');
  await act(async () => { retries()[0].focus(); retries()[0].click(); });
  assert.equal(focused(), 'Thử lại');
  net.down = false;
  await act(async () => { retries()[0].click(); });
  assert.deepEqual([retries().length, document.querySelectorAll('tbody tr').length], [0, 1]);
});

test('lưu trữ: phần nào hỏng thì phần đó có nút Thử lại', async () => {
  await act(async () => { show(<Storage />); });
  assert.equal(retries().length, 2, buttons().join(', '));
  net.down = false;
  await act(async () => { retries()[0].click(); });
  assert.equal(retries().length, 1);
  assert.exists(document.querySelector('progress'));
});
