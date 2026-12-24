// Chuyển dữ liệu bản 1 (chưa có mốc dự án) sang bản 2, để không mất những gì đã nhập.
import { addDays, defaultMilestones, today } from './logic';
import { makeSeed } from './seed';
import type { Project, Status } from './types';

interface ProjectV1 extends Omit<Project, 'milestones' | 'status'> {
  status: string; fileDate?: string; reportDate?: string; printDate?: string;
}
const STATUS: Record<string, Status> = { chuanbi: 'sap', hientruong: 'lam', baocao: 'viet', tamdung: 'tamdung', xong: 'xong' };

export function migrate(input: unknown): unknown {
  const db = input as { version?: number; projects?: ProjectV1[] } | null;
  if (db?.version !== 1 || !Array.isArray(db.projects)) return input;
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
      return { ...p, status: STATUS[p.status] ?? p.status, milestones };
    }),
  };
}
