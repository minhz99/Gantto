// Nhắc việc sắp đến hạn: mỗi người tự chọn, lưu trên máy của họ.
import { leftText } from './dates';
import type { Due } from './notices';

export interface Prefs {
  on: boolean;
  /** Báo trước hạn bấy nhiêu ngày. 0 là chỉ báo đúng ngày. */
  days: number;
  /** Giờ báo trong ngày, dạng 08:00. */
  time: string;
  /** Báo cả việc đã trễ. */
  late: boolean;
  /** Mọi dự án thấy được, không chỉ dự án của mình. */
  all: boolean;
}
export const DEFAULTS: Prefs = { on: true, days: 7, time: '08:00', late: true, all: false };
export const MAX_DAYS = 90;
export const prefsKey = (user: string) => `quan-ly-du-an/thong-bao/${user}`;
/** Hôm nay đã báo chưa. */
export const shownKey = (user: string) => `quan-ly-du-an/da-bao/${user}`;

export function readPrefs(text: string | null): Prefs {
  try {
    const v = { ...DEFAULTS, ...(JSON.parse(text ?? '{}') as Partial<Prefs>) };
    const days = Number.isInteger(v.days) && v.days >= 0 && v.days <= MAX_DAYS ? v.days : DEFAULTS.days;
    return { on: !!v.on, days, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? v.time : DEFAULTS.time, late: !!v.late, all: !!v.all };
  } catch { return DEFAULTS; }
}

/** Mỗi ngày báo một lần, từ giờ đã chọn. Mở phần mềm muộn hơn thì báo ngay lúc mở. */
export const isTime = (p: Prefs, now: Date, day: string, shownOn: string | null) =>
  p.on && shownOn !== day && `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` >= p.time;

const LINES = 4;
export function message(due: Due[], now: string): { title: string; body: string } {
  const lines = due.slice(0, LINES).map(({ project, step }) => `${project.company}: ${step.name}, ${leftText(step.plan, now).toLowerCase()}`);
  if (due.length > LINES) lines.push(`và ${due.length - LINES} việc khác`);
  return { title: `${due.length} việc trễ hoặc sắp đến hạn`, body: lines.join('\n') };
}
