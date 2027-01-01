// @vitest-environment happy-dom
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { saveLink, savedLink } from './connection';
import { button, buttons, click, clickAgain, field, focused, show, type } from './testui';
import { replaceAll } from './store';
import { Gate, PasswordForm } from './views/Gate';
import { Join } from './views/Start';

const at = vi.hoisted(() => ({ ended: false, asleep: false, reload: 0, phase: 'unreachable', user: null as object | null, fail: (_: string) => {} }));
vi.mock('./docs', async load => ({ ...await load<typeof import('./docs')>(), startDocs: () => () => {} }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => null }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), DESKTOP: true, CLOUD: { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'k', target: 'app' } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, REMOTE: true, useStore: () => ({ ...real.useStore(), phase: at.phase, ended: at.ended, asleep: at.asleep, user: at.user }),
    backend: Promise.resolve({ password: () => new Promise<void>((_, no) => { at.fail = why => no(new Error(why)); }) }) };
});
const SESSION = 'sb-abcdefghijklmnopqrst-auth-token';
const link = { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_abcdefghijkl' };
beforeEach(() => {
  localStorage.clear();
  saveLink(link);
  Object.assign(at, { reload: 0, phase: 'unreachable', ended: false, asleep: false, user: null });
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

test('công ty chưa có dữ liệu: nhân viên vẫn đăng xuất được', () => {
  Object.assign(at, { phase: 'ready', user: { id: 'u', username: 'a@vi-du.test', name: 'A', role: 'nhanvien', person: '', mustChange: false } });
  act(() => replaceAll({ version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] }));
  show(<Gate />);
  assert.equal(document.querySelector('h1')!.textContent, 'Chưa có dữ liệu');
  assert.isFalse(button('Đăng xuất').disabled);
});

const paste = (text: string) => act(() => {
  const e = new Event('paste', { bubbles: true, cancelable: true });
  Object.assign(e, { clipboardData: { getData: () => text } });
  field('Email').dispatchEvent(e);
});
const invite = (ref: string) => `Email moi@vi-du.test, mật khẩu tạm Abcdefgh123456\nQLDA-${ref}.abcdefghijkl`;
test('đăng nhập: dán lời mời của công ty khác thì nói ra và không điền, đúng công ty thì điền', () => {
  at.phase = 'login';
  show(<Gate />);
  paste(invite('zzzzzzzzzzzzzzzzzzzz'));
  assert.deepEqual([field('Email').value, document.querySelector('[role=alert]')!.textContent], ['', 'Lời mời này của công ty khác.']);
  paste(invite('abcdefghijklmnopqrst'));
  assert.deepEqual([field('Email').value, field('Mật khẩu').value, document.querySelector('[role=alert]')], ['moi@vi-du.test', 'Abcdefgh123456', null]);
});

test('mật khẩu tạm đang nhớ vừa bị cấp lại: hiện ô Mật khẩu hiện tại để gõ cái mới, lỗi khác thì không', async () => {
  show(<PasswordForm known="tam-cu" onDone={() => {}} />);
  const send = async (why: string) => { await act(async () => { document.querySelector('form')!.requestSubmit(); }); await act(async () => at.fail(why)); };
  for (const name of ['Mật khẩu mới', 'Nhập lại']) type(field(name), 'moi-67890');
  await send('Mật khẩu mới quá yếu.');
  assert.equal(document.querySelectorAll('input').length, 2);
  await send('Mật khẩu hiện tại không đúng.');
  assert.deepEqual([field('Mật khẩu hiện tại').value, field('Mật khẩu mới').value], ['', 'moi-67890']);
});

test.each([[429, 'Máy chủ đang bận. Đợi vài phút rồi thử lại.'], [503, 'Máy chủ đang bận. Đợi vài phút rồi thử lại.'], [540, 'Supabase đang tạm dừng.'], [401, 'Mã công ty không còn dùng được.']])('vào công ty, máy chủ trả %i: %s', async (status, said) => {
  vi.stubGlobal('fetch', async () => new Response('{}', { status }));
  show(<Join />);
  type(field('Dán lời mời'), invite('abcdefghijklmnopqrst'));
  await act(async () => { document.querySelector('form')!.requestSubmit(); });
  assert.equal(document.querySelector('[role=alert]')!.textContent, said);
  vi.unstubAllGlobals();
});

test('Bắt đầu trống: mở lại phần mềm thì không hỏi lại, công ty khác thì vẫn hỏi', () => {
  Object.assign(at, { phase: 'ready', user: { id: 'u', username: 'a@vi-du.test', name: 'A', role: 'admin', person: '', mustChange: false } });
  act(() => replaceAll({ version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] }));
  const draw = show(<Gate />), asks = () => buttons().includes('Bắt đầu trống');
  assert.isTrue(asks());
  click(button('Bắt đầu trống'));
  assert.isFalse(asks());
  draw(<Gate key="mo-lai" />);
  assert.isFalse(asks());
  localStorage.setItem('quan-ly-du-an/bat-dau-trong', 'https://cong-ty-khac.supabase.co');
  draw(<Gate key="cong-ty-khac" />);
  assert.isTrue(asks());
});

test('đang hỏi Đổi công ty mà biết ra Supabase tạm dừng thì câu hỏi còn đó', () => {
  const draw = show(<Gate />);
  click(button('Đổi công ty'));
  at.asleep = true;
  draw(<Gate />);
  assert.equal(document.querySelector('h1')!.textContent, 'Supabase đang tạm dừng');
  assert.include(buttons(), 'Giữ lại');
});

test('bị đăng xuất từ nơi khác: màn hình Đăng nhập nói rõ', () => {
  Object.assign(at, { phase: 'login', ended: true });
  const draw = show(<Gate />);
  assert.include(document.querySelector('[role=alert]')!.textContent, 'từ nơi khác');
  at.ended = false;
  draw(<Gate key="2" />);
  assert.isNull(document.querySelector('[role=alert]'));
});
