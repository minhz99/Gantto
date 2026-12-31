// @vitest-environment happy-dom
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { saveLink, savedLink } from './connection';
import { button, buttons, click, clickAgain, field, focused, show, type } from './testui';
import { Gate } from './views/Gate';

const at = vi.hoisted(() => ({ asleep: false, reload: 0, phase: 'unreachable', user: null as object | null, fail: (_: string) => {} }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => null }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), DESKTOP: true, CLOUD: { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'k', target: 'app' } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, REMOTE: true, useStore: () => ({ ...real.useStore(), phase: at.phase, asleep: at.asleep, user: at.user }),
    backend: Promise.resolve({ password: () => new Promise<void>((_, no) => { at.fail = why => no(new Error(why)); }) }) };
});
const SESSION = 'sb-abcdefghijklmnopqrst-auth-token';
const link = { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_abcdefghijkl' };
beforeEach(() => {
  localStorage.clear();
  saveLink(link);
  Object.assign(at, { reload: 0, phase: 'unreachable', asleep: false, user: null });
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

test('đặt mật khẩu lần đầu: đang đổi thì chưa đăng xuất được, hỏng thì đăng xuất được lại', async () => {
  Object.assign(at, { phase: 'ready', user: { id: 'u', username: 'a@vi-du.test', name: 'A', role: 'nhanvien', person: '', mustChange: true } });
  show(<Gate />);
  for (const [name, text] of [['Mật khẩu hiện tại', 'tam-12345'], ['Mật khẩu mới', 'moi-67890'], ['Nhập lại', 'moi-67890']]) type(field(name), text);
  assert.isFalse(button('Đăng xuất').disabled);
  await act(async () => { document.querySelector('form')!.requestSubmit(); });
  assert.isTrue(button('Đăng xuất').disabled);
  await act(async () => at.fail('Mật khẩu hiện tại không đúng.'));
  assert.deepEqual([button('Đăng xuất').disabled, document.querySelector('[role=alert]')!.textContent], [false, 'Mật khẩu hiện tại không đúng.']);
});
