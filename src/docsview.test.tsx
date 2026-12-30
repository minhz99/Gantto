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
