// Ai được sửa gì. Supabase là nơi quyết định, trình duyệt dùng cùng quy tắc để ẩn nút không bấm được.
import { same, type Change, type Item } from './changes';
import type { Product } from './types';

export type Role = 'admin' | 'dieuphoi' | 'nhanvien';
export const ROLES: Record<Role, { name: string }> = {
  admin: { name: 'Quản trị' },
  dieuphoi: { name: 'Quản lý dự án' },
  nhanvien: { name: 'Nhân viên' },
};
export interface User { id: string; username: string; name: string; role: Role; person: string; mustChange: boolean; /** Đang chờ nhận quyền quản trị, đặt xong mật khẩu là nhận. */ heir?: boolean }

/** Database cho cả hai vai ghi dự án, vì quản trị phải khôi phục và nhập được dữ liệu. Trên giao diện, chỉ người quản lý dự án sửa dự án, xem useAccess. */
export const canEdit = (u: Pick<User, 'role'>) => u.role === 'admin' || u.role === 'dieuphoi';
export const leads = (u: Pick<User, 'person'>, p: { id: string; tech?: unknown; sales?: unknown }) =>
  !!u.person && (p.tech === u.person || p.sales === u.person);

/** Bản Supabase kiểm tra lại đúng quy tắc này bằng RLS, xem supabase/migrations. `current` là bản đang lưu, không phải bản người gửi khai. */
export function mayChange(u: Pick<User, 'role' | 'person'>, c: Change, current: Item | null): boolean {
  if (c.table === 'settings') return u.role === 'admin';
  if (canEdit(u)) return true;
  if (u.role === 'nhanvien' && c.table === 'duties') return !!u.person && [c.before, c.after, current].every(x => !x || x.person === u.person);
  if (u.role !== 'nhanvien' || c.table !== 'projects' || !current || !c.before || !c.after || !leads(u, current)) return false;
  const { before, after } = c;
  return ['id', 'company', 'tech', 'sales', 'shared', 'viewers', 'signed'].every(k => same(before[k], after[k])) && sameDue(before, after);
}
/** Nhân viên thêm được sản phẩm và bỏ được sản phẩm chưa có hạn. Hạn đã đặt thì luôn còn nguyên. Phải khớp với private.same_due trong supabase/migrations. */
function sameDue(a: Item, b: Item): boolean {
  const x = (a.products ?? []) as Product[], y = (b.products ?? []) as Product[], dated = x.filter(p => p.deadline);
  if (!a.deadline && !dated.length) return !b.deadline && !y.some(p => p.deadline); // chưa từng có hạn nào thì không tự đặt hạn
  if (!x.length) return b.deadline === a.deadline || (!b.deadline && y.some(p => p.deadline === a.deadline)); // hạn chung chuyển vào một sản phẩm
  if (!y.length) return dated.length ? dated.every(p => p.deadline === b.deadline) : b.deadline === a.deadline;
  return b.deadline === a.deadline && x.every(p => { const q = y.find(z => z.id === p.id); return q ? q.deadline === p.deadline : !p.deadline; });
}
