# Theo dõi độ tin cậy database

Mỗi lần rà soát đọc file này trước, không báo lại mục đã ghi trừ khi nó xấu đi. Số đo dưới đây lấy từ Postgres 17.6, GoTrue 2.183 và PostgREST 14.1 chạy bằng Docker (`sim/stack.ts`) với dữ liệu giả, **không phải production**. Supabase thật có thể nhanh hoặc chậm hơn.

Quy mô thử: 30 người sau một năm, 240 dự án, 15.660 buổi công, 2.000 hồ sơ.

## Lần chạy gần nhất: 31/12/2026, commit `1800b13`, bản 1.8.30

Máy chạy lần này không có Docker, nên số đo mới lấy từ PGlite 0.6.4 (nhân Postgres 19) với dữ liệu giả cùng quy mô, thêm một bộ 5 năm (78.300 buổi công, 10.000 hồ sơ). Chỉ so với nhau, không so thẳng với số của lần đầu.

| Quota | Đang dùng |
|---|---|
| Dung lượng, kết nối, egress, compute của production | Chưa đo được: mỗi công ty một Supabase riêng, phiên rà soát không có đường vào. Chạy `do-luong.sql` trong SQL Editor, egress xem ở trang Usage |
| Số ngày tới khi chạm quota | Chưa tính được, cần hai lần đo cách nhau ít nhất một tuần |

Dự báo từ dữ liệu giả, gói 500 MB, chưa bật chuyển lịch sử, nền 9 MB của PGlite (Supabase thật có nền lớn hơn nên sẽ sớm hơn):

| Khoản | Mỗi năm |
|---|---|
| `private.log` | 35,9 MB, trong đó dự án 26,8 MB, chấm công 3,6 MB |
| `private.snapshots`, 50 bản | khoảng 22 MB |
| Dữ liệu công việc | khoảng 4 MB, chủ yếu là `duties` |
| Cộng phần Gantto | khoảng 62 MB: chạm 70% sau khoảng 5,5 năm, đầy sau khoảng 8 năm |
| Thêm DB-02, 66 đến 219 MB | chạm 70% sau 1,2 đến 2,7 năm, đầy sau 1,8 đến 3,8 năm |

Mốc để so các lần sau (PGlite, trung vị, 1 năm rồi 5 năm):

| Hàm | Quản lý | Nhân viên |
|---|---|---|
| `pull()` toàn bộ | 126 ms, 2.356 KB rồi 1.404 ms, 11.762 KB | 28 ms, 230 KB rồi 328 ms, 1.136 KB |
| `pull()` 10 thay đổi | 2 ms rồi 3,4 ms | 4,5 ms rồi 14,4 ms |
| `claude_pull()` | 30 ms, 596 KB rồi 348 ms, 2.961 KB | 21 ms, 172 KB rồi 184 ms, 842 KB |
| `save()` một dự án | 4,7 ms rồi 7,2 ms | 7,4 ms rồi 17 ms |
| `health()` | 68 ms rồi 668 ms, 6 giờ một lần | |

## Vấn đề đang mở

| Mã | Mức | Vấn đề | Số đo | Trạng thái |
|---|---|---|---|---|
| DB-02 | Cao, cần đo production | `auth.audit_log_entries` thêm 2 dòng mỗi lần một phiên làm mới token (mỗi giờ một lần), không có hạn lưu. Trang Lưu trữ gộp nó vào "Hệ thống" nên không thấy | 833 byte mỗi lần làm mới, đo trên 600 lần. Ước tính 30 máy: 66 MB mỗi năm nếu mở 10 giờ mỗi ngày làm việc, 219 MB nếu chạy nền suốt | Chờ duyệt, xem dưới |
| DB-04 | Thấp | `vacuum full private.log` chạy hằng tuần kể cả khi chưa bật chuyển lịch sử, tức không có gì để dọn | 31 MB WAL cho bảng 33 MB, bảng không nhỏ đi | Để theo dõi |
| DB-05 | Thấp | `duties_person_idx` trùng phần đầu của `duties_slot` | 160 kB | Cần `idx_scan` của production trước khi đề xuất bỏ |
| DB-06 | Thấp | `private.files`: file nộp dở và file của dự án đã xoá không có hạn lưu | 2.000 dòng chiếm 360 kB | Để theo dõi |
| DB-07 | Vừa | Nhân viên được đổi thành quản lý lúc đang mở phần mềm thì chỉ thấy phần dữ liệu cũ của nhân viên, không báo gì, tới khi mở lại. `connect()` trong `src/store.ts` không so quyền nên `pull()` vẫn xin từ số thứ tự cũ | Còn 32 trên 240 dự án, 522 trên 15.660 buổi công | Đã sửa và gộp, PR [#219](https://github.com/minhz99/Gantto/pull/219), chưa phát hành. Còn sót: đổi quyền ba lần trong khoảng một giây thì có vài khoảng rất hẹp vẫn thiếu dữ liệu |
| DB-08 | Vừa | Mỗi file nộp phát hai tin `ho-so`, máy nào nghe cũng tải lại nguyên danh sách hồ sơ dù không trang nào hiện hồ sơ. `fresh('files')` chỉ tiết kiệm khi danh sách không đổi | 30 máy, một file: 1,9 MB khi có 2.000 hồ sơ, 9,7 MB khi có 10.000, chưa nén. Khoảng 97% là của máy quản trị và quản lý | Đã sửa và gộp phần ứng dụng, PR [#220](https://github.com/minhz99/Gantto/pull/220), chưa phát hành. Muốn `fresh()` chỉ trả dòng đổi thì cần migration, chưa đề xuất |
| DB-09 | Vừa | Bản web giữ sẵn dữ liệu trên điện thoại nhưng chỉ dùng khi mất mạng. Mở lúc có mạng thì tải lại từ đầu | Mỗi lần mở: quản lý 2.150 KB, nhân viên 238 KB, trong khi phần đổi là 2,7 và 1,0 KB | Mở. Sửa ở `connect()`, `src/store.ts`: lấy bản đã giữ khi đúng người và đúng quyền rồi mới `pull()`, khác phiên bản hoặc quá một ngày thì tải lại hết. Làm sau DB-07 |
| DB-10 | Thấp | Sau mỗi lần lưu, 30 máy cùng hỏi một lúc | 73 lời gọi, khoảng 440 KB cho một thay đổi dự án | Để theo dõi |
| DB-11 | Thấp | Nộp hồ sơ mà mất câu trả lời của `offer_file` rồi bấm Thử lại thì có hai dòng, một dòng mãi chưa xong | 1 dòng mỗi lần, cộng vào DB-06 | Mở. `src/transfer.ts`: giữ mã đã sinh cho lần thử lại |
| DB-12 | Thấp | Phục hồi database từ bản sao lưu của Supabase thì số thứ tự lùi lại, máy đang mở bỏ qua bản mới và giữ dữ liệu cũ tới khi mở lại | PGlite, 2 trên 2 lần: máy chủ còn 5 dự án, máy vẫn hiện 29, sửa gì cũng báo chưa lưu dù máy chủ đã ghi | Mở, ít gặp. `src/store.ts`: bản tải về có `whole` và số nhỏ hơn thì nhận, đừng bỏ |
| DB-13 | Thấp | Đổi một chuyến thì `pull(since)` của từng nhân viên dựng lại mọi chuyến bị ẩn của mọi năm để lấy một dòng | 5 năm: 73 đến 86 ms mỗi lượt, bỏ được khoảng hai phần ba | Chờ duyệt, xem dưới |
| DB-14 | Thấp | `public.board()` không còn nơi nào gọi nhưng tài khoản nào cũng gọi được, và hỏi lại quyền cho từng dòng phân công | 5 năm: 414 đến 475 ms một lượt của nhân viên | Chờ duyệt, xem dưới |
| DB-15 | Thấp | `private.tidy()`: một bước dọn hỏng thì cả ba bước bị huỷ, và trang Lưu trữ vẫn báo bình thường | Ép hỏng trên PGlite: 0 dòng được dọn, `health()` không báo. Chưa thấy hỏng thật | Chờ duyệt, xem dưới |

### DB-02: đề xuất

1. Chạy câu 2 trong `do-luong.sql` để biết bảng này đang lớn chừng nào ở từng công ty.
2. Trên trang Supabase: Authentication, Audit Logs, bật **Disable writing auth audit logs to project database**. Không xoá dòng nào, tắt đi là trở lại như cũ. Theo tài liệu Supabase thì nhật ký vẫn xem được trên trang của họ, chỉ không còn tra bằng SQL ([tài liệu](https://supabase.com/docs/guides/auth/audit-logs), mới đọc qua kết quả tìm kiếm, chưa mở được trang gốc).
3. Dòng đã có thì để nguyên, vì nhật ký đăng nhập có thể thuộc loại cấm xoá. Muốn dọn thì cần chốt hạn lưu trước.

Đo thêm ngày 31/12/2026 bằng thư viện Supabase thật và đồng hồ giả: một máy để mở làm mới token 24 lần mỗi ngày, đúng mức thấp nhất, không có lời gọi thừa. Cửa sổ ẩn vẫn 24 lần, vì lượt hỏi mỗi phút kéo theo làm mới. Cách giảm không đụng cấu hình Supabase: máy nằm ở khay, không lưu hồ sơ và không có việc đang gửi thì thôi hỏi, hiện lại thì nối ngay. Đổi lại máy đó báo việc mới chậm hơn, nên cần chủ dự án chọn.

### DB-13, DB-14, DB-15: đề xuất

Cả ba chỉ thay thân hàm: không đụng dòng dữ liệu nào, không khoá bảng, quay lại bằng cách chạy lại định nghĩa cũ trong `supabase/schema.sql`. Lợi ích nhỏ nên chỉ đáng làm kèm lần đổi database kế tiếp, không cần ra bản riêng.

- **DB-13**: thêm `private.hidden_trips(ids text[])` với điều kiện `t.id = any (ids)`, dùng ở nhánh tải phần đổi của `pull()`. Đã thử trên PGlite: 48 còn 16,8 ms, câu trả lời giống hệt.
- **DB-14**: bỏ hẳn `board()`. Trước khi bỏ cần chắc không còn máy nào chạy bản dưới 1.0.0. Muốn giữ thì đổi thành `a.person = (select private.person())`: 257 còn 65 ms.
- **DB-15**: mỗi lệnh xoá một khối `exception` riêng, bước nào hỏng thì ghi vào `private.beats` để `health()` báo. Chưa viết thử.

## Đã xong

- **DB-01**, PR #115 và #116, ra từ bản 1.8.20: 2.000 hồ sơ, `files()` của quản lý từ 478 còn 27 đến 47 ms, nhân viên từ 146 còn 4 đến 6 ms (cùng PGlite, bản cũ và bản mới).
- **DB-03**, PR #117, ra từ bản 1.8.20: điện thoại đã đủ 3 tin thì mỗi lượt từ 464 KB còn 0,3 KB.

## Đã biết từ trước, không báo lại

- `private.log` lớn dần tới khi bật chuyển lịch sử, xem `docs/hub.md`. Gantto Admin đã báo từ 75% và 85%.
- Mỗi lần gọi công cụ MCP tải lại toàn bộ dữ liệu, tối đa 700 kB theo `supabase/size.test.ts`.
- Hàm `accounts` nhận mã nối điện thoại khi chưa đăng nhập, không giới hạn số lần gọi. Mỗi lần chỉ tra một dòng theo chỉ mục, mã sống 3 phút.

## Đã kiểm, không thấy vấn đề

- Chính sách phân quyền đều bọc hàm trong `(select ...)` nên chỉ tính một lần. `hidden_trips()` cũng vậy.
- Gửi lại khi mất mạng có giãn dần và ngẫu nhiên, kênh Realtime được gỡ khi đăng xuất.
- `private.tidy()` có đủ quyền xoá `cron.job_run_details` trên ảnh Postgres của Supabase.
- Bản sao lưu trong database có giới hạn: 30 bản tự động, 20 bản tay.
- Quyền: 63 hàm `public`, `anon` không gọi được hàm nào. 31 bảng đều bật RLS. Phiên đã đóng mà token còn hạn thì mọi hàm đọc ghi đều chặn. Thử trên PGlite.
- Nghe lại kênh Realtime 5 lần vẫn còn đúng một kênh, gỡ rồi thì không còn lượt hỏi nào.
- Chuyển lịch sử công ty 1 năm: 31.626 dòng thành 15 gói, mỗi gói dưới 0,4 giây. Bảng còn 3,5 MB sau khi dọn.
- `health()`, `history_cut()`, `snapshots()`, `upgrade()` ở quy mô 5 năm đều dưới giới hạn 8 giây (`upgrade()` có giới hạn riêng 120 giây).

## Chưa kiểm được

- Postgres 17 có chọn quét cả bảng `duties` trong `push_work()` không. PGlite có skip scan nên nhanh. Đo bằng `explain` trên `sim/stack.ts` khi có Docker.
- `auth.refresh_tokens`, `cron.job_run_details`, `net._http_response`, `realtime.messages`: có tự dọn không. Câu 2 trong `do-luong.sql` cho biết bảng nào lớn.
- Bốn chỉ mục có thể thừa ngoài DB-05: `projects_tech_idx`, `projects_sales_idx`, `trips_project`, `files_project`, tổng 288 KB ở 5 năm. Cần `idx_scan` của production.
- Egress thật mỗi tháng. Ước tính ở 5 năm: tải lại lúc mở phần mềm khoảng 2,2 GB, bật Xem chấm công của nhau thì khoảng 9,8 GB, đều chưa nén. Chưa biết Supabase tính trước hay sau khi nén.
- Nhiều máy cùng lưu một lúc, tranh khoá với lượt sao lưu đêm.

## Nhật ký

- 30/12/2026: lần đầu, rà toàn bộ. Tìm ra DB-01 đến DB-06. Chủ dự án duyệt sửa DB-01 và DB-03, mở PR #115, #116, #117. DB-02 còn chờ duyệt.
- 31/12/2026, lần 2: đo lại trên PGlite vì không có Docker. DB-01, DB-03 xong. Tìm ra DB-07 đến DB-15, sửa DB-07 ở PR #219, DB-08 ở PR #220. O-05 trong `docs/audit/STATE.md` đo được: máy chủ thông báo trả 403 thì một ngày đọc cả dữ liệu 58 lượt, 23,2 MB, bình thường 3 lượt.
