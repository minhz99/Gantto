# Gantto

Phần mềm quản lý dự án, lịch làm việc và chấm công cho doanh nghiệp. Chạy trên Windows 10 và 11 (64-bit).

## Tải về

| Dành cho | Tải bản {version} | Link kia lỗi |
|---|---|---|
| Nhân viên, quản lý dự án | **[Gantto]({url})** | [Nơi dự phòng]({spare}) |
| Quản trị, và người cài cho công ty mới | **[Gantto Admin]({adminUrl})** | [Nơi dự phòng]({adminSpare}) |

Mã kiểm tra SHA-256: Gantto `{sha256}`, Gantto Admin `{adminSha256}`

## Cài đặt

1. Chạy file vừa tải. Nếu Windows hiện bảng xanh "Windows protected your PC", bấm **More info** rồi **Run anyway**. Bảng này hiện vì bộ cài chưa mua chứng chỉ của Microsoft.
2. Nhân viên mở **Gantto**, dán nguyên lời mời quản trị gửi, rồi đặt mật khẩu mới.
3. Công ty mới thì mở **Gantto Admin**, chọn **Cài đặt cho công ty mới** và làm theo hướng dẫn từng bước trên màn hình.

## Cập nhật

Phần mềm hỏi bản mới khi mở và mỗi giờ một lần, có thì tự cài. Đang dùng thì chờ tới lúc không ai chạm vào phần mềm 5 phút, không có biểu mẫu đang mở và không có file đang gửi. Muốn cài ngay thì bấm **Cập nhật** ở góc trên, rồi **Cập nhật ngay**. Dữ liệu giữ nguyên.

Máy đang đăng nhập tài khoản quản trị trong Gantto thì tự cài thêm Gantto Admin và chuyển sang đó, không phải đăng nhập lại.

Không cập nhật được thì tải bản mới ở trên và cài đè lên bản cũ, không cần gỡ.

Có bản mới cần nâng cấp cơ sở dữ liệu. Khi đó quản trị bấm **Cập nhật** trong Gantto Admin trước và làm theo màn hình **Nâng cấp cơ sở dữ liệu**, sau đó các máy khác mới thấy bản mới.

## Dữ liệu

Mỗi công ty lưu dữ liệu trong tài khoản Supabase của chính mình.
