// Chuyển dữ liệu bản cũ (chưa có mốc dự án, chưa có quyền xem) sang bản hiện tại, để không mất những gì đã nhập.
import { addDays, defaultMilestones, today } from './logic';
import { makeSeed } from './seed';
import type { Project, Status } from './types';

interface ProjectV1 extends Omit<Project, 'milestones' | 'status' | 'shared' | 'viewers'> {
  status: string; fileDate?: string; reportDate?: string; printDate?: string;
}
const STATUS: Record<string, Status> = { chuanbi: 'sap', hientruong: 'lam', baocao: 'viet', tamdung: 'tamdung', xong: 'xong' };

/** Dữ liệu lưu trước khi có quyền xem từng dự án thì coi là chưa cho ai xem thêm. */
export const withViewers = <T extends object>(p: T) => ({ shared: false, viewers: [], ...p });

export function migrate(input: unknown): unknown {
  const db = input as { version?: number; projects?: ProjectV1[] } | null;
  if (!Array.isArray(db?.projects)) return input;
  if (db.version !== 1) return { ...db, projects: db.projects.map(withViewers) };
  const sample = makeSeed(today()).projects;
  return {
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
      return withViewers({ ...p, status: STATUS[p.status] ?? p.status, milestones });
    }),
  };
}
