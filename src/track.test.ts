import { expect, test } from 'vitest';
import { addDays, blankProject, steps } from './logic';
import { makeSeed } from './seed';
import { jobsByTime, progress, urgency, whenOf } from './track';
import type { Project } from './types';

const now = '2026-12-25', D = (n: number) => addDays(now, n);
const project = (id: string, plans: number[], more: Partial<Project> = {}): Project => ({
  ...blankProject(), id, company: id, milestones: plans.map((n, i) => ({ key: `m${i}`, name: `Mốc ${i}`, plan: D(n), done: '' })), ...more,
});

test('chia nhóm theo ngày, ranh giới 7 và 14 ngày', () => {
  expect([-1, 0, 1, 7, 8].map(n => whenOf(D(n), now))).toEqual(['late', 'today', 'week', 'week', 'next']);
  expect([-1, 0, 7, 8].map(n => urgency(D(n), now))).toEqual(['bad', 'near', 'near', '']);
});

test('việc cùng dự án đứng liền nhau, dự án gấp nhất ở trên', () => {
  const list = [project('a', [-2, -1, 3, 15]), project('b', [-9, -1])], db = { ...makeSeed(now), projects: list, assignments: [] };
  const jobs = jobsByTime(db, list, now);
  expect(jobs.late.map(j => `${j.project.id}${j.step.key}`)).toEqual(['bm0', 'bm1', 'am0', 'am1']);
  expect(jobs.week.map(j => j.step.key)).toEqual(['m2']);
  expect(jobs.today).toEqual([]);
  expect(jobs.next).toEqual([]);
});

test('dự án tạm dừng, đã xong và mốc đã xong không hiện', () => {
  const list = [project('a', [-2], { status: 'tamdung' }), project('b', [-2], { status: 'xong' }), project('c', [-2, -1])];
  list[2].milestones[0].done = D(-2);
  const jobs = jobsByTime({ ...makeSeed(now), projects: list, assignments: [] }, list, now);
  expect(jobs.late.map(j => `${j.project.id}${j.step.key}`)).toEqual(['cm1']);
});

test('tiến độ không tính ngày ký và thời hạn', () => {
  const p = project('a', [-2, 5], { signed: D(-30), deadline: D(20) });
  p.milestones[0].done = D(-2);
  expect(progress(steps({ ...makeSeed(now), projects: [p], assignments: [] }, p, now))).toEqual({ done: 1, total: 2 });
});
