// Ai được sửa gì. Supabase là nơi quyết định, trình duyệt dùng cùng quy tắc để ẩn nút không bấm được.
import { same, type Change, type Item } from './changes';
import { today } from './logic';
import { DEFAULTS, dutyOpen, staffMay } from './settings';
import type { Milestone, Product, Project, Settings } from './types';
import { canWrite, rightsOf } from './units';

export type Role = 'admin' | 'dieuphoi' | 'nhanvien';
export const ROLES: Record<Role, { name: string }> = {
  admin: { name: 'Quản trị' },
  dieuphoi: { name: 'Quản lý dự án' },
  nhanvien: { name: 'Nhân viên' },
};
export interface User { id: string; username: string; name: string; role: Role; person: string; mustChange: boolean; /** Đang chờ nhận quyền quản trị, đặt xong mật khẩu là nhận. */ heir?: boolean }

/** Database cho cả hai vai ghi dự án, vì quản trị phải khôi phục và nhập được dữ liệu. Trên giao diện, chỉ người quản lý dự án sửa dự án, xem useAccess. */
const canEdit = (u: Pick<User, 'role'>) => u.role === 'admin' || u.role === 'dieuphoi';

/** Bản Supabase kiểm tra lại đúng quy tắc này bằng RLS, xem supabase/migrations. `current` là bản đang lưu, không phải bản người gửi khai. */
export function mayChange(u: Pick<User, 'role' | 'person'>, c: Change, current: Item | null, s: Settings = DEFAULTS, now = today()): boolean {
  if (c.table === 'settings') return u.role === 'admin';
  if (canEdit(u)) return true;
  if (u.role === 'nhanvien' && c.table === 'duties') return !!u.person && staffMay(s, 'cong') && [c.before, c.after, current].every(x => !x || (x.person === u.person && String(x.date) >= dutyOpen(s, now)));
  if (u.role !== 'nhanvien' || c.table !== 'projects' || !current || !c.before || !c.after) return false;
  const { before, after } = c, can = rightsOf(s, current as unknown as Project, u.person), kept = (keys: string[]) => keys.every(k => same(before[k], after[k]));
  if (!canWrite(s, current as unknown as Project, u.person) || !canWrite(s, { ...current, ...after } as unknown as Project, u.person)) return false; // tự bỏ mình khỏi dự án thì database cũng chặn
  const rest = Object.keys({ ...before, ...after }).filter(k => ![...LOCKED, ...DATES, ...CONTACT, 'helpers'].includes(k));
  return kept(LOCKED) && (can.includes('han') || (kept(['signed']) && sameDue(before, after)))
    && (can.includes('moc') || (same(undone(before), undone(after)) && same(...(can.includes('han') ? [undated(before), undated(after)] : [before.products, after.products]) as [unknown, unknown])))
    && (can.includes('xong') || sameDone(before, after)) && (can.includes('khach') || kept(CONTACT)) && (can.includes('hotro') || kept(['helpers'])) && (can.includes('thongtin') || kept(rest));
}
/** Chỉ người quản lý dự án đổi được. */
const LOCKED = ['id', 'company', 'tech', 'sales', 'units', 'shared', 'viewers', 'rights'], DATES = ['signed', 'deadline', 'milestones', 'products'], CONTACT = ['industry', 'address', 'contact', 'phone'];
/** Các sản phẩm không kể thời hạn. */
const undated = (p: Item) => ((p.products ?? []) as Product[]).map(({ deadline: _, ...x }) => x);
/** Không mốc nào đổi ngày xong, mốc mới thì chưa xong. Phải khớp với private.same_done trong supabase/migrations. */
const sameDone = (a: Item, b: Item) => ((b.milestones ?? []) as Milestone[]).every(m => m.done === (((a.milestones ?? []) as Milestone[]).find(x => x.key === m.key)?.done ?? ''));
/** Các mốc không kể ngày xong: không được sửa mốc thì vẫn đánh dấu đã xong được. Phải khớp với private.undone trong supabase/migrations. */
const undone = (p: Item) => ((p.milestones ?? []) as Milestone[]).map(({ done: _, from, ...m }) => (from && from !== m.plan ? { ...m, from } : m));
/** Nhân viên thêm được sản phẩm và bỏ được sản phẩm chưa có hạn. Hạn đã đặt thì luôn còn nguyên. Phải khớp với private.same_due trong supabase/migrations. */
function sameDue(a: Item, b: Item): boolean {
  const x = (a.products ?? []) as Product[], y = (b.products ?? []) as Product[], dated = x.filter(p => p.deadline);
  if (!a.deadline && !dated.length) return !b.deadline && !y.some(p => p.deadline); // chưa từng có hạn nào thì không tự đặt hạn
  if (!x.length) return b.deadline === a.deadline || (!b.deadline && y.some(p => p.deadline === a.deadline)); // hạn chung chuyển vào một sản phẩm
  if (!y.length) return dated.length ? dated.every(p => p.deadline === b.deadline) : b.deadline === a.deadline;
  return b.deadline === a.deadline && x.every(p => { const q = y.find(z => z.id === p.id); return q ? q.deadline === p.deadline : !p.deadline; });
}
