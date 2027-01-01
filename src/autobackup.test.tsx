// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, assert, test, vi } from 'vitest';
import { show } from './testui';
import { AutoBackup } from './views/AutoBackup';

const at = vi.hoisted(() => ({ folder: null as null | { dir: string; error: string } }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), CLOUD: { target: 'app', url: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co', key: 'k' } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, backend: Promise.resolve({ backupKey: async () => ({}) }), useStore: () => ({ ...real.useStore(), online: true, unsaved: 0 }), useAccess: () => ({ ...real.useAccess(), admin: true }) };
});
vi.mock('./folder', () => ({ folder: () => at.folder, isDue: (f: unknown) => !!f, saveToFolder: async () => at.folder }));
afterEach(() => { vi.useRealTimers(); });

test('tự sao lưu hỏng: ngừng tự lưu hoặc đổi sang thư mục tốt thì câu báo mất', async () => {
  vi.useFakeTimers();
  for (const after of [null, { dir: 'D:/Moi', error: '' }]) {
    at.folder = { dir: 'E:/Cu', error: 'Ổ đĩa đã rút.' };
    const draw = show(<AutoBackup onOpen={() => {}} />), text = () => document.body.textContent;
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    assert.include(text(), 'Ổ đĩa đã rút.');
    draw(<AutoBackup open onOpen={() => {}} />);
    at.folder = after;
    draw(<AutoBackup onOpen={() => {}} />);
    assert.notInclude(text(), 'Ổ đĩa đã rút.');
    draw(null);
  }
});
