// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { button, click, show } from './testui';
import release from './release.json';
import { Modal } from './ui';
import { sorted } from './update';
import { drafting, skipNotes, UpdateButton, WhatsNew } from './views/Update';

const next = vi.hoisted(() => ({ version: '9.9.9', body: undefined as string | undefined, rawJson: { pub_date: '2026-12-30T04:00:00Z' }, download: async () => {}, install: async () => {} }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => next }));
const open = async () => {
  await act(async () => { show(<UpdateButton admin={false} unsaved={false} signedIn={false} />); });
  await vi.waitFor(() => assert.exists(document.querySelector('.bell b')));
  await act(async () => { click(document.querySelector<HTMLElement>('.bell')!); });
};
const notes = () => [...document.querySelectorAll('.release-notes li')].map(x => x.textContent);

test('hộp Cập nhật hiện ghi chú của bản sắp cài', async () => {
  next.body = 'Sửa lỗi một\nSửa lỗi hai';
  await open();
  assert.deepEqual(notes(), ['Sửa lỗi một', 'Sửa lỗi hai']);
  button('Cập nhật ngay');
});

test('dòng sửa lỗi nằm ở mục Sửa lỗi, bản chỉ sửa lỗi thì không có mục trống', async () => {
  const parts = () => [...document.querySelectorAll('.release-notes')].map(x => [x.querySelector('h3')!.textContent, ...[...x.querySelectorAll('li')].map(y => y.textContent)]);
  next.body = 'Sửa lỗi: Lưu chuyến hai lần\nTìm nhanh hơn\nSửa lỗi: Mất tên khách';
  await open();
  assert.deepEqual(parts(), [['Có gì trong bản này', 'Tìm nhanh hơn'], ['Sửa lỗi', 'Lưu chuyến hai lần', 'Mất tên khách']]);
  document.body.replaceChildren();
  next.body = 'Sửa lỗi: Mất tên khách';
  await open();
  assert.deepEqual(parts(), [['Sửa lỗi', 'Mất tên khách']]);
});

test('bản không kèm ghi chú thì không có khung trống', async () => {
  next.body = undefined;
  await open();
  assert.isNull(document.querySelector('.release-notes'));
  button('Cập nhật ngay');
});

test('vừa cập nhật xong thì hiện ghi chú một lần, đóng rồi mới thôi', () => {
  localStorage.clear();
  const draw = show(<WhatsNew key="1" />);
  assert.equal(document.querySelector('dialog h2')!.textContent, `Đã cập nhật lên bản ${__VERSION__}`);
  assert.deepEqual(notes(), Object.values(sorted(release.notes)).flat());
  draw(<WhatsNew key="2" />);
  assert.exists(document.querySelector('dialog'), 'tắt phần mềm mà chưa đóng thì lần mở sau vẫn hiện');
  click(button('Đóng'));
  assert.isNull(document.querySelector('dialog'));
  draw(<WhatsNew key="3" />);
  assert.isNull(document.querySelector('dialog'));
});

test('máy mới cài thì không hiện ghi chú', () => {
  localStorage.clear();
  skipNotes();
  show(<WhatsNew />);
  assert.isNull(document.querySelector('dialog'));
});

test('ghi chú đang mở thì máy vẫn tự cài bản kế tiếp, biểu mẫu đang mở thì chờ', () => {
  localStorage.clear();
  const draw = show(<WhatsNew />);
  assert.exists(document.querySelector('dialog[open]'));
  assert.isFalse(drafting());
  draw(<Modal title="Sửa mốc" onClose={() => {}}>...</Modal>);
  assert.isTrue(drafting());
});

/** Bấm Cập nhật ngay với một bản đang tải dở. `done` là tải xong. */
async function downloading() {
  let done = () => {};
  const load = vi.fn(() => new Promise<void>(yes => { done = yes; })), install = vi.fn(() => new Promise<void>(() => {}));
  Object.assign(next, { download: load, install });
  await open();
  await act(async () => { click(button('Cập nhật ngay')); });
  await vi.waitFor(() => assert.equal(load.mock.calls.length, 1));
  return { load, install, done: () => act(async () => { done(); }) };
}
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 20)); });

test('đóng hộp Cập nhật lúc đang tải thì tải xong không tự cài, bấm lại là cài luôn', async () => {
  const { load, install, done } = await downloading();
  click(button('Đóng'));
  await done();
  await settle();
  assert.equal(install.mock.calls.length, 0, 'người dùng có thể đang gõ ở chỗ khác');
  await act(async () => { click(document.querySelector<HTMLElement>('.bell')!); });
  await act(async () => { click(button('Cập nhật ngay')); });
  await vi.waitFor(() => assert.equal(install.mock.calls.length, 1));
  assert.equal(load.mock.calls.length, 1, 'đã tải rồi thì không tải lại');
});

test('hộp Cập nhật vẫn mở, hoặc đóng rồi mở lại, thì tải xong là cài', async () => {
  const first = await downloading();
  await first.done();
  await vi.waitFor(() => assert.equal(first.install.mock.calls.length, 1));
  document.body.replaceChildren();
  const again = await downloading();
  click(button('Đóng'));
  await act(async () => { click(document.querySelector<HTMLElement>('.bell')!); });
  await again.done();
  await vi.waitFor(() => assert.equal(again.install.mock.calls.length, 1));
});

test('bấm Cập nhật ngay lúc đang mở phần mềm, vào được rồi mới tải xong thì không tự cài', async () => {
  let done = () => {};
  const install = vi.fn(async () => {});
  Object.assign(next, { download: () => new Promise<void>(yes => { done = yes; }), install });
  const draw = show(<UpdateButton key="dang-mo" admin={false} unsaved={false} signedIn={false} />);
  await vi.waitFor(() => assert.exists(document.querySelector('.bell b')));
  await act(async () => { click(document.querySelector<HTMLElement>('.bell')!); });
  await act(async () => { click(button('Cập nhật ngay')); });
  draw(<input aria-label="Ghi chú" />);
  await act(async () => { done(); });
  await settle();
  assert.equal(install.mock.calls.length, 0);
});
