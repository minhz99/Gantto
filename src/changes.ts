// Thay đổi theo từng bản ghi. Trình duyệt và máy chủ dùng chung, để nhiều người sửa cùng lúc không đè nhau.
import type { Db } from './types';

export const TABLES = ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings'] as const;
export type Table = (typeof TABLES)[number];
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

export const invert = (changes: Change[]): Change[] =>
  changes.map(c => ({ ...c, before: c.after, after: c.before })).reverse();
