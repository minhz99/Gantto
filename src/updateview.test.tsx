// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { button, click, show } from './testui';
import release from './release.json';
import { Modal } from './ui';
import { drafting, skipNotes, UpdateButton, WhatsNew } from './views/Update';

const next = vi.hoisted(() => ({ version: '9.9.9', body: undefined as string | undefined, rawJson: { pub_date: '2026-12-30T04:00:00Z' } }));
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
  assert.deepEqual(notes(), release.notes);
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
