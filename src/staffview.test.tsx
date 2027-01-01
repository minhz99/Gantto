// @vitest-environment happy-dom
// Màn hình của nhân viên: chỉ tải về phần của mình, nên con số nào cũng phải nói đúng phần đó.
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { settingsOf } from './settings';
import { replaceAll } from './store';
import { show } from './testui';
import { Overview } from './views/Overview';
import { People } from './views/People';
import { Projects } from './views/Projects';

const ME = 'kt2', NOW = '2026-12-30';
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => ({ ...real.useAccess(), admin: false, edit: false, me: 'kt2', sees: (p: string) => p === 'kt2' }) };
});
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); location.hash = ''; });

test('Nhân sự: số dự án và ngày đi của người khác để trống, của mình thì đủ', () => {
  act(() => replaceAll(makeSeed(NOW)));
  show(<People />);
  const cells = (id: string) => [...document.querySelectorAll(`tr[data-person="${id}"] td.n`)].map(x => x.textContent);
  assert.match(cells(ME).join('|'), /^\d+\|\d+$/);
  assert.deepEqual(cells('kt1'), ['', '']);
});

test('Tổng quan: số dự án có mốc trễ khớp danh sách mở ra, không tính mốc trễ của bộ phận khác', () => {
  const db = makeSeed(NOW), set = settingsOf(db), mine = db.projects.filter(p => L.isOpen(p) && p.status !== 'tamdung' && p.tech === ME && p.sales);
  assert.ok(mine.length > 0);
  const own = { key: 'rieng', name: 'Việc kinh doanh', range: false, units: ['KD'] };
  const none = (p: (typeof db.projects)[number]) => ({ ...p, milestones: p.milestones.map(m => (m.plan && !m.done ? { ...m, done: NOW } : m)) });
  act(() => replaceAll({ ...db, settings: [{ ...set, steps: [...set.steps, own] }],
    projects: db.projects.map(p => (mine.includes(p) ? { ...none(p), milestones: [...none(p).milestones, { key: 'rieng', name: own.name, plan: '2026-12-01', done: '' }] } : p)) }));
  const draw = show(<Overview />), a = [...document.querySelectorAll<HTMLAnchorElement>('.stats a')].find(x => x.textContent!.includes('mốc trễ'))!, n = a.querySelector('b')!.textContent, href = a.getAttribute('href')!;
  draw(null);
  location.hash = href;
  show(<Projects />);
  const said = (i = 0) => [...document.querySelector<HTMLSelectElement>('[aria-label="Giai đoạn"]')!.options].filter(o => o.value === 'behind')[i].textContent;
  assert.equal(said(), `Có mốc trễ (${n})`);
  act(() => { const el = document.querySelector<HTMLSelectElement>('[aria-label="Người tham gia"]')!; el.value = ''; el.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.ok(Number(/\d+/.exec(said()!)![0]) >= Number(n) + mine.length, 'mọi người thì vẫn đếm đủ');
});
