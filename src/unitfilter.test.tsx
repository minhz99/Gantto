// @vitest-environment happy-dom
// Lọc theo bộ phận phải có ở mọi trang có người, và chỉ để lại đúng người, đúng việc của bộ phận đó.
import { act, type ReactElement } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { inUnit, settingsOf } from './settings';
import { replaceAll } from './store';
import { field, show } from './testui';
import type { Db, Person } from './types';
import { Attendance } from './views/Attendance';
import { Overview } from './views/Overview';
import { Projects } from './views/Projects';
import { Punch } from './views/Punch';
import { Schedule } from './views/Schedule';

const at = vi.hoisted(() => ({ edit: true }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useStore: () => ({ ...real.useStore(), user: { id: 'u', person: '', role: 'dieuphoi', name: 'Lan' } }), useAccess: () => ({ ...real.useAccess(), edit: at.edit }) };
});
const NOW = L.today(), PLAN = 'quan-ly-du-an/dieu-phoi', WORK = 'quan-ly-du-an/goc-nhin';
let db: Db, team: Person[], rest: Person[];
beforeEach(() => {
  at.edit = true;
  localStorage.clear();
  location.hash = '';
  db = makeSeed(NOW);
  // Một bộ phận mới gồm hai người, mỗi người một dự án không chung với ai.
  const two = db.people.filter(p => p.dept === 'KT' && p.active).slice(0, 2).map(p => p.id);
  db = { ...db, people: db.people.map(p => (two.includes(p.id) ? { ...p, team: 'moi' } : p)), settings: db.settings.length ? db.settings : [settingsOf(db)] };
  db = { ...db, settings: db.settings.map(s => ({ ...s, rules: { ...s.rules, teams: [{ key: 'moi', name: 'Khối mới', base: 'KT' as const }] } })) };
  const s = settingsOf(db);
  team = db.people.filter(p => inUnit(s, p, 'moi'));
  rest = db.people.filter(p => !inUnit(s, p, 'moi'));
  act(() => replaceAll(db));
});
const choose = (label: string, value: string) => act(() => { const el = field(label) as unknown as HTMLSelectElement; el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); });
const seen = (part: string) => [...document.querySelectorAll(part)].map(x => x.textContent!.trim());
const open = (page: ReactElement, view?: [string, string]) => { if (view) localStorage.setItem(...view); document.body.replaceChildren(); show(page); };
const joined = (ids: Person[]) => { const all = L.withTrips(db).assignments, s = settingsOf(db); return new Set([...db.projects.filter(p => ids.some(x => p.tech === x.id || p.helpers.includes(x.id) || p.units.some(u => u.people.includes(x.id)))).map(p => p.id), ...[...all, ...L.surveyWork(db.projects, all, db.trips, '1000-01-01', '9000-01-01', s)].filter(a => ids.some(x => x.id === a.person)).map(a => a.project)]); };

test('Chấm công: người chỉ được xem cũng lọc được theo bộ phận', () => {
  at.edit = false;
  open(<Attendance />);
  choose('Lọc bộ phận', 'moi');
  assert.sameMembers(seen('.att tbody .name'), team.map(p => p.name));
  choose('Lọc bộ phận', '');
  assert.isAbove(seen('.att tbody .name').length, team.length);
});

test('Chấm công trên điện thoại: ô Chấm cho chỉ còn người của bộ phận', () => {
  open(<Punch />);
  choose('Lọc bộ phận', 'moi');
  assert.sameMembers(seen('.punch-who option').filter(x => x !== 'Chọn người'), team.map(p => p.name));
});

test('Dự án: chỉ còn dự án có người của bộ phận, ô người chỉ còn người của bộ phận, Xoá lọc bỏ cả bộ phận', () => {
  open(<Projects />, [WORK, 'table']);
  choose('Giai đoạn', '');
  const all = seen('tr[data-project]').length;
  choose('Lọc bộ phận', 'moi');
  const mine = joined(team), ids = [...document.querySelectorAll<HTMLElement>('tr[data-project]')].map(x => x.dataset.project!);
  assert.isTrue(ids.length > 0 && ids.length < all && ids.every(x => mine.has(x)));
  assert.sameMembers(seen('[aria-label="Người tham gia"] option').slice(1), team.map(p => p.name));
  choose('Người tham gia', team[0].id);
  choose('Lọc bộ phận', 'KD');
  assert.equal((field('Người tham gia') as unknown as HTMLSelectElement).value, '');
  act(() => document.querySelector<HTMLElement>('[aria-label="Xoá lọc"]')!.click());
  assert.equal((field('Lọc bộ phận') as unknown as HTMLSelectElement).value, '');
});

test('Việc từng người: chỉ còn hàng của người trong bộ phận', () => {
  open(<Projects />, [WORK, 'board']);
  choose('Lọc bộ phận', 'moi');
  const names = seen('.bname > b');
  assert.isTrue(names.length > 0 && names.every(x => team.some(p => p.name === x)), names.join());
});

test('Điều phối: cả năm góc nhìn cùng theo một bộ phận', () => {
  open(<Schedule />, [PLAN, 'person']);
  choose('Lọc bộ phận', 'moi');
  const names = () => [...document.querySelectorAll<HTMLElement>('tbody [data-person], tbody tr[data-person]')].map(x => x.dataset.person!).filter(Boolean);
  const only = (ids: string[]) => assert.isTrue(ids.length > 0 && ids.every(x => team.some(p => p.id === x)), ids.join());
  only(names());
  open(<Schedule />, [PLAN, 'load']);
  only(names());
  const trips = new Set(db.trips.filter(t => t.people.some(c => team.some(p => p.id === c.person))).map(t => t.id)), others = new Set(db.trips.map(t => t.id).filter(x => !trips.has(x)));
  for (const view of ['list', 'trips']) {
    open(<Schedule />, [PLAN, view]);
    const ids = [...document.querySelectorAll<HTMLElement>('[data-trip]')].map(x => x.dataset.trip!);
    assert.isTrue(ids.every(x => !others.has(x)), view);
    if (view === 'list') assert.isAbove(ids.length, 0);
  }
  open(<Schedule />, [PLAN, 'project']);
  const mine = joined(team), ids = [...document.querySelectorAll<HTMLElement>('.grow[data-project]')].map(x => x.dataset.project!);
  assert.isTrue(ids.length > 0 && ids.every(x => mine.has(x)));
});

test('Tổng quan: Việc cần theo dõi theo bộ phận, bằng đúng việc của từng người trong đó gộp lại', () => {
  open(<Overview />);
  const rows = () => [...document.querySelectorAll<HTMLElement>('.work li')].map(x => `${x.dataset.project} ${x.querySelector('.work-step')?.textContent}`);
  const full = () => { for (const b of document.querySelectorAll<HTMLElement>('.work-head[aria-expanded=false], .work .more')) if (b.textContent !== 'Thu gọn') act(() => b.click()); return rows(); };
  const all = full();
  choose('Lọc bộ phận', 'moi');
  const unit = new Set(full());
  const each = new Set(team.flatMap(p => { choose('Việc của ai', p.id); const mine = full(); choose('Việc của ai', ''); return mine; }));
  assert.isTrue(unit.size > 0 && unit.size < all.length);
  assert.deepEqual([...unit].sort(), [...each].sort());
  assert.isFalse(seen('[aria-label="Việc của ai"] option').some(x => rest.some(p => p.name === x)));
});
