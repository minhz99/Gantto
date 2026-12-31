// @vitest-environment happy-dom
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { replaceAll } from './store';
import { show } from './testui';
import { Load } from './views/Load';

const NOW = '2026-12-01';
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 1, 9), toFake: ['Date'] });
  localStorage.clear();
  return () => vi.useRealTimers();
});
const load = (dates: string[], span: { start: string; end: string }, by: 'week' | 'month') => {
  const seed = makeSeed(NOW), projects = dates.map((date, i) => ({
    ...seed.projects[0], id: `p${i}`, company: `Dự án ${i}`, status: 'lam' as const,
    tech: seed.people[i].id, helpers: [], signed: '', deadline: '',
    milestones: L.defaultMilestones().map(m => ({ ...m, from: '', plan: m.key === 'khaosat' ? date : '', done: '' })),
  }));
  act(() => replaceAll({ ...seed, projects, assignments: [], trips: [], duties: [], settings: [] }));
  const draw = show(<Load span={span} by={by} onPick={() => {}} />);
  const values = new Map([...document.querySelectorAll<HTMLTableRowElement>('tr[data-person]')].map(row => [row.dataset.person!, [...row.querySelectorAll<HTMLButtonElement>('button')].map(says)]));
  draw(null);
  return values;
};
const says = (button: HTMLButtonElement) => button.getAttribute('aria-label')!;

test('tuần đầu của Quý đếm ngày trước quý như cùng tuần ở cửa sổ 12 tuần', () => {
  const dates = Array.from({ length: 12 }, (_, i) => L.addDays('2026-12-29', i * 7));
  const quarter = load(dates, { start: '2027-01-01', end: '2027-03-31' }, 'week');
  const firstQuarter = quarter.get('kt1')![0];
  const twelveWeeks = load(dates, { start: '2026-12-28', end: '2027-03-21' }, 'week');
  const twelveWeeksFirst = twelveWeeks.get('kt1')![0];
  assert.equal(firstQuarter, twelveWeeksFirst);
  assert.match(firstQuarter, /tuần 28\/12: bận 1 trên \d+ ngày/);
  const total = (values: Map<string, string[]>, column: number) => [...values.values()].reduce((sum, row) => sum + Number(row[column].match(/bận (\d+) trên/)![1]), 0);
  for (let i = 0; i < 12; i++) assert.equal(total(quarter, i), total(twelveWeeks, i), `tuần thứ ${i + 1} của Quý và 12 tuần`);
});

test('tuần cuối của Quý vẫn đếm ngày kéo dài qua cuối quý', () => {
  const values = load(['2027-04-02'], { start: '2027-01-01', end: '2027-03-31' }, 'week');
  assert.match(values.get('kt1')!.at(-1)!, /tuần 29\/03: bận 1 trên \d+ ngày/);
});

test('góc Năm có đủ ngày ở tháng đầu và tháng cuối', () => {
  const values = load(['2027-01-04', '2027-12-31'], { start: '2027-01-01', end: '2027-12-31' }, 'month');
  assert.match(values.get('kt1')![0], /tháng 1\/2027: bận 1 trên \d+ ngày/);
  assert.match(values.get('kt2')![11], /tháng 12\/2027: bận 1 trên \d+ ngày/);
});

test('góc Tháng vẫn đếm ngày trong cột tháng đó', () => {
  const values = load(['2027-01-29'], { start: '2027-01-01', end: '2027-01-31' }, 'month');
  assert.match(values.get('kt1')![0], /tháng 1\/2027: bận 1 trên \d+ ngày/);
});
