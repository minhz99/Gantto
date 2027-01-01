// @vitest-environment happy-dom
// Bị đăng xuất từ nơi khác lúc đang gõ: màn hình Đăng nhập che lên trên, phần đang gõ nằm chờ bên dưới.
import { useState } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { saveLink } from './connection';
import { button, click, field, show, type } from './testui';
import { Gate } from './views/Gate';
import { Modal } from './ui';

const user = (id: string, over = {}) => ({ id, name: id, username: id, role: 'dieuphoi', person: '', mustChange: false, ...over });
const at = vi.hoisted(() => ({ phase: 'ready', ended: false, user: null as object | null }));
vi.mock('./App', () => ({ App: () => {
  const [open, setOpen] = useState(false);
  return <div id="trang"><button type="button" onClick={() => setOpen(true)}>Sửa</button>{open && <Modal title="Sửa dự án" onClose={() => setOpen(false)}><form><label>Ghi chú<input /></label></form></Modal>}</div>;
} }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => null }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), DESKTOP: true, CLOUD: { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'k', target: 'app' } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, REMOTE: true, useStore: () => ({ ...real.useStore(), ...at }), backend: new Promise(() => {}) };
});
beforeEach(() => {
  localStorage.clear();
  saveLink({ url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_abcdefghijkl' });
  Object.assign(at, { phase: 'ready', ended: false, user: user('A') });
});
const page = () => !!document.querySelector('#trang'), cover = () => document.querySelector<HTMLDialogElement>('dialog.cover');
const typing = () => {
  const draw = show(<Gate />), go = (next: object) => { Object.assign(at, next); draw(<Gate />); };
  click(button('Sửa'));
  type(field('Ghi chú'), 'đang gõ');
  return go;
};

test('vào lại đúng tài khoản thì phần đang gõ còn nguyên, kể cả khi phải đặt mật khẩu mới', () => {
  const go = typing();
  go({ phase: 'login', ended: true });
  assert.isTrue(cover()!.open);
  assert.include(cover()!.textContent, 'từ nơi khác');
  go({ phase: 'loading' });
  go({ phase: 'ready', user: user('A', { mustChange: true }) });
  assert.include(cover()!.textContent, 'Đặt mật khẩu mới');
  go({ phase: 'unreachable' });
  assert.isTrue(cover()!.open);
  go({ phase: 'ready', user: user('A') });
  assert.isNull(cover());
  assert.equal(field('Ghi chú').value, 'đang gõ');
});

test('người khác đăng nhập thì không thấy phần của người trước', () => {
  const go = typing();
  go({ phase: 'login', ended: true });
  go({ phase: 'loading' });
  go({ user: null }); // kho dữ liệu dọn phần của người trước khi biết là người khác
  assert.isFalse(page());
  go({ phase: 'ready', user: user('B') });
  assert.isTrue(page());
  assert.isNull(document.querySelector('dialog'));
});

test('không gõ dở gì hoặc tự đăng xuất thì trang đóng hẳn', () => {
  const draw = show(<Gate />);
  Object.assign(at, { phase: 'login', ended: true });
  draw(<Gate />);
  assert.isFalse(page());
  assert.isNull(cover());
  assert.include(document.querySelector('h1')!.textContent, 'Gantto');
  draw(null);
  Object.assign(at, { phase: 'ready', ended: false });
  const go = typing();
  go({ phase: 'login', user: null });
  assert.isFalse(page());
  assert.isNull(cover());
});
