// Đổi lỗi Supabase thành thông báo dễ hiểu. Tách khỏi cloud.ts để thử được mà không phải tạo kết nối.
import { ApiError, FULL, SLOW } from './backend';

export const OFFLINE = 'Không kết nối được Supabase.';

export interface Failure { code?: string; message: string }
export function problem(e: Failure, status: number): ApiError {
  const own = /[à-ỹ]/i.test(e.message); // thông báo do hàm của mình viết thì hiện nguyên văn
  // Database đứt giữa chừng thì PostgREST trả 400 với mã và lời báo đều trống: đó là mất kết nối, không phải bị từ chối.
  if (status === 0 || (status === 400 && !e.code && !e.message)) return new ApiError(0, OFFLINE);
  if (status === 401) return new ApiError(401, 'Phiên đăng nhập đã hết hạn.');
  if (e.code === '25006') return new ApiError(status, FULL, '25006');
  if (e.code === '57014') return new ApiError(status, SLOW, '57014');
  // Hàm, bảng hoặc cột chưa có: chưa chạy đủ các file SQL.
  if (['PGRST202', 'PGRST204', 'PGRST205', '42703', '42P01'].includes(e.code ?? '')) return new ApiError(422, 'Cơ sở dữ liệu cần được nâng cấp. Hãy mở lại ứng dụng.');
  if (status === 409 && (e.code === 'PT409' || e.code === '23505')) return new ApiError(409, 'Người khác vừa sửa mục này. Đã tải bản mới nhất, hãy xem rồi sửa lại.');
  if (e.code === '42501') return new ApiError(403, own ? e.message : 'Bạn không có quyền sửa mục này.');
  if (e.code === '23503') return new ApiError(422, 'Không lưu được vì mục này đang được dùng, hoặc trỏ tới mục đã bị xoá.');
  if (/^2[23]/.test(e.code ?? '')) return new ApiError(422, own ? e.message : 'Dữ liệu không hợp lệ nên không lưu được.');
  return new ApiError(status, 'Supabase gặp lỗi.');
}
