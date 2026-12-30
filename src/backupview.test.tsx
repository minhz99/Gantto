// @vitest-environment happy-dom
// Khôi phục là thay hết dữ liệu của công ty, nên bấm Huỷ lúc nào còn kịp là phải dừng thật.
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { makeSeed } from './seed';
import { button, click, field, show } from './testui';
import { Backup } from './views/Backup';

const wait = vi.hoisted(() => ({ done: () => {}, old: null as unknown, put: [] as unknown[] }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), CLOUD: { url: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co', key: 'sb_publishable_thu' } }));
vi.mock('./store', async load => ({
  ...await load<typeof import('./store')>(),
  replaceAll: (db: unknown) => { wait.put.push(db); },
  backend: Promise.resolve({
    snapshots: async () => [{ id: 7, at: '2026-12-29T03:00:00Z', kind: 'manual', projects: 1 }],
    readSnapshot: async () => wait.old,
    takeSnapshot: () => new Promise<void>(done => { wait.done = done; }),
    backupKey: async () => null,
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
