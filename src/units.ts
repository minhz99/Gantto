// Những người phụ trách một dự án, theo từng vai trò. Người đầu tiên của kỹ thuật và kinh doanh nằm ở `tech`, `sales` để máy bản cũ vẫn hiểu, những người thêm nằm ở `units`.
import { kindOf } from './logic';
import { allRoles, HELPERS, hasPart, isMine, leadRoles, roleAt, roleUnit, teamsOf, usualCan } from './settings';
import type { Dept, Person, Project, Right, Settings, Site, Unit } from './types';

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

/** Những người có dòng riêng ở góc nhìn Việc từng người: kỹ thuật đang làm, và ai khác còn phụ trách kỹ thuật một dự án trong danh sách, như người đã nghỉ mà chưa bàn giao. */
export function boardPeople(s: Settings, people: Person[], open: Project[]): Person[] {
  const leads = new Set(open.flatMap(p => leadsIn(s, p, 'KT')));
  return people.filter(p => (p.dept === 'KT' && p.active) || leads.has(p.id));
}

/** Các vai trò phụ trách của kỹ thuật, lo ba mốc có sẵn khi công ty chưa đặt gì. */
export const usualUnits = (s: Settings, key: string) => (['khaosat', 'mem', 'cung'].includes(key) ? [...new Set(['KT', ...allRoles(s).filter(r => roleUnit(s, r.key) === 'KT').map(r => r.key)])] : []);
/** Mốc này là việc của một trong những người đang xem, rỗng là xem mọi người. */
export const isTaskOf = (s: Settings, p: Project, m: { key: string }, staff: readonly string[]) => !staff.length || staff.some(x => isMine(s, p, x) && isTask(s, p, m, x));
/** Những vai trò lo mốc này, rỗng là mọi vai trò. */
export const stepUnits = (s: Settings, m: { key: string }) => { const key = kindOf(m); return s.steps.find(x => x.key === key)?.units ?? usualUnits(s, key); };
/** Mốc này có phải việc của người này không. Mốc chưa giao cho vai trò nào, hoặc vai trò được giao chưa có ai trong dự án, là việc của mọi người. */
export function isTask(s: Settings, p: Project, m: { key: string }, person: string): boolean {
  const units = stepUnits(s, m);
  if (!units.length || !leadsOf(p).includes(person)) return true;
  const team = unitRows(s, p).filter(u => units.includes(u.key)).flatMap(u => u.people);
  return !team.length || team.includes(person);
}

/** Vai trò này được làm gì với dự án: quyền riêng của dự án, rồi tới quyền chung của công ty. */
export const canOf = (s: Settings, p: Pick<Project, 'rights'> | null, key: string): Right[] => p?.rights?.[key] ?? roleAt(s, key).can ?? usualCan(key);
/** Người này được làm gì với dự án: gộp quyền của mọi vai trò đang giữ. Đã phụ trách thì không tính quyền của người hỗ trợ, để không ai tự thêm mình vào đó mà có thêm quyền.
    Phải khớp với private.rights trong supabase/migrations. */
export function rightsOf(s: Settings, p: Project, person: string): Right[] {
  if (!person) return [];
  // Dự án cũ chưa có danh sách vai trò thì tính thẳng theo Kỹ thuật và Kinh doanh, như database.
  const rows = p.units?.length ? unitRows(s, p) : [{ key: 'KT', people: [p.tech] }, { key: 'KD', people: [p.sales] }];
  const keys = leadsOf(p).includes(person) ? rows.filter(u => u.people.includes(person)).map(u => u.key) : p.helpers.includes(person) ? [HELPERS] : [];
  return [...new Set(keys.flatMap(k => canOf(s, p, k)))];
}
/** Có sửa được gì trong dự án không, nộp hồ sơ thì không tính. */
export const canWrite = (s: Settings, p: Project, person: string) => rightsOf(s, p, person).some(k => k !== 'hoso');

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
/** Bỏ người vừa chọn mà nơi khác đã xoá: màn hình không còn hiện họ. Người có sẵn từ trước (`was`) thì giữ. */
export const stillHere = (people: Person[], was: readonly string[], ids: string[]) => ids.filter(id => was.includes(id) || people.some(p => p.id === id));
/** Đổi người phụ trách đầu tiên của kỹ thuật hoặc kinh doanh. */
export const setLead = (p: Project, k: 'tech' | 'sales', id: string): Project =>
  ({ ...p, ...(id && p[k === 'tech' ? 'sales' : 'tech'] === id ? { tech: '', sales: '' } : {}), [k]: id, units: p.units.map(u => ({ ...u, people: u.people.filter(x => x !== id) })), helpers: p.helpers.filter(h => h !== id) });
