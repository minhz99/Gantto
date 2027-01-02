# Gantto

Phần mềm quản lý dự án, lịch làm việc và chấm công cho doanh nghiệp. Chạy trên Windows 10 và 11 (64-bit).

## Tải về

| Dành cho | Tải bản 1.9.6 | Link kia lỗi |
|---|---|---|
| Nhân viên, quản lý dự án | **[Gantto](https://github.com/minhz99/Gantto/releases/download/v1.9.6/gantto_1.9.6_x64-setup.exe)** | [Nơi dự phòng](https://raw.githubusercontent.com/minhz99/Gantto/phat-hanh/gantto_1.9.6_x64-setup.exe) |
| Quản trị, và người cài cho công ty mới | **[Gantto Admin](https://github.com/minhz99/Gantto/releases/download/v1.9.6/gantto-admin_1.9.6_x64-setup.exe)** | [Nơi dự phòng](https://raw.githubusercontent.com/minhz99/Gantto/phat-hanh/gantto-admin_1.9.6_x64-setup.exe) |

Mã kiểm tra SHA-256: Gantto `6d73039ec52fd39b7ecf8738f4fcc9c394c0b790daaac740756d1acc1f09bfdf`, Gantto Admin `1500b57b1739e1b557bc91470b57c128a66e46787fea5c453c2c32025da55b67`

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
