import { DOWNLOAD, RELEASES } from './external';

/** Tin nhắn gửi cho nhân viên kèm mật khẩu tạm. */
export const invite = (u: { name: string; username: string }, password: string, code: string) => `Chào ${u.name}, đây là tài khoản phần mềm Quản lý dự án của bạn.
1. Bấm để tải phần mềm, rồi mở file vừa tải: ${DOWNLOAD}
(không tải được thì vào ${RELEASES})
2. Mở phần mềm, bấm "Vào công ty đã có", dán nguyên tin nhắn này rồi đặt mật khẩu mới.

Mã công ty: ${code}
Email ${u.username.trim().toLowerCase()}
Mật khẩu tạm ${password}
(dùng được trong 7 ngày)`;
