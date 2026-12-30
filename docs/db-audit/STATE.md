# Theo dõi độ tin cậy database

Mỗi lần rà soát đọc file này trước, không báo lại mục đã ghi trừ khi nó xấu đi. Số đo dưới đây lấy từ Postgres 17.6, GoTrue 2.183 và PostgREST 14.1 chạy bằng Docker (`sim/stack.ts`) với dữ liệu giả, **không phải production**. Supabase thật có thể nhanh hoặc chậm hơn.

Quy mô thử: 30 người sau một năm, 240 dự án, 15.660 buổi công, 2.000 hồ sơ.

## Lần chạy gần nhất: 30/12/2026, commit `254acb6`, bản 1.8.19

| Quota | Đang dùng |
|---|---|
| Dung lượng, kết nối, egress, compute của production | Chưa đo được: mỗi công ty một Supabase riêng, phiên rà soát không có đường vào. Chạy `do-luong.sql` trong SQL Editor, egress xem ở trang Usage |
| Số ngày tới khi chạm quota | Chưa tính được, cần hai lần đo cách nhau ít nhất một tuần |

## Vấn đề đang mở

| Mã | Mức | Vấn đề | Số đo | Trạng thái |
|---|---|---|---|---|
| DB-01 | Cao | `public.files()` tính lại `private.role()` và `private.manages()` cho từng hồ sơ, mà mỗi máy tính gọi nó mỗi phút (`src/transfer.ts`, qua `fresh('files')`) | 2.000 hồ sơ: quản lý 1.449 ms, nhân viên 887 ms mỗi lượt. 5.000 hồ sơ: 3.706 và 2.165 ms. Tăng thẳng theo số hồ sơ, tới khoảng 10.000 là chạm mức dừng câu lệnh 8 giây | Máy khách đã hỏi thưa ra và gộp lượt. Sửa tận gốc chờ duyệt: `de-xuat/1-danh-sach-ho-so.sql`, còn 24 và 9 ms |
| DB-02 | Cao, cần đo production | `auth.audit_log_entries` thêm 2 dòng mỗi lần một phiên làm mới token (mỗi giờ một lần), không có hạn lưu. Trang Lưu trữ gộp nó vào "Hệ thống" nên không thấy | 833 byte mỗi lần làm mới, đo trên 600 lần. Ước tính 30 máy: 66 MB mỗi năm nếu mở 10 giờ mỗi ngày làm việc, 219 MB nếu chạy nền suốt | Chờ duyệt, xem dưới |
| DB-03 | Vừa | `public.push_work()` vẫn chọn người đã nhận đủ 3 tin trong ngày, nên mỗi 15 phút lại đọc cả database mà không gửi gì | Mô phỏng một ngày, một điện thoại, dự án đổi hạn mỗi giờ: 23 lượt đọc, 20 lượt không gửi gì, 9,5 MB. Sửa rồi: 3 lượt, 1,2 MB, vẫn đủ 3 tin | Chờ duyệt: `de-xuat/2-thong-bao-day.sql` |
| DB-04 | Thấp | `vacuum full private.log` chạy hằng tuần kể cả khi chưa bật chuyển lịch sử, tức không có gì để dọn | 31 MB WAL cho bảng 33 MB, bảng không nhỏ đi | Để theo dõi |
| DB-05 | Thấp | `duties_person_idx` trùng phần đầu của `duties_slot` | 160 kB | Cần `idx_scan` của production trước khi đề xuất bỏ |
| DB-06 | Thấp | `private.files`: file nộp dở và file của dự án đã xoá không có hạn lưu | 2.000 dòng chiếm 360 kB | Để theo dõi |

### DB-02: đề xuất

1. Chạy câu 2 trong `do-luong.sql` để biết bảng này đang lớn chừng nào ở từng công ty.
2. Trên trang Supabase: Authentication, Audit Logs, bật **Disable writing auth audit logs to project database**. Không xoá dòng nào, tắt đi là trở lại như cũ. Theo tài liệu Supabase thì nhật ký vẫn xem được trên trang của họ, chỉ không còn tra bằng SQL ([tài liệu](https://supabase.com/docs/guides/auth/audit-logs), mới đọc qua kết quả tìm kiếm, chưa mở được trang gốc).
3. Dòng đã có thì để nguyên, vì nhật ký đăng nhập có thể thuộc loại cấm xoá. Muốn dọn thì cần chốt hạn lưu trước.

### Cách đã thử hai file đề xuất

Đặt vào một bản chép của repo như một migration: 123 test sẵn có trong `supabase/` đều đạt, kể cả nâng cấp từ database cũ. Kết quả `files()` giống hệt trước và sau, ở cả vai quản lý và nhân viên. Với 200 hồ sơ, số lần gọi `private.role()` giảm từ 401 xuống 3.

## Đã biết từ trước, không báo lại

- `private.log` lớn dần tới khi bật chuyển lịch sử, xem `docs/hub.md`. Gantto Admin đã báo từ 75% và 85%.
- Mỗi lần gọi công cụ MCP tải lại toàn bộ dữ liệu, tối đa 700 kB theo `supabase/size.test.ts`.
- Hàm `accounts` nhận mã nối điện thoại khi chưa đăng nhập, không giới hạn số lần gọi. Mỗi lần chỉ tra một dòng theo chỉ mục, mã sống 3 phút.

## Đã kiểm, không thấy vấn đề

- Chính sách phân quyền đều bọc hàm trong `(select ...)` nên chỉ tính một lần. `hidden_trips()` cũng vậy.
- Gửi lại khi mất mạng có giãn dần và ngẫu nhiên, kênh Realtime được gỡ khi đăng xuất.
- `private.tidy()` có đủ quyền xoá `cron.job_run_details` trên ảnh Postgres của Supabase.
- Bản sao lưu trong database có giới hạn: 30 bản tự động, 20 bản tay.

## Nhật ký

- 30/12/2026: lần đầu, rà toàn bộ. Tìm ra DB-01 đến DB-06. Sửa phần máy khách của DB-01.
