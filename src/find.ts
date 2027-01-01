// Tìm chung cho mọi trang: dự án, khách hàng, người, trang và việc hay làm.
import { calledOf, clientOf, clientsOf, kindYear, plain, type Client } from './customers';
import { isOpen } from './logic';
import type { Db, Person, Project } from './types';
import { leadsOf } from './units';

export type Hit = { kind: 'project'; project: Project } | { kind: 'client'; client: Client } | { kind: 'person'; person: Person };

const MOST = 6;
/** Mọi từ đã gõ đều phải có. Khớp từ đầu tên, rồi đầu một từ, thì đứng trước. */
export function rank(text: string, words: string[]): number {
  const t = plain(text);
  if (!words.every(w => t.includes(w))) return 0;
  return t.startsWith(words[0]) ? 3 : words.every(w => ` ${t}`.includes(` ${w}`)) ? 2 : 1;
}
export const wordsOf = (q: string) => plain(q).split(/\s+/).filter(Boolean);
function best<T>(list: T[], text: (x: T) => string, words: string[], most = MOST): T[] {
  return list.map((x, i) => ({ x, i, r: rank(text(x), words) })).filter(o => o.r).sort((a, b) => b.r - a.r || a.i - b.i).slice(0, most).map(o => o.x);
}

/** Dự án mới ký đứng trước khi khớp như nhau. */
export function find(db: Db, q: string): Hit[] {
  const words = wordsOf(q);
  if (!words.length) return [];
  const projects = [...db.projects].sort((a, b) => b.signed.localeCompare(a.signed));
  return [
    ...best(projects, p => `${p.company} ${clientOf(db, p.id)?.name ?? ''} ${kindYear(p)}`, words).map((project): Hit => ({ kind: 'project', project })),
    ...best(clientsOf(db), c => `${calledOf(c)} ${c.name}`, words, 4).map((client): Hit => ({ kind: 'client', client })),
    ...best(db.people.filter(p => p.active || db.projects.some(x => isOpen(x) && leadsOf(x).includes(p.id))), p => `${p.name} ${p.short}`, words, 4).map((person): Hit => ({ kind: 'person', person })),
  ];
}
export { best };
