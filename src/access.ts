// Ai được sửa gì. Máy chủ là nơi quyết định, trình duyệt dùng cùng quy tắc để ẩn nút không bấm được.
import { same, type Change, type Item } from './changes';

export type Role = 'admin' | 'dieuphoi' | 'nhanvien';
export const ROLES: Record<Role, { name: string; hint: string }> = {
  admin: { name: 'Quản trị', hint: 'Sửa mọi thứ, tạo tài khoản, khôi phục dữ liệu.' },
  dieuphoi: { name: 'Điều phối', hint: 'Sửa dự án, lịch, trực thứ 7 và nhân sự.' },
  nhanvien: { name: 'Nhân viên', hint: 'Xem mọi thứ. Chỉ ghi ngày các mốc ở dự án mình phụ trách.' },
};
export interface User { id: string; username: string; name: string; role: Role; person: string; mustChange: boolean }

export const canEdit = (u: Pick<User, 'role'>) => u.role === 'admin' || u.role === 'dieuphoi';
export const leads = (u: Pick<User, 'person'>, p: { id: string; tech?: unknown; sales?: unknown }) =>
  !!u.person && (p.tech === u.person || p.sales === u.person);

const names = (x: Item) => (Array.isArray(x.milestones) ? x.milestones.map((m: { key?: unknown; name?: unknown }) => [m?.key, m?.name]) : null);

/** `current` là bản đang lưu, không phải bản người gửi khai. */
export function mayChange(u: Pick<User, 'role' | 'person'>, c: Change, current: Item | null): boolean {
  if (canEdit(u)) return true;
  if (u.role !== 'nhanvien' || c.table !== 'projects' || !current || !c.before || !c.after || !leads(u, current)) return false;
  const { before, after } = c;
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => !same(before[k], after[k]));
  return changed.every(k => k === 'milestones') && same(names(current), names(after));
}
