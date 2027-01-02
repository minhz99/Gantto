// @vitest-environment happy-dom
// Khôi phục là thay hết dữ liệu của công ty, nên bấm Huỷ lúc nào còn kịp là phải dừng thật.
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { makeSeed } from './seed';
import { button, buttons, click, field, show, type } from './testui';
import { Backup, OpenFile } from './views/Backup';

const wait = vi.hoisted(() => ({ done: () => {}, old: null as unknown, put: [] as unknown[], lost: false, sure: false, key: null as unknown }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), CLOUD: { url: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co', key: 'sb_publishable_thu' } }));
vi.mock('./store', async load => ({
  ...await load<typeof import('./store')>(),
  replaceAll: (db: unknown) => { wait.put.push(db); },
  backend: Promise.resolve({
    snapshots: async () => { if (wait.lost) throw new Error('Mất mạng.'); return [{ id: 7, at: '2026-12-29T03:00:00Z', kind: 'manual', projects: 1 }]; },
    readSnapshot: async () => wait.old,
    takeSnapshot: () => new Promise<void>(done => { wait.done = done; }),
    backupKey: async () => wait.key,
    setBackupKey: async (k: unknown) => { wait.key = k; if (!wait.sure) throw new Error('Mất kết nối.'); },
  }),
}));

test('bấm Huỷ lúc đang thay dữ liệu thì dữ liệu hiện tại còn nguyên', async () => {
  wait.old = makeSeed('2026-12-30');
  await act(async () => { show(<Backup onClose={() => {}} />); });
  const start = async () => {
    const list = field('Bản sao lưu') as unknown as HTMLSelectElement;
    act(() => { list.value = '7'; list.dispatchEvent(new Event('change', { bubbles: true })); });
    act(() => button('Khôi phục').click());
    await vi.waitFor(() => assert.equal(document.querySelector('dialog h2')!.textContent, 'Thay toàn bộ dữ liệu?'));
    await act(async () => { button('Thay toàn bộ dữ liệu').click(); });
    assert.isTrue(button('Đang thay').disabled);
  };
  await start();
  click(button('Huỷ'));
  await act(async () => { wait.done(); });
  assert.deepEqual(wait.put, []);
  await start();
  await act(async () => { wait.done(); });
  assert.equal(wait.put.length, 1);
});

test('đặt khoá khôi phục mà mất câu trả lời: đóng hộp khoá thì hỏi lại, thấy khoá máy chủ đã nhận', async () => {
  await act(async () => { show(<Backup onClose={() => {}} />); });
  click(button('Tạo khoá khôi phục'));
  await vi.waitFor(() => assert.ok(document.querySelector('.issued.key')));
  type(field('Gõ lại 4 ký tự'), document.querySelector('.issued.key')!.textContent!.slice(-4));
  await act(async () => { button('Tôi đã cất khoá').click(); });
  await vi.waitFor(() => assert.include(document.body.textContent, 'Mất kết nối.'));
  await act(async () => { [...document.querySelectorAll<HTMLButtonElement>('dialog')].at(-1)!.querySelector<HTMLButtonElement>('header button')!.click(); });
  if (buttons().includes('Bỏ thay đổi')) await act(async () => { button('Bỏ thay đổi').click(); });
  await vi.waitFor(() => assert.include(buttons(), 'Đổi khoá'));
});

test('đã sao lưu xong mà tải lại danh sách hỏng thì vẫn nói là đã sao lưu, kèm nút thử lại danh sách', async () => {
  await act(async () => { show(<Backup onClose={() => {}} />); });
  await act(async () => { button('Sao lưu ngay').click(); });
  wait.lost = true;
  await act(async () => { wait.done(); });
  assert.include(document.body.textContent, 'Đã sao lưu.');
  assert.include(document.body.textContent, 'Mất mạng.');
  wait.lost = false;
  await act(async () => { button('Thử lại').click(); });
  assert.notInclude(document.body.textContent, 'Mất mạng.');
});

test('file sao lưu bị ghi đè sau khi chọn thì báo bằng tiếng Việt', async () => {
  show(<OpenFile settings={[]} onOpen={() => {}} />);
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(input, 'files', { value: [{ name: 'a.json', arrayBuffer: async () => { throw new DOMException('The requested file could not be read', 'NotReadableError'); } }] });
  act(() => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await act(async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  assert.match(document.querySelector('[role=alert]')!.textContent!, /Không đọc được file này/);
});

test('đặt khoá xong thì câu báo nằm ngay trong phần Khoá khôi phục, không ở đầu hộp đã cuộn khuất', async () => {
  Object.assign(wait, { key: null, sure: true });
  await act(async () => { show(<Backup onClose={() => {}} />); });
  click(button('Tạo khoá khôi phục'));
  await vi.waitFor(() => assert.ok(document.querySelector('.issued.key')));
  type(field('Gõ lại 4 ký tự'), document.querySelector('.issued.key')!.textContent!.slice(-4));
  await act(async () => { button('Tôi đã cất khoá').click(); });
  await vi.waitFor(() => assert.ok(document.querySelector('.good')));
  assert.deepEqual([document.querySelector('.good')!.textContent, document.querySelector('.good')!.closest('section')?.querySelector('h3')?.textContent], ['Đã đặt khoá khôi phục.', 'Khoá khôi phục']);
});
