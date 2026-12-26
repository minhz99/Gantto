import { RELEASES } from './external';

/** Tin nhắn gửi cho nhân viên kèm mật khẩu tạm. */
export const invite = (u: { name: string; username: string }, password: string, code: string) => `Chào ${u.name}, đây là tài khoản phần mềm Gantto của bạn.
1. Bấm để tải phần mềm, rồi mở file vừa tải: ${RELEASES}
2. Mở phần mềm, bấm "Vào công ty đã có", dán nguyên tin nhắn này rồi đặt mật khẩu mới.

Mã công ty: ${code}
Email ${u.username.trim().toLowerCase()}
Mật khẩu tạm ${password}
(dùng được trong 7 ngày)`;

/** Lời mời nhận quyền quản trị, dùng một lần. Phần email và mật khẩu giữ đúng dạng để inviteIn() đọc được. */
export const inviteAdmin = (u: { name: string; username: string }, password: string, code: string) => `Chào ${u.name}, bạn được mời làm quản trị của công ty trên Gantto.
1. Bấm để tải Gantto Admin, rồi mở file vừa tải: ${RELEASES}
2. Mở Gantto Admin, bấm "Vào công ty đã có", dán nguyên tin nhắn này rồi đặt mật khẩu mới.

Mã công ty: ${code}
Email ${u.username.trim().toLowerCase()}
Mật khẩu tạm ${password}
(dùng được trong 7 ngày)`;
