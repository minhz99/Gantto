// Mỗi lượt (15 phút một lần), quyết định gửi gì cho từng điện thoại. Không gửi gì ngoài giờ, mỗi ngày nhiều nhất ba thông báo.
import { dm } from '../dates';
import * as L from '../logic';
import { entries, type Notice } from '../notices';
import { DEFAULTS } from '../reminders';
import { isMine, isOff, settingsOf, staffMay, tabOn } from '../settings';
import { isTask } from '../units';
import type { Db, Project, Trip } from '../types';

export interface Sub {
  id: string; endpoint: string; p256dh: string; auth: string;
  /** Giờ báo buổi sáng, 5 đến 10. */ morning: number;
  /** Nhắc lúc 17:30 nếu hôm nay chưa chấm công. */ remind: boolean;
  /** Đã báo thay đổi tới đây. */ seq: number;
  day: string | null; count: number; morning_on: string | null; evening_on: string | null; remind_on: string | null; last_at: string | null;
  person: string;
  notices: Notice[]; trips: { seq: number; id: string }[];
}
export interface Work { key: string; site: string; seq: number; subs: Sub[]; db: Db }
interface Message { title: string; body: string; tag: string; url: string }
export type Next = Pick<Sub, 'id' | 'seq' | 'day' | 'count' | 'morning_on' | 'evening_on' | 'remind_on' | 'last_at'>;

export const MAX_A_DAY = 3; // đổi số này thì đổi cả điều kiện trong public.push_work()
/** Thay đổi trong ngày gom lại, cách nhau ít nhất chừng này. */
const GAP = 3 * 3_600_000; // đổi giờ hay khoảng cách ở file này thì đổi cả điều kiện trong public.push_work()
const LINES = 3;
/** Máy chủ thông báo chỉ nhận tin tới khoảng 4 KB, dài hơn là từ chối mãi. Điện thoại cũng chỉ hiện chừng này, xem src/sw.js. */
const LONG = 500;

/** Giờ Việt Nam: ngày, và giờ dạng số thập phân (17,5 là 17:30). */
export function vietnam(now: Date) {
  const v = new Date(now.getTime() + 7 * 3_600_000);
  return { day: v.toISOString().slice(0, 10), hour: v.getUTCHours() + v.getUTCMinutes() / 60 };
}

/** Chuyến gắn với mốc thì ngày theo mốc, như trên lịch. */
const dated = (db: Db, t: Trip) => L.tripAt(t, db.projects);
const nameOf = (p: Project | undefined) => p?.company || 'Dự án';
const tripName = (db: Db, t: Trip) => t.title || nameOf(db.projects.find(p => p.id === t.project));
const span = (t: Trip) => (t.from && t.to && t.to !== t.from ? `${dm(t.from)} đến ${dm(t.to)}` : dm(t.from));
const list = (lines: string[]) => [...lines.slice(0, LINES), ...(lines.length > LINES ? [`và ${lines.length - LINES} mục khác`] : [])].join('\n');

/** Mốc đã trễ và sắp tới của các dự án tính là của người này, như phần Thông báo trên máy tính. */
function due(db: Db, person: string, today: string): string[] {
  return db.projects.filter(p => isMine(settingsOf(db), p, person))
    .flatMap(p => L.dueSteps(db, p, today, DEFAULTS.days).filter(s => isTask(settingsOf(db), p, s, person)).map(s => ({ p, s })))
    .sort((a, b) => a.s.plan.localeCompare(b.s.plan))
    .map(({ p, s }) => `${nameOf(p)}: ${s.name}, ${s.plan < today ? `trễ từ ${dm(s.plan)}` : s.plan === today ? 'hôm nay' : dm(s.plan)}`);
}
/** Người khác vừa đổi gì, và chuyến mình vừa được thêm vào. */
function changes(db: Db, s: Sub): string[] {
  const project = (id: string) => nameOf(db.projects.find(p => p.id === id));
  const trips = s.trips.map(x => db.trips.find(t => t.id === x.id)).filter((t): t is Trip => !!t).map(t => dated(db, t))
    .map(t => `Bạn được thêm vào chuyến ${tripName(db, t)}${t.from ? `, ${span(t)}` : ''}`);
  const edits = entries(s.notices).map(e => `${e.who || 'Ai đó'}, ${e.projects.map(project).join(', ')}: ${e.lines[0]}${e.lines.length > 1 ? ` và ${e.lines.length - 1} thay đổi khác` : ''}`);
  return [...trips, ...edits];
}

/** `sent[i]` là trạng thái khi mới gửi được tới tin thứ i, để tin sau hỏng thì lượt tới không gửi lại các tin trước. */
export function plan(s: Sub, w: Pick<Work, 'db' | 'seq'>, now: Date): { messages: Message[]; next: Next; sent: Next[] } {
  const { db } = w, { day, hour } = vietnam(now), set = settingsOf(db);
  const next: Next = { id: s.id, seq: s.seq, day, count: s.day === day ? s.count : 0, morning_on: s.morning_on, evening_on: s.evening_on, remind_on: s.remind_on, last_at: s.last_at };
  const messages: Message[] = [], sent: Next[] = [];
  const send = (m: Message, seq = next.seq) => { if (next.count >= MAX_A_DAY) return; messages.push({ ...m, body: m.body.length > LONG ? `${m.body.slice(0, LONG - 1)}…` : m.body }); next.count++; next.last_at = now.toISOString(); next.seq = seq; sent.push({ ...next }); };
  const awake = hour >= 6.5 && hour < 21.5;
  const pending = changes(db, s), top = Math.max(s.seq, ...s.notices.map(n => n.seq), ...s.trips.map(t => t.seq));
  // Không có gì liên quan thì nhảy tới bản mới nhất, để lượt sau khỏi xét lại.
  if (!pending.length) next.seq = Math.max(s.seq, w.seq);

  // Giờ sáng là người dùng tự chọn, nên báo đúng giờ đó dù trước 6 giờ 30.
  if (hour >= s.morning && hour < 12 && s.morning_on !== day) {
    next.morning_on = day;
    const steps = due(db, s.person, day), edits = pending.length > 1 ? `${pending.length} thay đổi ở dự án, như: ${pending[0]}` : pending[0];
    const body = steps.length ? [list(steps), edits].filter(Boolean).join('\n') : list(pending);
    if (body) send({ title: steps.length ? `${steps.length} mốc cần lo` : 'Thay đổi ở dự án của bạn', body, tag: 'sang', url: '#tong-quan' }, pending.length ? top : next.seq);
  }
  if (awake && hour >= 18 && s.evening_on !== day) {
    next.evening_on = day;
    const tomorrow = L.addDays(day, 1);
    const going = db.trips.filter(t => t.firm && t.people.some(c => c.person === s.person)).map(t => dated(db, t)).filter(t => t.from === tomorrow).map(t => `${tripName(db, t)}${t.place ? `, ${t.place}` : ''}, ${span(t)}`);
    if (going.length) send({ title: 'Ngày mai đi công tác', body: list(going), tag: 'chuyen', url: '#dieu-phoi' });
  }
  if (awake && s.remind && hour >= 17.5 && s.remind_on !== day) {
    next.remind_on = day; // không nhắc cũng ghi là đã xét, kẻo push_work() đọc lại cả dữ liệu ở mọi lượt tới 21 giờ 30
    const work = !isOff(set, day) && tabOn(set, 'cham-cong') && staffMay(set, 'cong');
    if (work && !db.duties.some(d => d.person === s.person && d.date === day)) send({ title: 'Bạn chưa chấm công hôm nay', body: 'Bấm để chấm công.', tag: 'cham-cong', url: '#cham-cong' });
  }
  if (awake && hour >= 7 && hour < 21 && pending.length && next.seq < top && (!next.last_at || now.getTime() - Date.parse(next.last_at) >= GAP))
    send({ title: 'Thay đổi ở dự án của bạn', body: list(pending), tag: 'thay-doi', url: '#tong-quan' }, top);
  return { messages, next, sent };
}
