// Ai được sửa gì. Máy chủ hoặc Supabase là nơi quyết định, trình duyệt dùng cùng quy tắc để ẩn nút không bấm được.
import { same, type Change, type Item } from './changes';

export type Role = 'admin' | 'dieuphoi' | 'nhanvien' | 'xem';
export const ROLES: Record<Role, { name: string; hint: string }> = {
  admin: { name: 'Quản trị', hint: 'Sửa mọi thứ, tạo tài khoản, khôi phục dữ liệu.' },
  dieuphoi: { name: 'Điều phối', hint: 'Sửa dự án, lịch, chấm công và nhân sự.' },
  nhanvien: { name: 'Nhân viên', hint: 'Sửa dự án mình phụ trách, trừ người phụ trách và quyền xem.' },
  xem: { name: 'Chỉ xem', hint: 'Chỉ xem Gantt và lịch, dùng cho TV.' },
};
export interface User { id: string; username: string; name: string; role: Role; person: string; mustChange: boolean }

export const canEdit = (u: Pick<User, 'role'>) => u.role === 'admin' || u.role === 'dieuphoi';
export const leads = (u: Pick<User, 'person'>, p: { id: string; tech?: unknown; sales?: unknown }) =>
  !!u.person && (p.tech === u.person || p.sales === u.person);

/** Bản Supabase kiểm tra lại đúng quy tắc này bằng RLS, xem supabase/migrations. `current` là bản đang lưu, không phải bản người gửi khai. */
export function mayChange(u: Pick<User, 'role' | 'person'>, c: Change, current: Item | null): boolean {
  if (canEdit(u)) return true;
  if (u.role !== 'nhanvien' || c.table !== 'projects' || !current || !c.before || !c.after || !leads(u, current)) return false;
  const { before, after } = c;
  return ['id', 'tech', 'sales', 'shared', 'viewers'].every(k => same(before[k], after[k]));
}
