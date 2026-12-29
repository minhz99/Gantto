// Màu của mốc trên các biểu đồ tiến độ, để một mốc ở trang nào cũng cùng màu, và các mốc đã tạo để dùng lại.
import { kindOf } from './logic';
import { hueOf, nameKey, STEP_COLOR, stepColor } from './settings';
import type { Milestone, Project, Settings } from './types';

// Mỗi loại mốc chính một màu cố định, phần sau khi in báo cáo chung một màu, còn lại là mốc khác.
const FIXED: Record<string, string> = { khaosat: 'khaosat', mem: 'mem', cung: 'cung', nop: 'duyet', thamdinh: 'duyet', nghiemthu: 'duyet' };
/** Phần đuôi của lớp màu `c-...` trong gantt.css. Mốc có màu riêng thì theo màu đó, không thì theo loại mốc. */
export const stepHue = (set: Settings) => (s: { key: string; color?: number; tint?: number }) => {
  const mine = hueOf(s);
  if (mine) return `n${mine}`;
  const kind = kindOf(s), own = set.steps.find(x => x.key === kind), color = own && hueOf(own);
  return color && color !== STEP_COLOR[kind] ? `n${color}` : FIXED[kind] ?? 'khac';
};

/** Các mốc có màu riêng trong những dự án này, để đưa vào chú giải. */
export function ownColors(projects: Pick<Project, 'milestones'>[]): { name: string; hue: number }[] {
  const out = new Map<string, { name: string; hue: number }>();
  for (const p of projects) for (const m of p.milestones) {
    const hue = hueOf(m), key = `${hue} ${nameKey(m.name)}`;
    if (hue && m.name.trim() && !out.has(key)) out.set(key, { name: m.name.trim(), hue });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export interface PastStep { name: string; color: number }
/** Mốc tự đặt tên đã có ở các dự án người này xem được, để chọn lại. Bỏ các loại mốc trong Cài đặt và những mốc `have` đang có.
    Một tên dùng nhiều lần thì lấy màu của lần gần nhất đã chọn màu. */
export function pastSteps(projects: Pick<Project, 'milestones' | 'signed'>[], s: Settings, have: Pick<Milestone, 'name'>[]): PastStep[] {
  const skip = new Set([...s.steps, ...have].map(x => nameKey(x.name))), out = new Map<string, PastStep & { at: string }>();
  for (const p of projects) for (const m of p.milestones) {
    const key = nameKey(m.name), old = out.get(key);
    if (!key || skip.has(key)) continue;
    const color = stepColor(s, m), at = m.done || m.plan || p.signed;
    if (!old || (color && !old.color) || (!!color === !!old.color && at >= old.at)) out.set(key, { name: m.name.trim(), color, at });
  }
  return [...out.values()].map(({ name, color }) => ({ name, color })).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
}
