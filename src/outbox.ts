// Thay đổi chưa gửi được giữ trên máy để đóng phần mềm lúc mất mạng không bị mất. Gửi xong là xoá.
// Mỗi tài khoản một ngăn, không bao giờ gửi dưới tên người khác.
import { TABLES, type Change } from './changes';

const key = (user: string) => `quan-ly-du-an/cho-gui/${user}`;
const row = (x: unknown, id: string) => x === null || (typeof x === 'object' && (x as { id?: unknown }).id === id);
const good = (c: Partial<Change> | null) => !!c && TABLES.includes(c.table as Change['table']) && typeof c.id === 'string' && row(c.before ?? null, c.id) && row(c.after ?? null, c.id);

/** Trả về có giữ được trên máy không. */
export function keep(user: string, queue: Change[][]): boolean {
  if (!user) return false;
  try {
    if (queue.length) localStorage.setItem(key(user), JSON.stringify(queue)); else localStorage.removeItem(key(user));
    return true;
  } catch { return false; }
}
export function kept(user: string): Change[][] {
  try {
    const v = JSON.parse(localStorage.getItem(key(user)) ?? '[]') as Change[][];
    return Array.isArray(v) && v.every(b => Array.isArray(b) && b.length > 0 && b.every(good)) ? v : [];
  } catch { return []; }
}
