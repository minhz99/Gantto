// Thông báo cho người phụ trách và người hỗ trợ. Phần "ai đổi gì" lấy từ lịch sử trên máy chủ, phần "sắp đến hạn" tính tại chỗ.
import * as L from './logic';
import { DEFAULTS, type Prefs } from './reminders';
import type { Db, Milestone, Project } from './types';
import { dmy } from './dates';
import { isMine, settingsOf } from './settings';
import { isTask } from './units';

export type Dates = Pick<Project, 'deadline' | 'milestones' | 'products'>;
export interface Notice {
  seq: number; at: string; who: string; project: string;
  /** Vừa được đưa vào dự án. Khi đó không có before và after. */
  added: boolean; before: Dates | null; after: Dates | null;
}
export interface Notices { seen: number; list: Notice[] }

const date = (d: string) => dmy(d) || 'chưa đặt';
const span = (m: Milestone) => (m.from && m.plan ? `${dmy(m.from)} – ${dmy(m.plan)}` : date(m.plan));

/** Các dòng mô tả khác nhau giữa hai bản. */
export function describe(a: Dates, b: Dates): string[] {
  const out: string[] = [];
  const move = (name: string, x: string, y: string) => { if (x !== y) out.push(`${name}: ${x} → ${y}`); };
  // Khi thêm sản phẩm đầu tiên, hạn chung chuyển vào sản phẩm, không phải bị bỏ.
  if (!b.products.length && !a.products.length) move('Thời hạn', date(a.deadline), date(b.deadline));
  for (const p of b.products) {
    const old = a.products.find(x => x.id === p.id);
    if (!old) out.push(`Thêm sản phẩm ${p.name}, hạn ${date(p.deadline)}`);
    else { move(`Hạn ${p.name}`, date(old.deadline), date(p.deadline)); move(`Số quyển ${p.name}`, String(old.copies), String(p.copies)); }
  }
  for (const p of a.products) if (!b.products.some(x => x.id === p.id)) out.push(`Bỏ sản phẩm ${p.name}`);
  if (a.products.length !== b.products.length) return out; // các mốc đi theo sản phẩm, không kể lại từng mốc
  const full = (m: Milestone, d: Dates) => [m.name, d.products.find(x => x.id === m.product)?.name].filter(Boolean).join(' ');
  for (const m of b.milestones) {
    const old = a.milestones.find(x => x.key === m.key), name = full(m, b);
    if (!old) { out.push(`Thêm mốc ${name}${m.plan ? `, ${span(m)}` : ''}`); continue; }
    if (m.done !== old.done) out.push(m.done ? `${name}: xong ${dmy(m.done)}` : `${name}: chưa xong`);
    move(name, span(old), span(m));
  }
  for (const m of a.milestones) if (!b.milestones.some(x => x.key === m.key)) out.push(`Bỏ mốc ${full(m, a)}`);
  return out;
}

interface Entry { seq: number; at: string; who: string; projects: string[]; lines: string[] }
const HOUR = 3_600_000;

/** Gộp cho dễ đọc: nhiều lần sửa liền nhau của một người vào một dự án là một mục, nhập nhiều dự án một lúc cũng là một mục. Mới nhất ở trên. */
export function entries(list: Notice[]): Entry[] {
  const out: Entry[] = [], open = new Map<string, { n: Notice; e: Entry; first: Dates }>(), batches = new Map<string, Entry>();
  for (const n of [...list].sort((a, b) => a.seq - b.seq)) {
    const key = `${n.who}|${n.project}`;
    if (n.added || !n.before || !n.after) {
      const same = batches.get(`${n.who}|${n.at}`);
      if (same) { same.projects.push(n.project); same.seq = n.seq; continue; }
      const e = { seq: n.seq, at: n.at, who: n.who, projects: [n.project], lines: ['Đưa bạn vào dự án'] };
      batches.set(`${n.who}|${n.at}`, e);
      out.push(e);
      continue;
    }
    const last = open.get(key);
    if (last && Date.parse(n.at) - Date.parse(last.n.at) < HOUR) {
      Object.assign(last.e, { seq: n.seq, at: n.at, lines: describe(last.first, n.after) });
      last.n = n;
      continue;
    }
    const e = { seq: n.seq, at: n.at, who: n.who, projects: [n.project], lines: describe(n.before, n.after) };
    open.set(key, { n, e, first: n.before });
    out.push(e);
  }
  return out.filter(e => e.lines.length).sort((a, b) => b.seq - a.seq);
}

export interface Due { project: Project; step: L.Step }
/** Mốc và thời hạn đã trễ hoặc sắp tới của các dự án tính là của người này, hoặc của mọi dự án nếu họ chọn vậy. */
export function dueFor(db: Db, person: string, now: string, { days, late, all }: Pick<Prefs, 'days' | 'late' | 'all'> = DEFAULTS): Due[] {
  if (!person) return [];
  const s = settingsOf(db);
  return db.projects
    .filter(p => all || isMine(s, p, person))
    .flatMap(p => L.dueSteps(db, p, now, days).filter(x => (late || x.plan >= now) && (all || isTask(s, p, x, person))).map(step => ({ project: p, step })))
    .sort((a, b) => a.step.plan.localeCompare(b.step.plan));
}
