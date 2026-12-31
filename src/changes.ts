// Thay đổi theo từng bản ghi. Trình duyệt và máy chủ dùng chung, để nhiều người sửa cùng lúc không đè nhau.
import type { Db } from './types';

export const TABLES = ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] as const;
type Table = (typeof TABLES)[number];
export type Item = { id: string } & Record<string, unknown>;
/** `before` là bản người dùng nhìn thấy lúc sửa, null là thêm mới. `after` null là xoá. */
export interface Change { table: Table; id: string; before: Item | null; after: Item | null }

/** Có người đã sửa đúng chỗ này trước. */
export class ConflictError extends Error {}

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every(k => Object.hasOwn(y, k) && same(x[k], y[k]));
}

const list = (db: Db, table: Table) => db[table] as unknown as Item[];

export function diff(from: Db, to: Db): Change[] {
  return TABLES.flatMap(table => {
    if (from[table] === to[table]) return [];
    const old = new Map(list(from, table).map(x => [x.id, x]));
    const out: Change[] = [];
    for (const after of list(to, table)) {
      const before = old.get(after.id) ?? null;
      old.delete(after.id);
      if (!same(before, after)) out.push({ table, id: after.id, before, after });
    }
    for (const before of old.values()) out.push({ table, id: before.id, before, after: null });
    return out;
  });
}

const shiftOf = (x: Item | null) => (x ? `${x.person}|${x.date}|${x.shift}` : '');
/** Thêm và sửa theo thứ tự bảng, xoá theo thứ tự ngược lại, như hàm save() trong database. Cắt ra nhiều lần gửi theo thứ tự này thì không lần nào trỏ tới mục chưa có.
    Đổi loại công là xoá dòng cũ và thêm dòng mới cho cùng một buổi, nên dòng cũ phải đi ngay trước dòng mới: database không nhận một buổi có hai dòng. */
export function ordered(changes: Change[]): Change[] {
  const at = (c: Change) => TABLES.indexOf(c.table);
  const writes = changes.filter(c => c.after).sort((a, b) => at(a) - at(b)), gone = changes.filter(c => !c.after).sort((a, b) => at(b) - at(a));
  const old = new Map<string, Change[]>(), early = new Set<Change>();
  for (const c of gone) if (c.table === 'duties') old.set(shiftOf(c.before), [...(old.get(shiftOf(c.before)) ?? []), c]);
  const first = writes.flatMap(c => {
    const same = c.table === 'duties' ? (old.get(shiftOf(c.after)) ?? []).filter(x => !early.has(x)) : [];
    same.forEach(x => early.add(x));
    return [...same, c];
  });
  return [...first, ...gone.filter(c => !early.has(c))];
}
/** Chia thành từng nhóm không quá `size` thay đổi, giữ đúng thứ tự của ordered(). */
export function chunks(changes: Change[], size: number): Change[][] {
  const list = ordered(changes), out: Change[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Ghép thay đổi vào bản hiện tại theo từng trường. Hai người sửa hai trường khác nhau thì giữ cả hai. */
export function merge(current: Item | null, { before, after }: Change): Item | null {
  if (same(current, after)) return current;
  if (!before) {
    if (current) throw new ConflictError();
    return after;
  }
  if (!current) throw new ConflictError();
  if (!after) {
    if (!same(current, before)) throw new ConflictError();
    return null;
  }
  const out: Item = { ...current };
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (same(before[k], after[k]) || same(current[k], after[k])) continue;
    if (!same(current[k], before[k])) throw new ConflictError();
    if (Object.hasOwn(after, k)) out[k] = after[k]; else delete out[k];
  }
  return out;
}

export function apply(db: Db, changes: Change[]): Db {
  const out = { ...db };
  for (const table of TABLES) {
    const mine = changes.filter(c => c.table === table);
    if (!mine.length) continue;
    const items = new Map(list(db, table).map(x => [x.id, x]));
    for (const c of mine) {
      const next = merge(items.get(c.id) ?? null, c);
      if (next) items.set(c.id, next); else items.delete(c.id);
    }
    (out as Record<Table, unknown>)[table] = [...items.values()];
  }
  return out;
}

const idOf = (x: unknown): string => {
  if (typeof x === 'string') return x;
  const o = (x ?? {}) as Record<string, unknown>, id = o.id ?? o.key ?? o.person ?? o.name;
  return typeof id === 'string' ? id : '';
};
const keyed = (list: unknown): list is unknown[] => Array.isArray(list) && list.every(idOf) && new Set(list.map(idOf)).size === list.length;
/** Như blend, cho danh sách mà mỗi mục có mã riêng: hai người sửa hai mục khác nhau thì giữ cả hai. */
export function blendList<T>(now: T[], was: T[], next: T[]): T[] {
  const at = (list: T[]) => new Map(list.map(x => [idOf(x), x])), mine = at(next), theirs = at(now), old = at(was);
  for (const [id, x] of old) if (!mine.has(id) && theirs.has(id) && !same(theirs.get(id), x)) throw new ConflictError(); // xoá mục người khác vừa sửa
  return [
    ...next.flatMap(x => {
      const id = idOf(x), a = old.get(id), b = theirs.get(id);
      if (same(a, x)) return b === undefined ? [] : [b];
      if (a === undefined ? b === undefined || same(b, x) : same(a, b) || same(b, x)) return [x];
      throw new ConflictError();
    }),
    ...now.filter(x => !old.has(idOf(x)) && !mine.has(idOf(x))),
  ];
}
/** Lưu biểu mẫu mở từ trước: chỉ đưa những gì người dùng đã sửa từ `was` thành `next` vào bản hiện tại, phần người khác vừa sửa thì giữ. Cùng sửa một chỗ thì báo. */
export function blend<T extends object>(now: T | undefined, was: T, next: T): T {
  if (!now) throw new ConflictError();
  const a = was as Record<string, unknown>, b = next as Record<string, unknown>, out = { ...now } as Record<string, unknown>;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[k], b[k]) || same(out[k], b[k])) continue;
    if (same(out[k], a[k])) { if (b[k] === undefined) delete out[k]; else out[k] = b[k]; }
    else if ([out[k], a[k], b[k]].every(keyed)) out[k] = blendList(out[k] as unknown[], a[k] as unknown[], b[k] as unknown[]);
    else throw new ConflictError();
  }
  return out as T;
}

const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** Đưa phần đang sửa dở, từ `was` thành `next`, sang bản vừa đổi ở nơi khác. Cùng sửa một chỗ thì theo bản `now`, và `clash` cho biết để báo. */
export function carry<T>(now: T, was: T, next: T): { value: T; clash: boolean } {
  let clash = false;
  const go = (n: unknown, a: unknown, b: unknown): unknown => {
    if (same(a, b) || same(n, b)) return n;
    if (same(n, a)) return b;
    if (plain(n) && plain(a) && plain(b)) return Object.fromEntries([...new Set([n, a, b].flatMap(Object.keys))].map(k => [k, go(n[k], a[k], b[k])]).filter(x => x[1] !== undefined));
    if (keyed(n) && keyed(a) && keyed(b)) {
      const [theirs, old, mine] = [n, a, b].map(list => new Map(list.map(x => [idOf(x), x])));
      const order = (list: unknown[], other: Map<string, unknown>) => list.map(idOf).filter(id => other.has(id));
      // Mình không xếp lại thì theo thứ tự của bản mới.
      const ids = [n, b].map(list => list.map(idOf)), moved = !same(order(b, old), order(a, mine));
      return [...new Set((moved ? ids.reverse() : ids).flat())].map(id => go(theirs.get(id), old.get(id), mine.get(id))).filter(x => x !== undefined);
    }
    clash = true;
    return n;
  };
  return { value: go(now, was, next) as T, clash };
}

export const invert = (changes: Change[]): Change[] =>
  changes.map(c => ({ ...c, before: c.after, after: c.before })).reverse();

export interface Received { whole: boolean; rows: Record<Table, Item[]>; touched: [Table, string][] }
/** Ghép phần vừa tải vào bản đang có. Dòng được nhắc tới mà không có trong `rows` là đã xoá, hoặc không còn được xem. */
export function received(base: Db, r: Received): Db {
  if (r.whole) return { version: 2, ...r.rows } as unknown as Db;
  const out = { ...base } as unknown as Record<Table, Item[]>;
  for (const t of TABLES) {
    const touched = new Set(r.touched.filter(x => x[0] === t).map(x => x[1]));
    if (!touched.size) continue;
    const fresh = new Map(r.rows[t].map(x => [x.id, x]));
    const kept = out[t].flatMap(x => { // giữ nguyên thứ tự đang hiện
      if (!touched.has(x.id)) return [x];
      const now = fresh.get(x.id);
      fresh.delete(x.id);
      return now ? [now] : [];
    });
    out[t] = [...kept, ...fresh.values()];
  }
  return out as unknown as Db;
}
