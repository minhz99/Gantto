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
  if (!after) return !rows.length || rows.some(r => !r.after); // máy chủ chưa từng có dòng này: lúc thêm đã bị từ chối, nay xoá đi thì không mất gì
  if (!before) return rows.some(r => !r.before);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => !same(before[k], after[k])).every(k => rows.some(r => r.after && same(r.after[k], json(after[k]))));
}
const brief = (batch: Change[]) => batch.slice(0, 4).map(c => `${c.table} ${c.id} ${!c.after ? 'xoá' : !c.before ? 'thêm' : Object.keys(c.after).filter(k => !same(c.before![k], c.after![k])).map(k => `${k}=${JSON.stringify(c.after![k])?.slice(0, 60)}`).join(', ')}`).join('; ');

/** Thông báo hiện ra ngay lúc nhóm thứ `i` rời hàng chờ. */
function told(p: Player, i: number): string {
  const next = p.book.slice(i).find(x => x.kind === 'screen' && x.turn === p.book[i].turn);
  return next?.kind === 'screen' ? next.notice : '';
}
/** Lúc thêm bị từ chối và đã báo, nên lần xoá này không có gì để xoá, rồi chính máy này thêm lại (Hoàn tác). Trên máy chủ chỉ có lần thêm sau. */
function redone(p: Player, i: number, { table, id, after }: Change): boolean {
  if (after) return false;
  const adds = (e: Player['book'][number]) => e.kind !== 'screen' && e.batch.some(c => c.table === table && c.id === id && !c.before);
  const asked = p.book.findLastIndex((e, at) => at < i && e.kind === 'add' && e.batch.some(c => c.table === table && c.id === id && !c.after));
  return p.book.some((e, at) => at < i && e.kind === 'gone' && adds(e) && !!told(p, at)) && p.book.some((e, at) => at > asked && e.kind === 'add' && adds(e));
}
/** Những gì đã xảy ra với mục này ở hàng chờ của một máy, để tìm nguyên nhân khi hỏng. */
const trail = (p: Player, { table, id }: Change) => p.book.flatMap((e, i) => {
  if (e.kind === 'screen') return e.notice && p.book[i - 1]?.kind === 'gone' ? [`${e.turn} báo "${e.notice}"`] : [];
  const mine = e.batch.filter(c => c.table === table && c.id === id);
  return mine.length ? [`${e.turn} ${e.kind === 'add' ? 'vào hàng chờ' : 'rời hàng chờ'}: ${brief(mine)}`] : [];
}).join('; ');

/** Trả về số nhóm thay đổi đã lưu, và số nhóm bị từ chối có báo. */
export async function audit(world: World, players: Player[] = world.players) {
  // Lượt đầu để mọi máy gửi hết. Máy xong trước chưa chắc đã thấy phần máy sau vừa gửi, nên phải chờ thêm một lượt khi không ai còn gì để gửi.
  for (let i = 0; i < 2; i++) for (const p of players) await p.settled();
  const log = new Map<string, Log[]>();
  for (const r of await world.stack.sql<Log>(`select tbl, id, before, after from private.log where seq > ${world.since} order by seq`)) log.set(`${r.tbl} ${r.id}`, [...(log.get(`${r.tbl} ${r.id}`) ?? []), r]);
  const count = { saved: 0, refused: 0 }, lost: string[] = [], silent: string[] = [], wrong: string[] = [];
  for (const p of players) p.book.forEach((e, i) => {
    if (e.kind !== 'gone') return;
    const notice = told(p, i), missed = e.batch.filter(c => !landed(c, log) && !redone(p, i, c)), ok = !missed.length;
    if (ok) count.saved++; else { count.refused++; lost.push(`${p.name}: ${brief(e.batch)} (${notice})`); }
    // Buổi phần mềm tự chấm mà người khác vừa chấm trước thì lặng lẽ bỏ, xem autoDuties trong store.ts.
    const auto = e.batch.every(c => c.table === 'duties' && !c.before && c.id.startsWith('tu-'));
    if (!ok && !notice && !auto) silent.push(...missed.slice(0, 4).map(c => `${p.name}: ${brief([c])} | ${trail(p, c)} | máy chủ: ${(log.get(`${c.table} ${c.id}`) ?? []).map(r => (!r.after ? 'xoá' : !r.before ? 'thêm' : 'sửa')).join(', ')}`));
    if (ok && notice) wrong.push(`${p.name}: ${brief(e.batch)} (${notice})`);
  });
  assert.deepEqual(silent, [], 'thay đổi mất mà người dùng không được báo');
  const db = await world.data();
  assert.equal(validate(db), '', 'dữ liệu trên máy chủ phải sao lưu và khôi phục được');
  const twice = await world.stack.sql(`select person, date, shift from public.duties group by 1, 2, 3 having count(*) > 1`);
  assert.deepEqual(twice, [], 'một buổi chỉ có một dòng chấm công');
  const loose = await world.stack.sql(`select a.id from public.assignments a where a.project <> '' and not exists (select from public.projects p where p.id = a.project)`);
  assert.deepEqual(loose, [], 'không có lịch của dự án đã xoá'); // chuyến đi thì cố ý được để lại, xem bảng trips trong supabase/migrations
  for (const p of players) if (p.state.user?.role !== 'nhanvien') assert.equal(text(p.db), text(db), `${p.name} thấy đúng dữ liệu trên máy chủ`);
  return { ...count, wrong, lost };
}
/** Những ai đã sửa mục này, theo thứ tự, không kể dữ liệu mẫu. */
export const authors = async (world: World, table: string, id: string) => (await world.stack.sql<{ username: string }>(`select a.username from private.log l join public.accounts a on a.id = l.who where l.tbl = ${quote(table)} and l.id = ${quote(id)} and l.seq > ${world.since} order by l.seq`)).map(r => r.username.split('@')[0]);
