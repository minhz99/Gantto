// Đối chiếu cuối cùng: mỗi thay đổi người dùng đã làm hoặc phải có trên máy chủ, hoặc người đó phải được báo là chưa lưu. Không có trường hợp thứ ba.
import { assert } from 'vitest';
import { same, type Change } from '../src/changes';
import { validate } from '../src/logic';
import { text, type Player } from './player';
import { quote } from './stack';
import type { World } from './world';

interface Log { tbl: string; id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }
const json = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** Lịch sử trên máy chủ có thay đổi này không. */
function landed({ table, id, before, after }: Change, log: Map<string, Log[]>): boolean {
  const rows = log.get(`${table} ${id}`) ?? [];
  if (!after) return rows.some(r => !r.after);
  if (!before) return rows.some(r => !r.before);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => !same(before[k], after[k])).every(k => rows.some(r => r.after && same(r.after[k], json(after[k]))));
}
const brief = (batch: Change[]) => batch.slice(0, 4).map(c => `${c.table} ${c.id} ${!c.after ? 'xoá' : !c.before ? 'thêm' : Object.keys(c.after).filter(k => !same(c.before![k], c.after![k])).map(k => `${k}=${JSON.stringify(c.after![k])?.slice(0, 60)}`).join(', ')}`).join('; ');

/** Trả về số nhóm thay đổi đã lưu, và số nhóm bị từ chối có báo. */
export async function audit(world: World, players: Player[] = world.players) {
  for (const p of players) await p.settled();
  const log = new Map<string, Log[]>();
  for (const r of await world.stack.sql<Log>(`select tbl, id, before, after from private.log where seq > ${world.since} order by seq`)) log.set(`${r.tbl} ${r.id}`, [...(log.get(`${r.tbl} ${r.id}`) ?? []), r]);
  const count = { saved: 0, refused: 0 }, lost: string[] = [], silent: string[] = [], wrong: string[] = [];
  for (const p of players) p.book.forEach((e, i) => {
    if (e.kind !== 'gone') return;
    const next = p.book.slice(i).find(x => x.kind === 'screen' && x.turn === e.turn), notice = next?.kind === 'screen' ? next.notice : '', ok = e.batch.every(c => landed(c, log));
    if (ok) count.saved++; else { count.refused++; lost.push(`${p.name}: ${brief(e.batch)} (${notice})`); }
    if (!ok && !notice) silent.push(`${p.name}: ${brief(e.batch)}`);
    if (ok && notice) wrong.push(`${p.name}: ${brief(e.batch)} (${notice})`);
  });
  assert.deepEqual(silent, [], 'thay đổi mất mà người dùng không được báo');
  const db = await world.data();
  assert.equal(validate(db), '', 'dữ liệu trên máy chủ phải sao lưu và khôi phục được');
  const twice = await world.stack.sql(`select person, date, shift from public.duties group by 1, 2, 3 having count(*) > 1`);
  assert.deepEqual(twice, [], 'một buổi chỉ có một dòng chấm công');
  const loose = await world.stack.sql(`select a.id from public.assignments a where a.project <> '' and not exists (select from public.projects p where p.id = a.project)`);
  assert.deepEqual(loose, [], 'không có lịch của dự án đã xoá'); // chuyến đi thì cố ý được để lại, xem 20261225160000_lich_cong_tac.sql
  for (const p of players) if (p.state.user?.role !== 'nhanvien') assert.equal(text(p.db), text(db), `${p.name} thấy đúng dữ liệu trên máy chủ`);
  return { ...count, wrong, lost };
}
/** Những ai đã sửa mục này, theo thứ tự, không kể dữ liệu mẫu. */
export const authors = async (world: World, table: string, id: string) => (await world.stack.sql<{ username: string }>(`select a.username from private.log l join public.accounts a on a.id = l.who where l.tbl = ${quote(table)} and l.id = ${quote(id)} and l.seq > ${world.since} order by l.seq`)).map(r => r.username.split('@')[0]);
