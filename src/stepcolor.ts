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

/** Sáu màu đầu của bảng chọn có bốn màu trùng với màu loại mốc, nên chung một ô trong chú giải. */
const SAME: Record<string, string> = { n1: 'khaosat', n3: 'duyet', n5: 'cung', n6: 'mem' };
export interface StepKey { hue: string; label: string; title: string }
/** Chú giải màu, dựng từ chính các mốc có ngày trong những dự án này: mỗi màu một ô, kèm tên các mốc mang màu đó.
    Theo thứ tự mốc trong Cài đặt, mốc xám đứng cuối. */
export function stepKeys(projects: Pick<Project, 'milestones'>[], set: Settings): StepKey[] {
  const hue = stepHue(set), order = (key: string) => { const i = set.steps.findIndex(x => x.key === key); return i < 0 ? set.steps.length : i; };
  const found = new Map<string, { at: number; names: Map<string, string> }>();
  for (const p of projects) for (const m of p.milestones) {
    const kind = kindOf(m), own = !hueOf(m) && set.steps.find(x => x.key === kind)?.name, name = (own || m.name).trim();
    // Mốc khảo sát chưa nhập ngày vẫn được vẽ theo lịch.
    if (!name || !(m.plan || m.done || kind === 'khaosat')) continue;
    const h = hue(m), look = SAME[h] ?? h, row = found.get(look) ?? { at: Infinity, names: new Map<string, string>() };
    row.at = Math.min(row.at, order(kind));
    if (!row.names.has(nameKey(name))) row.names.set(nameKey(name), name);
    found.set(look, row);
  }
  return [...found].sort(([a, x], [b, y]) => Number(a === 'khac') - Number(b === 'khac') || x.at - y.at || a.localeCompare(b)).map(([look, { names }]) => {
    const all = [...names.values()], title = all.join(', ');
    return { hue: look, title, label: all.length <= 2 ? title : look === 'khac' ? 'Mốc khác' : `${all.slice(0, 2).join(', ')} và ${all.length - 2} mốc khác` };
  });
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
