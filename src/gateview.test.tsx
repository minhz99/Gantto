// @vitest-environment happy-dom
import { assert, beforeEach, test, vi } from 'vitest';
import { saveLink, savedLink } from './connection';
import { button, buttons, click, clickAgain, focused, show } from './testui';
import { Gate } from './views/Gate';

const at = vi.hoisted(() => ({ asleep: false, reload: 0, phase: 'unreachable' }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => null }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), DESKTOP: true, CLOUD: { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'k', target: 'app' } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, REMOTE: true, useStore: () => ({ ...real.useStore(), phase: at.phase, asleep: at.asleep }) };
});
const SESSION = 'sb-abcdefghijklmnopqrst-auth-token';
const link = { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_abcdefghijkl' };
beforeEach(() => {
  localStorage.clear();
  saveLink(link);
  Object.assign(at, { reload: 0, phase: 'unreachable', asleep: false });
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

test('đổi công ty thì phiên đăng nhập của người trước cũng bị xoá, ở màn Đăng nhập cũng hỏi lại', () => {
  for (const phase of ['unreachable', 'login']) {
    at.phase = phase;
    saveLink(link);
    localStorage.setItem(SESSION, '{"user":"người trước"}');
    const draw = show(<Gate key={phase} />);
    click(button('Đổi công ty'));
    assert.deepEqual([!!savedLink(), !!localStorage.getItem(SESSION)], [true, true], 'mới hỏi, chưa làm gì');
    click(button('Đổi công ty'));
    assert.deepEqual([savedLink(), localStorage.getItem(SESSION)], [null, null]);
    draw(null);
  }
});
