// Chuyển hai file Excel cũ (quản lý dự án, trực thứ 7) thành dữ liệu của phần mềm.
// Không đọc số giấy tờ, ngày sinh hay điện thoại nhân viên.
import { addDays, blankProject, defaultMilestones, groupBy, weekday } from './logic';
import { settingsOf } from './settings';
import type { Assignment, Db, Dept, Duty, Kind, Person, Project, Shift } from './types';
import { ExcelError, readWorkbook, type Sheet, type Value } from './xlsx';

interface OldProject {
  no: number; year: number; company: string; type: string; sales: string; tech: string;
  signed: string; deadline: string; survey: string; visits: string[]; team: string[]; soft: string; hard: string;
  address: string; industry: string; contact: string; phone: string; auditYear: string; note: string;
}
export interface OldData {
  people: { name: string; dept: Dept }[];
  projects: OldProject[];
  schedule: { name: string; date: string; kind: Kind }[];
  duties: { name: string; date: string; place: string; shift: Shift }[];
  /** Những chỗ không đọc được, để người dùng tự xem lại. */
  warnings: string[];
}

const clean = (v: Value | undefined) => (v === undefined ? '' : String(v).normalize('NFC').replace(/[ \t\u00a0]+/g, ' ').trim());
const iso = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y >= 2010 && y < 2100 ? t.toISOString().slice(0, 10) : '';
};
/** Ngày kiểu số của Excel, hoặc chữ dạng 26.04.18 và 26/04/2018. */
export function toDate(v: Value | undefined): string {
  if (typeof v === 'number') return v > 40000 && v < 73050 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10) : '';
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})$/.exec(clean(v));
  return m ? iso(+m[3] + (m[3].length === 2 ? 2000 : 0), +m[2], +m[1]) : '';
}
const splitNames = (v: Value | undefined) => (typeof v === 'string' ? clean(v).split(/[\n,;/+]/).map(s => s.trim()).filter(s => /\p{L}{2}/u.test(s)) : []);

// Cột trong trang "Thoi han du an". Mỗi dự án hai dòng: dòng trên của kinh doanh, dòng dưới của kỹ thuật.
const C = { no: 1, code: 2, signed1: 3, company: 4, type: 5, signed: 6, deadline: 7, person: 8, survey: 9, visit: 10, visitEnd: 27, soft: 28, report: 29, hard: 30, note: 31 };

/** Ô liên hệ ghi lẫn tên, chức vụ, email và điện thoại trên nhiều dòng. */
function person(text: string) {
  const phones = text.match(/(?:\+84|\b0)[\d .-]{7,}\d/g) ?? [];
  const rest = phones.reduce((s, p) => s.replace(p, ''), text).split('\n')
    .map(l => l.replace(/^[\s,;:.()/-]+|[\s,;:(/-]+$/g, '').replace(/\s*[,;:-]?\s*(?:SĐT|ĐT|Tel|Mobile|Phone)\.?:?$/i, '')).filter(Boolean);
  return { contact: rest.join(', '), phone: phones.map(p => p.trim()).join(', ') };
}
const yearOf = (v: Value | undefined) => toDate(v).slice(0, 4) || (/^\d{1,2}\/(20\d{2})$/.exec(clean(v))?.[1] ?? '');

function readProjects(s: Sheet, info: Sheet | undefined, warnings: string[]): OldProject[] {
  if (clean(s.at(1, C.company)) !== 'Công ty' || clean(s.at(1, C.soft)) !== 'File mềm' || clean(s.at(1, C.hard)) !== 'In file cứng') {
    throw new ExcelError('Trang "Thoi han du an" có cột khác với mẫu, nên chưa nhập được.');
  }
  const details = new Map<number, number>();
  for (let r = 3; info && r <= info.rows; r++) { const n = info.at(r, 1); if (typeof n === 'number') details.set(n, r); }
  const out: OldProject[] = [];
  const odd: number[] = [];
  let year = 0;
  for (let r = 3; r <= s.rows; r++) {
    const no = s.at(r, C.no), company = clean(s.at(r, C.company)), sales = clean(s.at(r, C.person)), tech = clean(s.at(r + 1, C.person));
    if (typeof no !== 'number' || !company) continue;
    const both = (col: number) => [s.at(r, col), s.at(r + 1, col)].filter(v => clean(v) !== '');
    const date = (...cols: number[]) => cols.flatMap(both).map(toDate).find(Boolean) ?? '';
    const words = (col: number) => both(col).filter(v => !toDate(v) && /[\p{L}\d]/u.test(clean(v))).map(clean);
    const signed = date(C.signed, C.signed1), days = both(C.deadline).map(v => /^(\d{1,3}) ngày$/i.exec(clean(v))?.[1]).find(Boolean);
    const visits: string[] = [], team: string[] = [];
    for (let c = C.visit; c <= C.visitEnd; c++) for (const v of both(c)) {
      const d = toDate(v);
      if (d) visits.push(d); else if (splitNames(v).length) team.push(...splitNames(v)); else if (/\d/.test(clean(v))) odd.push(no);
    }
    const survey = date(C.survey), soft = date(C.soft), hard = date(C.hard);
    // Dòng gốc cuối sheet là danh sách tham khảo: không có người, không có ngày ký.
    if (!sales && !tech && !signed && !visits.length && !both(C.type).length) continue;
    const seen = [signed, survey, ...visits, soft, hard].filter(Boolean).sort();
    year = Number((signed || seen[0] || '').slice(0, 4)) || year;
    const row = details.get(no), at = (c: number) => (row && info ? clean(info.at(row, c)) : '');
    const join = (...v: string[]) => v.filter(Boolean).join('\n');
    const labelled = (label: string, col: number) => words(col).map(v => `${label}: ${v}`);
    const type = clean(s.at(r, C.type));
    out.push({
      no, year, company, sales, tech, signed, survey, soft, hard, team: [...new Set(team)], visits: [...new Set(visits)].sort(),
      type,
      deadline: date(C.deadline) || (signed && days ? addDays(signed, +days) : ''),
      address: join(...[at(5), at(4), at(3)]), industry: at(6), ...person(at(14)), auditYear: row && info ? yearOf(info.at(row, 9)) : '',
      note: join(...labelled('Thời hạn trong file cũ', C.deadline), ...labelled('Khảo sát', C.survey), ...labelled('Bản mềm', C.soft), ...labelled('Báo cáo', C.report), ...labelled('Bản cứng', C.hard), ...words(C.note), at(12), at(13), at(15)),
    });
  }
  if (odd.length) warnings.push(`Có ngày đi hiện trường không đọc được ở dự án số ${[...new Set(odd)].join(', ')}.`);
  return out;
}

const CODES: Record<string, Kind> = { '1.1': 'khaosat', '2.2': 'hientruong', '3.3': 'nghi', '4.4': 'trong', '5.5': 'dichuyen', '6.6': 'baocao', '7.7': 'dihoc' };

function readSchedule(s: Sheet): OldData['schedule'] {
  const out: OldData['schedule'] = [];
  let year = 0, month = 0;
  for (let r = 1; r <= s.rows; r++) {
    const name = clean(s.at(r, 1)), y = /^Năm (\d{4})$/.exec(name);
    if (y) { year = +y[1]; month = 0; continue; }
    if (name === 'Tháng') { month = Number(s.at(r, 3)) || 0; continue; }
    if (!year || !month || !/\p{L}{2}/u.test(name)) continue;
    for (let d = 1; d <= 31; d++) {
      const kind = CODES[clean(s.at(r, d + 1))], date = iso(year, month, d);
      if (kind && date) out.push({ name, date, kind });
    }
  }
  return out;
}

function readDuties(sheets: Sheet[], warnings: string[]): OldData['duties'] {
  const out: OldData['duties'] = [];
  for (const s of sheets) {
    // Mỗi tuần rộng 8 cột: S, tên, trống, C, tên. Ngày nằm ở cột thứ ba của tuần, dòng 3.
    for (let start = 3; start <= 35; start += 8) {
      const date = toDate(s.at(3, start + 2));
      if (!date) continue;
      let place: string = 'CT', offices = 0;
      const found: OldData['duties'] = [];
      for (let r = 5; r <= s.rows; r++) {
        const label = clean(s.at(r, 2));
        if (/^Công tác/i.test(label)) place = 'CT';
        else if (/^VP/i.test(label)) place = offices++ ? 'VP2' : 'VP1';
        else if (label) break;
        for (const [col, fallback] of [[start, 'S'], [start + 3, 'C']] as const) {
          const mark = clean(s.at(r, col)).toUpperCase();
          const shifts: Shift[] = mark === 'S+C' ? ['S', 'C'] : mark === fallback ? [fallback] : [];
          for (const name of shifts.length ? splitNames(s.at(r, col + 1)) : []) for (const shift of shifts) found.push({ name, date, place, shift });
        }
      }
      if (!found.length) continue;
      if (weekday(date) === 6) out.push(...found);
      else warnings.push(`Trang ${s.name}: ngày ${date.split('-').reverse().join('/')} không phải thứ 7 nên bỏ qua.`);
    }
  }
  return out;
}

export async function readOldFiles(files: ArrayBuffer[]): Promise<OldData> {
  const out: OldData = { people: [], projects: [], schedule: [], duties: [], warnings: [] };
  for (const file of files) {
    const book = await readWorkbook(file, n => ['Thoi han du an', 'Thong tin', 'Lịch CT', 'Nhân sự'].includes(n) || /^T\d{1,2}$/.test(n));
    const main = book.get('Thoi han du an'), months = [...book.values()].filter(s => /^T\d/.test(s.name));
    if (!main && !months.length) throw new ExcelError('Không thấy trang "Thoi han du an" hay các trang T1 đến T12. Hãy chọn đúng hai file quản lý dự án và lịch thứ 7.');
    if (main) {
      out.projects.push(...readProjects(main, book.get('Thong tin'), out.warnings));
      const staff = book.get('Nhân sự'), plan = book.get('Lịch CT');
      // Dưới dòng "Tổng" là thống kê từng năm, lặp lại tên.
      for (let r = 5; staff && r <= staff.rows && clean(staff.at(r, 1)) !== 'Tổng'; r++) for (const [col, dept] of [[2, 'KT'], [5, 'KD']] as const) {
        const name = clean(staff.at(r, col));
        if (/\p{L}{2}/u.test(name) && typeof staff.at(r, col - 1) === 'number') out.people.push({ name, dept });
      }
      if (plan) out.schedule.push(...readSchedule(plan));
    }
    out.duties.push(...readDuties(months, out.warnings));
  }
  return out;
}

// ---------- Ghép tên ----------

const key = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const plain = (s: string) => key(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
export const NEW = '+', SKIP = '';
/** Tên trong file: `sure` là trùng hẳn với danh sách nhân sự. `guess` là tên đầy đủ, NEW hoặc SKIP. */
export interface NameUse { name: string; dept: Dept; count: number; last: string; sure: boolean; guess: string }

/** Phần dữ liệu sẽ nhập, từ năm đã chọn trở đi. */
function since(old: OldData, from: number) {
  const start = `${from}-01-01`;
  return {
    projects: old.projects.filter(p => p.year >= from),
    schedule: old.schedule.filter(x => x.date >= start), duties: old.duties.filter(x => x.date >= start), start,
  };
}

export function names(old: OldData, from: number): NameUse[] {
  const part = since(old, from), roster = new Map(old.people.map(p => [key(p.name), p]));
  const uses = new Map<string, NameUse>();
  const use = (name: string, date: string, dept: Dept = 'KT') => {
    if (!name) return;
    const known = roster.get(key(name)), k = known ? key(known.name) : key(name);
    const u = uses.get(k) ?? { name: known?.name ?? name, dept: known?.dept ?? dept, count: 0, last: '', sure: !!known, guess: known?.name ?? NEW };
    u.count++;
    if (date > u.last) u.last = date;
    uses.set(k, u);
  };
  for (const p of part.projects) {
    const last = p.visits.at(-1) ?? p.signed;
    use(p.tech, last); use(p.sales, last, 'KD');
    for (const n of p.team) use(n, last);
  }
  for (const x of [...part.schedule, ...part.duties]) use(x.name, x.date);
  const all = [...uses.values()];
  for (const u of all.filter(x => !x.sure)) {
    // "Mr.An" là An. "Bình A", "Bình B" là người thứ nhất, thứ hai cùng tên Bình.
    const letter = /\s([A-D])$/i.exec(u.name)?.[1].toUpperCase();
    const short = plain(u.name.replace(/^mr\.?\s*/i, '').replace(/\s[A-D]$/i, ''));
    const fits = old.people.filter(p => p.dept === u.dept && (` ${plain(p.name)}`.endsWith(` ${short}`) || ` ${short}`.endsWith(` ${plain(p.name)}`)));
    const recent = (p: { name: string }) => uses.get(key(p.name))?.last ?? '';
    // Tên gọi thường chỉ người đang làm lúc đó, không phải người cùng tên đã nghỉ. Không có thì lấy người vào sau cùng.
    const active = fits.filter(p => recent(p) && recent(p) >= addDays(u.last || '2010-01-01', -200)).sort((a, b) => recent(b).localeCompare(recent(a)));
    const best = letter && letter !== 'A' ? fits[letter.charCodeAt(0) - 65] : active[0] ?? fits.at(-1);
    if (best) u.guess = best.name;
  }
  return all.sort((a, b) => Number(a.sure) - Number(b.sure) || b.count - a.count);
}

/** "Bình B" giữ nguyên, còn lại lấy tên cuối. */
const shortName = (name: string) => (/\s\p{L}$/u.test(name) ? name : name.split(' ').at(-1) ?? name);

// ---------- Ghép vào dữ liệu đang có ----------

export interface Result { db: Db; added: { people: number; projects: number; open: number; assignments: number; duties: number }; skipped: number }

/** Chỉ thêm những gì chưa có. Không sửa, không xoá dữ liệu đang có, nên nhập lại lần nữa cũng không nhân đôi. */
export function importOld(db: Db, old: OldData, from: number, choice: Record<string, string>, today: string): Result {
  const part = since(old, from), uses = names(old, from);
  const people = [...db.people], projects = [...db.projects], assignments = [...db.assignments], duties = [...db.duties];
  const byName = new Map(people.map(p => [key(p.name), p.id])), usedIds = new Set(people.map(p => p.id));
  /** Hùng và Hưng bỏ dấu ra giống nhau, nên người sau thêm số. */
  const freeId = (base: string) => { let id = base; for (let i = 2; usedIds.has(id); i++) id = `${base}-${i}`; usedIds.add(id); return id; };
  const newest = uses.reduce((m, u) => (u.last > m && u.last <= today ? u.last : m), '');
  const alive = newest ? addDays(newest, -365) : '';
  const full = (u: NameUse) => { const g = u.sure ? u.name : choice[u.name] ?? u.guess; return g === NEW ? u.name : g; };
  const last = new Map<string, string>();
  for (const u of uses) { const k = key(full(u)); if (u.last >= (last.get(k) ?? '')) last.set(k, u.last); }
  const ids = new Map<string, string>();
  for (const u of uses) {
    const name = full(u);
    if (!name) continue;
    let id = byName.get(key(name));
    if (!id) {
      const known = old.people.find(p => key(p.name) === key(name));
      id = freeId(`x-nv-${plain(name).replace(/[^a-z0-9]+/g, '-')}`);
      const p: Person = { id, name, short: shortName(name), dept: known?.dept ?? u.dept, active: (last.get(key(name)) ?? '') >= alive };
      people.push(p);
      byName.set(key(name), id);
    }
    ids.set(key(u.name), id);
  }
  const id = (name: string) => ids.get(key(name)) ?? '';
  // Hai người cùng tên gọi thì thêm tên đệm, vẫn trùng thì dùng cả họ tên.
  const fresh = people.slice(db.people.length);
  for (const words of [2, 9]) for (const group of groupBy(people, p => key(p.short)).values()) if (group.length > 1) for (const p of group) {
    if (fresh.includes(p)) p.short = p.name.split(' ').slice(-words).join(' ');
  }

  const have = new Set(projects.map(p => p.id)), twin = new Set(projects.map(p => `${key(p.company)}|${p.signed}`));
  let skipped = 0;
  // Hai dự án khác nhau cùng số thứ tự (chọn hai file cùng lúc) thì dự án sau thêm năm, vẫn trùng thì thêm số.
  const pids = new Map<OldProject, string>(), numbers = new Set<string>();
  for (const p of old.projects) {
    let pid = `x-da-${p.no}`;
    for (let i = 1; numbers.has(pid); i++) pid = `x-da-${p.no}-${p.year}${i > 1 ? `-${i}` : ''}`;
    numbers.add(pid);
    pids.set(p, pid);
  }
  const asksLast = settingsOf(db).fields.some(x => x.key === 'lantruoc');
  const taken = new Set(assignments.map(a => a.person + a.date));
  const visitors = groupBy(part.projects.flatMap(p => {
    const team = [...new Set([p.tech, ...p.team].map(id).filter(Boolean))];
    return p.visits.map(date => ({ date, team, project: pids.get(p)! }));
  }), v => v.date);
  for (const p of part.projects) {
    const pid = pids.get(p)!, mate = `${key(p.company)}|${p.signed}`;
    if (have.has(pid) || twin.has(mate)) { skipped++; continue; }
    have.add(pid);
    const done: Record<string, string> = { khaosat: p.survey, mem: p.soft, cung: p.hard };
    projects.push({
      ...blankProject(), id: pid, company: p.company, type: p.type,
      // Có ngày bản cứng là đã xong, kể cả khi file cũ quên ghi ngày bản mềm.
      status: p.hard && !p.soft ? 'xong' : 'auto',
      tech: id(p.tech), sales: id(p.sales), signed: p.signed, deadline: p.deadline,
      milestones: defaultMilestones().map(m => ({ ...m, done: done[m.key] ?? '' })),
      industry: p.industry, address: p.address, contact: p.contact, phone: p.phone, auditYear: p.auditYear,
      ...(p.auditYear && !asksLast ? { note: [`Lần làm gần nhất: ${p.auditYear}`, p.note].filter(Boolean).join('\n') } : { note: p.note, extra: p.auditYear ? { lantruoc: p.auditYear } : {} }),
    } satisfies Project);
  }
  const valid = new Set(projects.map(p => p.id));
  const put = (a: Omit<Assignment, 'id'>) => {
    if (a.project && !valid.has(a.project)) a.project = '';
    assignments.push({ ...a, id: `x-lc-${a.person}-${a.date}-${a.kind}${a.project && `-${a.project}`}` });
  };
  // Lịch CT ghi ai làm gì mỗi ngày nhưng không ghi dự án, nên lấy dự án từ ngày đi hiện trường.
  const fromPlan = new Set<string>();
  for (const x of part.schedule) {
    const person = id(x.name), k = person + x.date;
    if (!person || taken.has(k) || fromPlan.has(k)) continue;
    fromPlan.add(k);
    const near = x.kind === 'dichuyen' ? [0, 1, -1] : x.kind === 'hientruong' || x.kind === 'khaosat' ? [0] : [];
    const trips = near.flatMap(n => visitors.get(addDays(x.date, n)) ?? []);
    // Không có tên trong nhóm, nhưng hôm đó chỉ một dự án có người đi thì là dự án đó.
    const trip = trips.find(v => v.team.includes(person)) ?? (x.kind !== 'dichuyen' && new Set(trips.map(v => v.project)).size === 1 ? trips[0] : undefined);
    put({ person, date: x.date, kind: x.kind, project: trip?.project ?? '' });
  }
  // Ngày đi hiện trường ghi ở trang dự án mà Lịch CT chưa có thì thêm cho cả nhóm.
  const added = new Set<string>();
  for (const v of [...visitors.values()].flat()) {
    if (v.date < part.start) continue;
    for (const person of v.team) {
      const k = person + v.date;
      if (taken.has(k) || fromPlan.has(k) || added.has(k + v.project)) continue;
      added.add(k + v.project);
      put({ person, date: v.date, kind: 'hientruong', project: v.project });
    }
  }
  const slots = new Set(duties.map(d => d.person + d.date + d.shift));
  const newDuties = new Map<string, Duty>();
  for (const x of part.duties) {
    const person = id(x.name);
    if (!person || slots.has(person + x.date + x.shift)) continue;
    const did = `x-tt-${person}-${x.date}-${x.shift}-${x.place}`;
    newDuties.set(did, { id: did, person, date: x.date, place: x.place, shift: x.shift });
  }
  duties.push(...newDuties.values());
  const next: Db = { version: 2, people, projects, assignments, duties, trips: db.trips, groups: db.groups, settings: db.settings };
  return {
    db: next, skipped,
    added: {
      people: people.length - db.people.length, projects: projects.length - db.projects.length,
      open: projects.slice(db.projects.length).filter(p => p.status !== 'xong' && !(p.milestones[1].done && p.milestones[2].done)).length,
      assignments: assignments.length - db.assignments.length, duties: duties.length - db.duties.length,
    },
  };
}
