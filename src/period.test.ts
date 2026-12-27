import { expect, test } from 'vitest';
import { blankProject } from './logic';
import { change, during, labelOf, monthsIn, move, spanOf, weeksIn } from './period';
import type { Db, Project } from './types';

test('khoảng thời gian khớp với lịch', () => {
  expect(spanOf({ unit: 'thang', at: '2028-02-10' })).toEqual({ start: '2028-02-01', end: '2028-02-29' });
  expect(spanOf({ unit: 'quy', at: '2026-12-25' })).toEqual({ start: '2026-10-01', end: '2026-12-31' });
  expect(spanOf({ unit: 'nam', at: '2026-05-05' })).toEqual({ start: '2026-01-01', end: '2026-12-31' });
  expect(spanOf({ unit: 'haituan', at: '2026-12-27' })).toEqual({ start: '2026-12-21', end: '2027-01-03' });
  expect(spanOf({ unit: 'muoihaituan', at: '2026-12-27' })).toEqual({ start: '2026-12-21', end: '2027-03-14' });
});
test('lùi, tiến qua năm và đổi đơn vị', () => {
  expect(labelOf(move({ unit: 'thang', at: '2026-12-31' }, 1))).toBe('Tháng 1/2027');
  expect(labelOf(move({ unit: 'quy', at: '2026-02-01' }, -1))).toBe('Quý 4/2025');
  expect(spanOf(move({ unit: 'muoihaituan', at: '2026-12-27' }, 1))).toEqual({ start: '2027-01-18', end: '2027-04-11' });
  expect(change({ unit: 'nam', at: '2026-01-01' }, 'thang', '2026-12-25').at).toBe('2026-12-25');
  expect(change({ unit: 'nam', at: '2025-03-01' }, 'thang', '2026-12-25').at).toBe('2025-01-01');
  expect(monthsIn({ start: '2026-11-01', end: '2027-01-31' })).toEqual(['2026-11', '2026-12', '2027-01']);
  expect(weeksIn({ start: '2026-12-01', end: '2026-12-14' })).toEqual(['2026-11-30', '2026-12-07', '2026-12-14']);
});
test('dự án có chạy trong khoảng', () => {
  const db: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };
  const p = (over: Partial<Project>): Project => ({ ...blankProject(), id: 'p', milestones: [], ...over });
  const dec = { start: '2026-12-01', end: '2026-12-31' }, now = '2026-12-25';
  expect(during(db, p({ signed: '2026-10-01', deadline: '2026-12-05' }), dec, now)).toBe(true);
  expect(during(db, p({ signed: '2027-01-02', deadline: '2027-02-05' }), dec, now)).toBe(false);
  // Quá hạn mà chưa xong thì vẫn còn chạy tới hôm nay.
  expect(during(db, p({ signed: '2026-08-01', deadline: '2026-10-05' }), dec, now)).toBe(true);
  expect(during(db, p({ signed: '2026-08-01', deadline: '2026-10-05', status: 'xong' }), dec, now)).toBe(false);
  expect(during(db, p({ signed: '', deadline: '' }), dec, now)).toBe(true);
});
