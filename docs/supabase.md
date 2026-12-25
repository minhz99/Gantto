# Cài Supabase cho phần mềm

Làm một lần. Không gửi mật khẩu database và khoá bí mật (`sb_secret_...`) cho ai, kể cả trong chat hay trong repo.

## 1. Tạo dự án

1. Vào <https://supabase.com/dashboard>, đăng ký bằng email công ty.
2. Bấm **New project**, đặt tên, chọn vùng **Southeast Asia (Singapore)**, tạo mật khẩu database và cất vào nơi an toàn.

## 2. Tạo bảng và phân quyền

Mở **SQL Editor**. Với từng file dưới đây, theo đúng thứ tự: dán toàn bộ nội dung rồi bấm **Run**. Mỗi file chỉ chạy một lần.

1. [`20261224160000_khoi_tao.sql`](../supabase/migrations/20261224160000_khoi_tao.sql)
2. [`20261224161000_quyen_xem.sql`](../supabase/migrations/20261224161000_quyen_xem.sql)
3. [`20261225010000_tien_do_khach_hang.sql`](../supabase/migrations/20261225010000_tien_do_khach_hang.sql)
4. [`20261225020000_san_pham_thong_bao.sql`](../supabase/migrations/20261225020000_san_pham_thong_bao.sql)
5. [`20261225030000_cho_va_so_lieu.sql`](../supabase/migrations/20261225030000_cho_va_so_lieu.sql)
6. [`20261225040000_cap_nhat_ung_dung.sql`](../supabase/migrations/20261225040000_cap_nhat_ung_dung.sql)

Đã cài từ trước thì chỉ chạy file mới, **trước khi** cài bản ứng dụng mới.

## 3. Khoá đăng ký tự do

Trong **Authentication**, phần cấu hình đăng ký, tắt **Allow new users to sign up**. Nếu quên thì người lạ đăng ký được nhưng vẫn không thấy dữ liệu, vì chưa được cấp quyền.

Trong **Realtime**, phần **Settings**, tắt **Allow public access**.

## 4. Tạo quản trị đầu tiên

1. **Authentication**, **Users**, **Add user**, **Create new user**: nhập email và mật khẩu, chọn tự xác nhận email.
2. **SQL Editor**, chạy lệnh sau với đúng email đó:

```sql
select private.make_admin('email-cua-ban');
```

## 5. Cài hàm tạo tài khoản

Trong **Edge Functions**, tạo hàm mới tên đúng là `accounts`, dán nội dung [`supabase/functions/accounts/index.ts`](../supabase/functions/accounts/index.ts) rồi deploy. Khoá bí mật do Supabase tự cấp cho hàm, không phải nhập.

## 6. Nối phần mềm

Lấy **Project URL** và **Publishable key** (bắt đầu bằng `sb_publishable_`) trong phần API Keys, điền vào `supabase/project.json`. Hai giá trị này được phép công khai, vì quyền đọc dữ liệu do Postgres quyết định.

Để biết đã cài đủ chưa, đăng nhập trong ứng dụng bằng tài khoản quản trị:

- "Supabase chưa cài đủ": còn thiếu file SQL ở bước 2.
- "Tài khoản chưa được cấp quyền": chưa chạy lệnh ở bước 4.
- Tạo tài khoản mà báo không gọi được hàm accounts: xem lại bước 5.

## 7. Dựng và phát hành

- **Ứng dụng .exe:** GitHub, **Actions**, "Dựng ứng dụng Windows", **Run workflow**, rồi tải ở mục Artifacts. Bộ cài chưa ký số nên Windows có thể cảnh báo khi mở lần đầu.
- **Trang web chung:** `npm run build:web` rồi đưa thư mục `dist-web/` lên một nơi chứa web tĩnh có HTTPS. Supabase không chứa trang web.
- **TV:** tạo một tài khoản **Nhân viên** không gắn với ai trong Nhân sự, đăng nhập trên trang web, bấm **Chiếu lên TV**. Chỉ hiện các dự án để Công khai, không có thông tin khách hàng.

## Sao lưu

Gói miễn phí không tự sao lưu và tạm dừng dự án sau một tuần không dùng. Quản trị có thể tải bản sao trong phần mềm, nút **Sao lưu**.
