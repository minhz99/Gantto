# Cài đặt cho một công ty

Mỗi công ty dùng một dự án Supabase riêng. Mọi bước làm trong ứng dụng .exe, không phải chạy SQL.

## Công ty mới

1. Mở ứng dụng, chọn **Cài đặt cho công ty mới**.
2. Bấm **Tạo tài khoản Supabase** nếu chưa có, rồi **Lấy mã truy cập** và dán mã `sbp_...` vào ô.
3. Chọn **Tạo dự án mới** hoặc một dự án có sẵn, điền tài khoản quản trị, bấm **Cài đặt**.
4. Xong thì bấm **Xoá mã truy cập trên Supabase** để thu hồi mã.

Ứng dụng tự tạo bảng và phân quyền, hàm `accounts`, tài khoản quản trị, tắt đăng ký tự do và kênh Realtime công khai. Mã truy cập chỉ nằm trong bộ nhớ lúc cài, không lưu lại. Ứng dụng không đọc và không dùng khoá bí mật `sb_secret_`.

## Máy của nhân viên

Quản trị vào **Tài khoản**, thêm tài khoản rồi gửi **Mã công ty**, email và mật khẩu tạm. Nhân viên mở ứng dụng, chọn **Vào công ty đã có**, dán mã rồi đăng nhập. Mã chỉ chứa địa chỉ và khoá công khai.

## Nâng cấp

Ứng dụng mới cần thêm bảng thì quản trị thấy màn hình **Nâng cấp cơ sở dữ liệu** khi mở: dán mã truy cập rồi bấm **Nâng cấp**. Dữ liệu giữ nguyên. Nơi trước đây chạy SQL bằng tay cũng nâng cấp được theo cách này.

## Sao lưu

- Database tự chụp một bản lúc 1 giờ sáng giờ Việt Nam nếu có thay đổi, giữ 30 bản gần nhất. Trước mỗi lần khôi phục cũng chụp một bản.
- **Lưu ra file** tạo file `.qlda` khoá bằng mật khẩu. Quên mật khẩu thì không mở được.
- Bản sao không gồm tài khoản đăng nhập. Bản trên Supabase nằm cùng dự án, nên hãy lưu thêm ra file để phòng khi mất cả dự án.
- Gói miễn phí của Supabase tạm dừng dự án sau một thời gian không dùng, phải bật lại trên trang Supabase.

## Dựng và phát hành

- **Ứng dụng .exe:** GitHub, **Actions**, "Dựng ứng dụng Windows", **Run workflow**, rồi tải ở mục Artifacts. Một bộ cài dùng cho mọi công ty.
- **Trang web chung:** điền `supabase/project.json`, `npm run build:web` rồi đưa `dist-web/` lên một nơi chứa web tĩnh có HTTPS.
- **TV:** tạo một tài khoản **Nhân viên** không gắn với ai trong Nhân sự, đăng nhập trên trang web, bấm **Chiếu lên TV**.
