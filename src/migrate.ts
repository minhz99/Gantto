// Điền những bảng và trường thêm về sau mà file sao lưu cũ chưa có, để file nào cũng khôi phục được.
import { blankProject } from './logic';
import { EARLIER, oldExtra, oldFields, typesFrom } from './settings';
import type { Project, Settings, Trip } from './types';

const { shared, viewers, helpers, units, rights, phase, phone, auditYear, auditBy, firstAudit, copies, products, waiting, waitingSince, data } = blankProject();
/** Điền các trường thêm về sau mà dữ liệu cũ chưa có. Chưa có quyền xem thì coi là chưa cho ai xem thêm. */
function upgrade<T extends object>(p: T) {
  const full = { shared, viewers, helpers, units, rights, phase, phone, auditYear, auditBy, firstAudit, copies, products, waiting, waitingSince, data, ...p };
  return { extra: Array.isArray(full.products) ? oldExtra(full) : {}, ...full };
}
const upgradeSettings = <T extends Partial<Settings>>(s: T, projects: Project[]) => ({ types: typesFrom(projects.filter(p => typeof p?.type === 'string')), works: [], marks: [], jobs: [], rules: {}, fields: oldFields({ copies: s.copies ?? false, audit: s.audit ?? '' }), ...s });
const upgradeTrip = <T extends Partial<Trip>>(t: T) => ({ step: '', gear: [], ...t });

const { types: _, ...earlier } = EARLIER;

export function migrate(input: unknown): unknown {
  const raw = input as { projects?: Project[]; settings?: Settings[]; trips?: Trip[]; people?: object[]; assignments?: object[] } | null;
  if (!Array.isArray(raw?.projects)) return input;
  const db = { ...raw, projects: raw.projects, ...(Array.isArray(raw.settings) ? { settings: raw.settings.map(s => upgradeSettings(s, raw.projects!)) } : {}), ...(Array.isArray(raw.trips) ? { trips: raw.trips.map(upgradeTrip) } : {}),
    ...(Array.isArray(raw.people) ? { people: raw.people.map(p => ({ team: '', ...p })) } : {}), ...(Array.isArray(raw.assignments) ? { assignments: raw.assignments.map(a => ({ work: '', ...a })) } : {}) };
  return { groups: [], customers: [], trips: [], settings: [upgradeSettings(earlier, db.projects)], ...db, projects: db.projects.map(upgrade) };
}
