// @vitest-environment happy-dom
import { assert, beforeEach, test, vi } from 'vitest';
import { saveLink, savedLink } from './connection';
import { button, buttons, click, clickAgain, focused, show } from './testui';
import { Gate } from './views/Gate';

const at = vi.hoisted(() => ({ asleep: false, reload: 0 }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => null }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), DESKTOP: true, CLOUD: { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'k', target: 'app' } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, REMOTE: true, useStore: () => ({ ...real.useStore(), phase: 'unreachable', asleep: at.asleep }) };
});
const link = { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_abcdefghijkl' };
beforeEach(() => {
  localStorage.clear();
  saveLink(link);
  at.reload = 0;
  vi.spyOn(location, 'reload').mockImplementation(() => { at.reload++; });
});

test('không vào được Supabase của công ty thì vẫn đổi sang công ty khác được, có hỏi lại', () => {
  for (const asleep of [false, true]) {
    at.asleep = asleep;
    saveLink(link);
    at.reload = 0;
    const draw = show(<Gate key={String(asleep)} />);
    assert.equal(document.querySelector('h1')!.textContent, asleep ? 'Supabase đang tạm dừng' : 'Không kết nối được máy chủ');
    click(button('Đổi công ty'));
    assert.deepEqual([focused(), !!savedLink(), at.reload], ['Giữ lại', true, 0], 'mới hỏi, chưa làm gì');
    clickAgain(button('Đổi công ty'));
    assert.isNotNull(savedLink(), 'cú thứ hai của bấm đúp không tính là đồng ý');
    click(button('Giữ lại'));
    assert.deepEqual([focused(), buttons().includes('Giữ lại')], ['Đổi công ty', false]);
    click(button('Đổi công ty'));
    click(button('Đổi công ty'));
    assert.deepEqual([savedLink(), at.reload], [null, 1]);
    draw(null);
  }
});
