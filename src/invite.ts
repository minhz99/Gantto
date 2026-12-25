import { DOWNLOAD } from './external';

/** Tin nhắn gửi cho nhân viên kèm mật khẩu tạm. */
export const invite = (u: { name: string; username: string }, password: string, code: string) => `Chào ${u.name}, đây là tài khoản phần mềm Quản lý dự án của bạn.
1. Tải và cài phần mềm: ${DOWNLOAD}
2. Mở phần mềm, bấm "Vào công ty đã có", dán mã công ty: ${code}
3. Đăng nhập bằng email ${u.username.trim().toLowerCase()}, mật khẩu tạm ${password}
4. Đặt mật khẩu mới khi được hỏi. Mật khẩu tạm chỉ dùng được trong 7 ngày.`;
