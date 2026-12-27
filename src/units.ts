// Những người phụ trách một dự án, theo từng vai trò. Người đầu tiên của kỹ thuật và kinh doanh nằm ở `tech`, `sales` để máy bản cũ vẫn hiểu, những người thêm nằm ở `units`.
import { kindOf } from './logic';
import { allRoles, hasPart, leadRoles, roleAt, roleUnit, teamsOf } from './settings';
import type { Dept, Project, Settings, Site, Unit } from './types';

/** Mọi người phụ trách, ở bất kỳ vai trò nào. Phải khớp với private.leads trong supabase/migrations. */
export const leadsOf = (p: { tech?: string; sales?: string; units?: Unit[] }): string[] =>
  [...new Set([p.tech, p.sales, ...(p.units ?? []).flatMap(u => u.people)])].filter((x): x is string => !!x);

/** Vai trò này thuộc nhóm nào theo bộ phận của nó. Nhóm KT có tên trong lịch và bảng tải công việc, vai trò chung cho mọi bộ phận thì không thuộc nhóm nào.
    Phải khớp với private.base_of trong supabase/migrations. */
export const baseOf = (s: Settings, key: string): Dept | '' => { const unit = roleUnit(s, key); return unit === '' || unit === 'KD' ? unit : teamsOf(s).find(t => t.key === unit)?.base ?? 'KT'; };
export const newUnits = (s: Settings): Unit[] => (s.rules.roles ? leadRoles(s).map(r => ({ key: r.key, n: r.n, people: [] })) : []);

/** Các vai trò phụ trách kèm đủ người, người ở `tech`, `sales` đứng đầu vai trò đầu tiên của nhóm mình. */
export function unitRows(s: Settings, p: Project | Site): Unit[] {
  const rows = (p.units?.length ? p.units : ['KT', ...(hasPart(s, 'banhang') ? ['KD'] : [])].map(key => ({ key, n: 1, people: [] as string[] }))).map(u => ({ ...u, people: [...u.people] }));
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

/** Các vai trò phụ trách của kỹ thuật, lo ba mốc có sẵn khi công ty chưa đặt gì. */
export const usualUnits = (s: Settings, key: string) => (['khaosat', 'mem', 'cung'].includes(key) ? [...new Set(['KT', ...allRoles(s).filter(r => roleUnit(s, r.key) === 'KT').map(r => r.key)])] : []);
/** Những vai trò lo mốc này, rỗng là mọi vai trò. */
export const stepUnits = (s: Settings, m: { key: string }) => { const key = kindOf(m); return s.steps.find(x => x.key === key)?.units ?? usualUnits(s, key); };
/** Mốc này có phải việc của người này không. Mốc chưa giao cho vai trò nào, hoặc vai trò được giao chưa có ai trong dự án, là việc của mọi người. */
export function isTask(s: Settings, p: Project, m: { key: string }, person: string): boolean {
  const units = stepUnits(s, m);
  if (!units.length || !leadsOf(p).includes(person)) return true;
  const team = unitRows(s, p).filter(u => units.includes(u.key)).flatMap(u => u.people);
  return !team.length || team.includes(person);
}

/** Người này có sửa được dự án mình phụ trách không: phải giữ ít nhất một vai trò được sửa. Phải khớp với private.edits trong supabase/migrations. */
export const canWrite = (s: Settings, p: Project, person: string) =>
  !!person && leadsOf(p).includes(person) && unitRows(s, p).some(u => u.people.includes(person) && !roleAt(s, u.key).read);

/** Ghi lại những người phụ trách. Một người chỉ giữ một vai trò, và đã phụ trách thì không còn là người hỗ trợ. */
export function withUnits(s: Settings, p: Project, rows: Unit[]): Project {
  const seen = new Set<string>(), first = { KT: '', KD: '' }, done = new Set<Dept>();
  const units = rows.map(u => {
    const people = u.people.filter(x => x && !seen.has(x) && seen.add(x)), base = baseOf(s, u.key);
    if (base && !done.has(base)) { done.add(base); first[base] = people.shift() ?? ''; }
    return { key: u.key, n: u.n, people };
  });
  return { ...p, tech: first.KT, sales: first.KD, units, helpers: p.helpers.filter(h => !seen.has(h)) };
}
/** Đổi người phụ trách đầu tiên của kỹ thuật hoặc kinh doanh. */
export const setLead = (p: Project, k: 'tech' | 'sales', id: string): Project =>
  ({ ...p, ...(id && p[k === 'tech' ? 'sales' : 'tech'] === id ? { tech: '', sales: '' } : {}), [k]: id, units: p.units.map(u => ({ ...u, people: u.people.filter(x => x !== id) })), helpers: p.helpers.filter(h => h !== id) });
