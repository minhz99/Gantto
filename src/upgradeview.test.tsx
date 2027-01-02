// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { ApiError } from './backend';
import { button, buttons, click, show, type } from './testui';
import { Upgrade } from './views/Start';

const LOST = 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
const at = vi.hoisted(() => ({ have: '', runs: 0, opened: 0, lose: '', stale: false, slow: false, stop: (_: Error) => {} }));
vi.mock('./cloud', () => ({
  schemaVersion: async () => at.have,
  upgradeDatabase: async () => { at.runs++; at.have = '2_moi'; if (at.lose === 'nâng cấp') { at.lose = ''; throw new ApiError(0, LOST); } return 1; },
}));
vi.mock('./install', async load => { const real = await load<typeof import('./install')>(); return { ...real, upgrade: (...a: Parameters<typeof real.upgrade>) => (at.slow ? new Promise((_, no) => { at.stop = no; }) : real.upgrade(...a)), sources: async () => ({ accounts: '', migrations: [{ name: '1_cu', sql: '' }, { name: '2_moi', sql: '' }], signatures: { '2_moi': 'x' } }) }; });
vi.mock('./store', async load => ({
  ...await load<typeof import('./store')>(), enter: async () => { at.opened++; },
  backend: Promise.resolve({ me: async () => { if (at.lose === 'hỏi lại') { at.lose = ''; throw new ApiError(0, LOST); } return { user: null, upgrade: at.stale || at.have !== '2_moi' }; } }),
}));
beforeEach(() => { vi.useFakeTimers(); Object.assign(at, { have: '1_cu', runs: 0, opened: 0, lose: '', stale: false, slow: false }); });
afterEach(() => { vi.useRealTimers(); });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const told = () => document.querySelector('[role=alert]')?.textContent;

test('database nâng cấp xong mới mất mạng: bấm Thử lại hoặc để máy tự thử thì vào luôn, không đòi mã truy cập', async () => {
  for (const [lose, again] of [['nâng cấp', () => { click(button('Thử lại')); return wait(50); }], ['hỏi lại', () => wait(60_000)]] as const) {
    Object.assign(at, { have: '1_cu', runs: 0, opened: 0, lose });
    const draw = show(<Upgrade key={lose} />);
    await wait(50);
    assert.deepEqual([told(), at.opened], [LOST, 0], lose);
    await again();
    assert.deepEqual([at.runs, at.opened], [1, 1], lose);
    draw(null);
  }
});

test('nâng cấp xong mà máy chủ mãi chưa thấy bảng mới: hiện ô dán mã, không đứng mãi ở "Đang nâng cấp"', async () => {
  at.stale = true;
  show(<Upgrade />);
  await wait(20_000);
  assert.include(buttons(), 'Nâng cấp');
});

test('lần đầu mất mạng, sau đó dán mã hỏng: chỉ còn một câu báo của lần vừa bấm', async () => {
  at.lose = 'nâng cấp';
  show(<Upgrade />);
  await wait(50);
  assert.equal(told(), LOST);
  type(document.querySelector('input')!, 'Mật khẩu tạm: Xyz');
  act(() => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await wait(50);
  assert.deepEqual([...document.querySelectorAll('[role=alert]')].map(x => /chưa phải mã/.test(x.textContent!)), [true]);
});

test('đăng xuất trong lúc đang nâng cấp: xong việc thì không mở lại phần mềm', async () => {
  at.stale = true;
  const draw = show(<Upgrade />);
  await wait(2000);
  draw(null);
  await wait(20_000);
  assert.deepEqual([at.runs, at.opened], [1, 0]);
});

test('đang nâng cấp bằng mã thì máy không tự thử chen vào, hỏng rồi mới tự thử tiếp', async () => {
  Object.assign(at, { lose: 'nâng cấp', slow: true });
  show(<Upgrade />);
  await wait(50);
  at.have = '1_cu';
  type(document.querySelector('input')!, 'sbp_x');
  act(() => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await wait(70_000);
  assert.equal(at.runs, 1);
  await act(async () => { at.stop(new ApiError(0, LOST)); });
  await wait(61_000);
  assert.deepEqual([at.runs, at.opened], [2, 1]);
});
