// Chuyển dữ liệu bản cũ (chưa có mốc dự án, chưa có quyền xem) sang bản hiện tại, để không mất những gì đã nhập.
import { addDays, blankProject, defaultMilestones, today } from './logic';
import { makeSeed } from './seed';
import { EARLIER, oldExtra, oldFields, typesFrom } from './settings';
import type { Project, Settings, Status, Trip } from './types';

interface ProjectV1 extends Omit<Project, 'milestones' | 'status'> {
  status: string; fileDate?: string; reportDate?: string; printDate?: string;
}
const STATUS: Record<string, Status> = { chuanbi: 'sap', hientruong: 'lam', baocao: 'viet', tamdung: 'tamdung', xong: 'xong' };

const { shared, viewers, helpers, units, rights, phase, phone, auditYear, auditBy, firstAudit, copies, products, waiting, waitingSince, data } = blankProject();
/** Điền các trường thêm về sau mà dữ liệu cũ chưa có. Chưa có quyền xem thì coi là chưa cho ai xem thêm. */
function upgrade<T extends object>(p: T) {
  const full = { shared, viewers, helpers, units, rights, phase, phone, auditYear, auditBy, firstAudit, copies, products, waiting, waitingSince, data, ...p };
  return { extra: Array.isArray(full.products) ? oldExtra(full) : {}, ...full };
}
const upgradeSettings = <T extends Partial<Settings>>(s: T, projects: ProjectV1[]) => ({ types: typesFrom(projects.filter(p => typeof p?.type === 'string')), works: [], marks: [], jobs: [], rules: {}, fields: oldFields({ copies: s.copies ?? false, audit: s.audit ?? '' }), ...s });
const upgradeTrip = <T extends Partial<Trip>>(t: T) => ({ step: '', gear: [], ...t });

const { types: _, ...earlier } = EARLIER;

export function migrate(input: unknown): unknown {
  const raw = input as { version?: number; projects?: ProjectV1[]; settings?: Settings[]; trips?: Trip[]; people?: object[]; assignments?: object[] } | null;
  if (!Array.isArray(raw?.projects)) return input;
  const db = { ...raw, projects: raw.projects, ...(Array.isArray(raw.settings) ? { settings: raw.settings.map(s => upgradeSettings(s, raw.projects!)) } : {}), ...(Array.isArray(raw.trips) ? { trips: raw.trips.map(upgradeTrip) } : {}),
    ...(Array.isArray(raw.people) ? { people: raw.people.map(p => ({ team: '', ...p })) } : {}), ...(Array.isArray(raw.assignments) ? { assignments: raw.assignments.map(a => ({ work: '', ...a })) } : {}) };
  if (db.version !== 1) return { groups: [], customers: [], trips: [], settings: [upgradeSettings(earlier, db.projects)], ...db, projects: db.projects.map(upgrade) };
  const sample = makeSeed(today()).projects;
  return {
    groups: [],
    customers: [],
    trips: [],
    settings: [upgradeSettings(earlier, db.projects)],
    ...db,
    version: 2,
    projects: db.projects.map(({ fileDate, reportDate, printDate, ...p }) => {
      const same = sample.find(s => s.id === p.id && s.company === p.company);
      const milestones = (same?.milestones ?? defaultMilestones()).map(m => ({
        ...m, done: (m.key === 'mem' && fileDate) || (m.key === 'cung' && printDate)
          // Lịch mẫu của bản 1 không có ngày khảo sát.
          || (m.key === 'khaosat' && same && p.status === 'hientruong' && addDays(same.signed, 8)) || m.done,
      }));
      if (reportDate) milestones.splice(2, 0, { key: 'baocao', name: 'Báo cáo', plan: '', done: reportDate });
      return upgrade({ ...p, status: STATUS[p.status] ?? p.status, milestones });
    }),
  };
}
