// Đọc tham số mà ứng dụng AI gửi cho công cụ.
import { addDays } from '../logic';
import { nameKey } from '../settings';

/** Lỗi nói thẳng cho người dùng. */
export class ToolError extends Error {}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const str = (a: Record<string, unknown>, k: string) => (typeof a[k] === 'string' ? (a[k] as string).trim() : undefined);
export const day = (a: Record<string, unknown>, k: string) => {
  if (a[k] !== undefined && typeof a[k] !== 'string') throw new ToolError(`"${k}" phải là ngày dạng YYYY-MM-DD.`);
  const v = str(a, k);
  if (v === undefined || v === '') return v;
  if (!DAY.test(v) || Number.isNaN(Date.parse(v)) || addDays(v, 0) !== v) throw new ToolError(`"${k}" phải là ngày dạng YYYY-MM-DD.`);
  return v;
};
export const list = (a: Record<string, unknown>, k: string): string[] | undefined => {
  const v = a[k];
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.some(x => typeof x !== 'string')) throw new ToolError(`"${k}" phải là danh sách chữ.`);
  return v.map(x => (x as string).trim()).filter(Boolean);
};
/** Tên của một mục trong danh sách, theo key hoặc tên. */
export function pickKey<T extends { key: string; name: string }>(items: T[], q: string, what: string): T {
  const hit = items.find(x => x.key === q) ?? items.find(x => nameKey(x.name) === nameKey(q));
  if (!hit) throw new ToolError(`Không có ${what} "${q}". Có: ${items.map(x => `${x.name} (${x.key})`).join(', ') || 'chưa đặt'}.`);
  return hit;
}
