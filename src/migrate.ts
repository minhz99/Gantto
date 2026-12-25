// Chuyển dữ liệu bản cũ (chưa có mốc dự án, chưa có quyền xem) sang bản hiện tại, để không mất những gì đã nhập.
import { addDays, blankProject, defaultMilestones, today } from './logic';
import { makeSeed } from './seed';
import { EARLIER } from './settings';
import type { Project, Status } from './types';

interface ProjectV1 extends Omit<Project, 'milestones' | 'status'> {
  status: string; fileDate?: string; reportDate?: string; printDate?: string;
}
const STATUS: Record<string, Status> = { chuanbi: 'sap', hientruong: 'lam', baocao: 'viet', tamdung: 'tamdung', xong: 'xong' };

const { shared, viewers, helpers, phone, auditYear, auditBy, firstAudit, copies, products, waiting, waitingSince, data } = blankProject();
/** Điền các trường thêm về sau mà dữ liệu cũ chưa có. Chưa có quyền xem thì coi là chưa cho ai xem thêm. */
export const upgrade = <T extends object>(p: T) => ({ shared, viewers, helpers, phone, auditYear, auditBy, firstAudit, copies, products, waiting, waitingSince, data, ...p });

export function migrate(input: unknown): unknown {
  const db = input as { version?: number; projects?: ProjectV1[] } | null;
  if (!Array.isArray(db?.projects)) return input;
  if (db.version !== 1) return { groups: [], settings: [EARLIER], ...db, projects: db.projects.map(upgrade) };
  const sample = makeSeed(today()).projects;
  return {
    groups: [],
    settings: [EARLIER],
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
