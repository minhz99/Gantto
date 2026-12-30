// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { button, click, show } from './testui';
import { UpdateButton } from './views/Update';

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
