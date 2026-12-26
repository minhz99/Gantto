import { expect, test } from 'vitest';
import { blankProject, defaultMilestones } from './logic';
import { dueFor } from './notices';
import { DEFAULTS, isTime, message, readPrefs } from './reminders';
import type { Db, Project } from './types';

const p = (id: string, deadline: string, over: Partial<Project> = {}): Project => ({ ...blankProject(), id, company: id, deadline, tech: 'a', milestones: defaultMilestones(), ...over });
const db = (...projects: Project[]): Db => ({ version: 2, people: [], projects, assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] });

test('cài đặt hỏng hoặc thiếu thì dùng mặc định', () => {
  expect(readPrefs(null)).toEqual(DEFAULTS);
  expect(readPrefs('{')).toEqual(DEFAULTS);
  expect(readPrefs('{"days":-3,"time":"25:00","on":false}')).toEqual({ ...DEFAULTS, on: false });
  expect(readPrefs('{"days":0}').days).toBe(0);
});
test('mỗi ngày báo một lần, từ giờ đã chọn', () => {
  const at = (h: number) => new Date(2026, 11, 25, h, 0);
  expect(isTime(DEFAULTS, at(7), '2026-12-25', null)).toBe(false);
  expect(isTime(DEFAULTS, at(8), '2026-12-25', '2026-12-24')).toBe(true);
  expect(isTime(DEFAULTS, at(9), '2026-12-25', '2026-12-25')).toBe(false);
  expect(isTime({ ...DEFAULTS, on: false }, at(9), '2026-12-25', null)).toBe(false);
});
test('số ngày báo trước, việc trễ và mọi dự án', () => {
  const now = '2026-12-25', d = db(p('tre', '2026-12-20'), p('gan', '2026-12-28'), p('xa', '2027-01-20'), p('khac', '2026-12-26', { tech: 'b' }));
  const ids = (o = {}) => dueFor(d, 'a', now, { ...DEFAULTS, ...o }).map(x => x.project.id);
  expect(ids()).toEqual(['tre', 'gan']);
  expect(ids({ late: false })).toEqual(['gan']);
  expect(ids({ days: 1 })).toEqual(['tre']);
  expect(ids({ days: 30 })).toEqual(['tre', 'gan', 'xa']);
  expect(ids({ all: true })).toEqual(['tre', 'khac', 'gan']);
  const m = message(dueFor(d, 'a', now, { ...DEFAULTS, days: 30, all: true }), now);
  expect(m.title).toBe('4 việc trễ hoặc sắp đến hạn');
  expect(m.body.split('\n')).toHaveLength(4);
});
