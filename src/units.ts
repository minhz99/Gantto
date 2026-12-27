// Các bộ phận phụ trách một dự án. Người đầu tiên của kỹ thuật và kinh doanh nằm ở `tech`, `sales` để máy bản cũ vẫn hiểu, những người thêm nằm ở `units`.
import { kindOf } from './logic';
import { hasPart, teamsOf } from './settings';
import type { Dept, Project, Settings, Site, Unit } from './types';

/** Mọi người phụ trách, ở bất kỳ bộ phận nào. Phải khớp với private.leads trong supabase/migrations. */
export const leadsOf = (p: { tech?: string; sales?: string; units?: Unit[] }): string[] =>
  [...new Set([p.tech, p.sales, ...(p.units ?? []).flatMap(u => u.people)])].filter((x): x is string => !!x);

/** Bộ phận này thuộc nhóm nào. Nhóm KD là kinh doanh, còn lại có tên trong lịch và bảng tải công việc. */
export const baseOf = (s: Settings, key: string): Dept => (key === 'KD' ? 'KD' : teamsOf(s).find(t => t.key === key)?.base ?? 'KT');
/** Các bộ phận phụ trách của dự án mới và số người mỗi bộ phận. */
export const leadUnits = (s: Settings): Pick<Unit, 'key' | 'n'>[] => s.rules.leads ?? [{ key: 'KT', n: 1 }, ...(hasPart(s, 'banhang') ? [{ key: 'KD', n: 1 }] : [])];
export const newUnits = (s: Settings): Unit[] => s.rules.leads?.map(u => ({ ...u, people: [] })) ?? [];

/** Các bộ phận phụ trách kèm đủ người, người ở `tech`, `sales` đứng đầu bộ phận của mình. */
export function unitRows(s: Settings, p: Project | Site): Unit[] {
  const rows = (p.units?.length ? p.units : leadUnits({ ...s, rules: { ...s.rules, leads: undefined } }).map(u => ({ ...u, people: [] }))).map(u => ({ ...u, people: [...u.people] }));
  for (const base of ['KD', 'KT'] as const) {
    const id = base === 'KT' ? p.tech : p.sales, at = rows.find(u => baseOf(s, u.key) === base);
    if (!id) continue;
    if (at) at.people = [id, ...at.people.filter(x => x !== id)];
    else if (base === 'KT') rows.unshift({ key: 'KT', n: 1, people: [id] });
    else rows.push({ key: 'KD', n: 1, people: [id] });
  }
  return rows;
}
/** Những người phụ trách thuộc nhóm này. */
export const leadsIn = (s: Settings, p: Project | Site, base: Dept) => [...new Set(unitRows(s, p).filter(u => baseOf(s, u.key) === base).flatMap(u => u.people))];

/** Tên vai công ty tự đặt cho hàng đầu tiên của kỹ thuật và kinh doanh, không có thì rỗng. */
export const rowRole = (s: Settings, rows: Unit[], u: Unit) => {
  const base = baseOf(s, u.key);
  return (rows.find(x => baseOf(s, x.key) === base) === u && s.rules.roles?.[base === 'KT' ? 'tech' : 'sales']) || '';
};
/** Ba mốc có sẵn là việc của kỹ thuật khi công ty chưa đặt gì. */
const STEP_UNITS: Record<string, string[]> = { khaosat: ['KT'], mem: ['KT'], cung: ['KT'] };
export const usualUnits = (key: string) => STEP_UNITS[key] ?? [];
/** Những bộ phận lo mốc này, rỗng là mọi bộ phận. */
export const stepUnits = (s: Settings, m: { key: string }) => { const key = kindOf(m); return s.steps.find(x => x.key === key)?.units ?? usualUnits(key); };
/** Mốc này có phải việc của người này không. Mốc chưa giao bộ phận, hoặc bộ phận được giao chưa có ai trong dự án, là việc của mọi người. */
export function isTask(s: Settings, p: Project, m: { key: string }, person: string): boolean {
  const units = stepUnits(s, m);
  if (!units.length || !leadsOf(p).includes(person)) return true;
  const team = unitRows(s, p).filter(u => units.includes(u.key)).flatMap(u => u.people);
  return !team.length || team.includes(person);
}

/** Người này có sửa được dự án mình phụ trách không: phải thuộc ít nhất một bộ phận được sửa. Phải khớp với private.edits trong supabase/migrations. */
export const canWrite = (s: Settings, p: Project, person: string) =>
  !!person && leadsOf(p).includes(person) && (!s.rules.readers?.length || unitRows(s, p).some(u => u.people.includes(person) && !s.rules.readers!.includes(u.key)));

/** Ghi lại các bộ phận phụ trách. Một người chỉ ở một bộ phận, và đã phụ trách thì không còn là người hỗ trợ. */
export function withUnits(s: Settings, p: Project, rows: Unit[]): Project {
  const seen = new Set<string>(), first = { KT: '', KD: '' }, done = new Set<Dept>();
  const units = rows.map(u => {
    const people = u.people.filter(x => x && !seen.has(x) && seen.add(x)), base = baseOf(s, u.key);
    if (!done.has(base)) { done.add(base); first[base] = people.shift() ?? ''; }
    return { key: u.key, n: u.n, people };
  });
  return { ...p, tech: first.KT, sales: first.KD, units, helpers: p.helpers.filter(h => !seen.has(h)) };
}
/** Đổi người phụ trách đầu tiên của kỹ thuật hoặc kinh doanh. */
export const setLead = (p: Project, k: 'tech' | 'sales', id: string): Project =>
  ({ ...p, ...(id && p[k === 'tech' ? 'sales' : 'tech'] === id ? { tech: '', sales: '' } : {}), [k]: id, units: p.units.map(u => ({ ...u, people: u.people.filter(x => x !== id) })), helpers: p.helpers.filter(h => h !== id) });
