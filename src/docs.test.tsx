// @vitest-environment happy-dom
// Nối thật giữa docs.ts, transfer.ts và giao diện. Chỉ giả máy chủ, ổ đĩa và Tauri.
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import type { User } from './access';
import { startDocs, useDocs } from './docs';
import { filesHeard } from './store';
import { show } from './testui';

const server = vi.hoisted(() => ({ asked: 0, down: false, slow: 0 }));
vi.mock('./backend', async load => ({ ...await load<object>(), DESKTOP: true }));
vi.mock('./disk', async load => ({ ...await load<object>(), tauriDisk: async () => ({ sep: '/', list: async () => [] }) }));
vi.mock('@tauri-apps/api/path', () => ({ appLocalDataDir: async () => 'may/', downloadDir: async () => 'tai/' }));
vi.mock('./store', async load => ({ ...await load<object>(), backend: Promise.resolve({ docs: async () => { server.asked++; const down = server.down; await new Promise(r => { setTimeout(r, server.slow); }); if (down) throw new Error('Mất kết nối.'); return { hub: null, list: [] }; } }) }));

const Panel = ({ name }: { name: string }) => <p>{name}: {useDocs().docs ? 'có danh sách' : 'đang tải'}</p>;
const wait = () => act(() => new Promise(r => { setTimeout(r, 20); }));
/** Máy chủ báo có hồ sơ mới. Trả về số lần máy này tải lại. */
const heard = async () => { const was = server.asked; filesHeard.forEach(f => f('ho-so')); await wait(); return server.asked - was; };
const drawn = async (draw: () => void) => { const was = server.asked; draw(); await wait(); return server.asked - was; };

test('chỉ tải lại danh sách hồ sơ khi có chỗ đang hiện, vừa mở ra mà danh sách đang cũ thì tải ngay', async () => {
  const stop = startDocs({ id: 'u1', name: 'A', role: 'dieuphoi' } as User);
  await vi.waitFor(() => assert.equal(server.asked, 1, 'lượt hỏi lúc mở phần mềm'));
  await wait();
  assert.equal(await heard(), 0, 'không trang nào hiện hồ sơ');

  let draw!: (next: React.ReactNode) => void;
  assert.equal(await drawn(() => { draw = show(<Panel key="1" name="Hồ sơ" />); }), 1, 'mở ra lúc danh sách đang cũ');
  assert.include(document.body.textContent, 'Hồ sơ: có danh sách');
  assert.equal(await drawn(() => draw(<Panel key="2" name="Khách hàng" />)), 0, 'sang trang khác, không có gì mới');
  assert.equal(await heard(), 1, 'đang xem');

  draw(<><Panel key="2" name="Khách hàng" /><Panel key="3" name="Lưu trữ" /></>);
  draw(<Panel key="3" name="Lưu trữ" />);
  assert.equal(await heard(), 1, 'đóng một trong hai chỗ thì vẫn còn chỗ đang xem');
  draw(null);
  assert.equal(await heard(), 0, 'đóng hết');

  server.down = true;
  assert.equal(await drawn(() => draw(<Panel key="4" name="Hồ sơ" />)), 1, 'mở ra lúc mất mạng thì tải hỏng');
  server.down = false;
  draw(null);
  assert.equal(await drawn(() => draw(<Panel key="5" name="Hồ sơ" />)), 1, 'lần trước tải hỏng thì danh sách vẫn đang cũ');
  assert.equal(await drawn(() => draw(<Panel key="6" name="Khách hàng" />)), 0, 'tải được rồi thì thôi');
  draw(null);

  Object.assign(server, { down: true, slow: 150 });
  assert.equal(await drawn(() => draw(<Panel key="7" name="Hồ sơ" />)), 0, 'danh sách còn mới');
  const was = server.asked;
  assert.equal(await heard(), 1, 'lượt này đang chờ và sẽ hỏng');
  draw(null);
  assert.equal(await drawn(() => { draw(<Panel key="8" name="Lưu trữ" />); server.down = false; }), 0, 'mở ra lúc lượt đó còn đang chờ');
  await vi.waitFor(() => assert.equal(server.asked, was + 2, 'lượt đó hỏng thì tải lại ngay, không chờ tới giờ'));
  await act(() => new Promise(r => { setTimeout(r, 400); }));
  assert.equal(server.asked, was + 2, 'tải được rồi thì thôi');

  assert.equal(await heard(), 1, 'lượt này đang chờ và sẽ được');
  draw(null);
  draw(<Panel key="9" name="Hồ sơ" />);
  await act(() => new Promise(r => { setTimeout(r, 400); }));
  assert.equal(server.asked, was + 3, 'lượt đang chờ đã đủ mới, không tải thêm');
  draw(null);
  stop();
});
