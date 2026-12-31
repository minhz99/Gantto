// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { labelOf } from './customers';
import { MenuHost } from './menu';
import { makeSeed } from './seed';
import { replaceAll } from './store';
import { click, show } from './testui';
import type { Shown } from './transfer';
import { Docs } from './views/Docs';

const at = vi.hoisted(() => ({ now: null as unknown }));
vi.mock('./docs', async load => ({ ...await load<typeof import('./docs')>(), useDocs: () => at.now }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => ({ ...real.useAccess(), admin: false, can: () => true }) };
});

test('khách có nhiều dự án thì hộp hồ sơ, nút nộp và dòng đang chuyển đều ghi rõ dự án nào', () => {
  const db = makeSeed('2026-12-30'), same = db.projects.filter(p => p.company === 'Gạch men Bình Minh');
  assert.isAbove(same.length, 1);
  const names = same.map(p => labelOf(db, p));
  assert.equal(new Set(names).size, same.length);
  at.now = { docs: { hub: { name: 'Máy', on: true, device: '' }, list: [] }, error: '', live: {}, hubError: '', lost: false,
    jobs: same.map(p => ({ id: p.id, op: 'gui', project: p.id, company: p.company, name: 'a.pdf', size: 1, local: '', saved: '' })) } satisfies Shown;
  act(() => replaceAll(db));
  show(<><Docs /><MenuHost /></>);
  for (const [i, p] of same.entries()) {
    const row = document.querySelector(`[data-project="${p.id}"]`)!;
    assert.equal(row.querySelector('.docs-add button')!.getAttribute('aria-label'), `Nộp hồ sơ ${names[i]}`);
    assert.include(document.querySelector('section.panel')!.textContent, `${names[i]}. `);
    click(row.querySelector<HTMLElement>('.link')!);
    assert.equal(document.querySelector('dialog h2')!.textContent, `Hồ sơ ${names[i]}`);
    click(document.querySelector<HTMLElement>('dialog header button')!);
  }
});

test('nộp hồ sơ từ trong hộp thoại: danh sách nằm trong hộp, chọn được, Escape chỉ đóng danh sách', () => {
  const db = makeSeed('2026-12-30'), p = db.projects[0];
  at.now = { docs: { hub: { name: 'Máy', on: true, device: '' }, list: [] }, error: '', live: {}, hubError: '', lost: false, jobs: [] } satisfies Shown;
  act(() => replaceAll(db));
  show(<><Docs /><MenuHost /></>);
  const items = () => [...document.querySelectorAll<HTMLElement>('[role=menuitem]')];
  click(document.querySelector<HTMLElement>(`[data-project="${p.id}"] .link`)!);
  const box = document.querySelector('dialog')!, open = () => click(box.querySelector<HTMLElement>('.docs-add button')!);
  open();
  assert.deepEqual(items().map(x => [x.textContent, box.contains(x)]), [['Nộp thư mục', true], ['Nộp file', true]], 'ngoài hộp thoại thì bị che và khoá');
  act(() => { items()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
  assert.deepEqual([items().length, box.isConnected && box.open], [0, true]);
  click(box.querySelector<HTMLElement>('header button')!);
  click(document.querySelector<HTMLElement>(`[data-project="${p.id}"] .docs-add button`)!);
  assert.equal(items().length, 2, 'nút ở bảng ngoài vẫn mở như cũ');
});
