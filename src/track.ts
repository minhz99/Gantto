// Theo dõi công việc: gom các mốc của mọi dự án thành danh sách việc theo độ gấp. Không đụng tới giao diện.
import { diffDays, dueSteps, isEdge, type Step } from './logic';
import type { Db, Project } from './types';

export type When = 'late' | 'today' | 'week' | 'next';
export const WHEN: Record<When, string> = { late: 'Trễ', today: 'Hôm nay', week: '7 ngày tới', next: '8 đến 14 ngày' };
export const whenOf = (plan: string, now: string): When => {
  const n = diffDays(now, plan);
  return n < 0 ? 'late' : n === 0 ? 'today' : n <= 7 ? 'week' : 'next';
};
/** Màu của nhãn ngày: đỏ là trễ, vàng là trong 7 ngày, còn lại để thường. */
export const urgency = (plan: string, now: string): '' | 'bad' | 'near' => {
  const w = whenOf(plan, now);
  return w === 'late' ? 'bad' : w === 'next' ? '' : 'near';
};

export interface Job { project: Project; step: Step }
/** Việc trễ hoặc đến trong 14 ngày. Trong mỗi nhóm, việc cùng dự án đứng liền nhau, dự án gấp nhất ở trên. */
export function jobsByTime(db: Db, projects: Project[], now: string): Record<When, Job[]> {
  const out: Record<When, Job[]> = { late: [], today: [], week: [], next: [] };
  const all = projects.map(project => ({ project, steps: dueSteps(db, project, now, 14) }));
  for (const w of Object.keys(out) as When[]) {
    out[w] = all.map(x => ({ ...x, steps: x.steps.filter(s => whenOf(s.plan, now) === w) })).filter(x => x.steps.length)
      .sort((a, b) => a.steps[0].plan.localeCompare(b.steps[0].plan))
      .flatMap(x => x.steps.map(step => ({ project: x.project, step })));
  }
  return out;
}

/** Số mốc đã xong trên tổng số mốc, không tính ngày ký và thời hạn. */
export const progress = (steps: Step[]) => {
  const own = steps.filter(s => !isEdge(s));
  return { done: own.filter(s => s.state === 'done').length, total: own.length };
};
/** Người này phụ trách hoặc hỗ trợ dự án. */
export const takesPart = (p: Project, person: string) => p.tech === person || p.sales === person || p.helpers.includes(person);
