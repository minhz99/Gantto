# Hub: lưu trữ dự án cũ và sao lưu đầy đủ

Hub là phần tuỳ chọn của máy lưu hồ sơ. Không có Hub thì Gantto vẫn chạy đủ, chỉ cảnh báo khi database gần đầy.

## Cái gì làm database lớn lên

Đo bằng Postgres nhúng (PGlite) với dữ liệu giả của công ty 20 người trong 5 năm: 300 dự án, mỗi dự án sửa 60 lần, 50.000 buổi chấm công, 15.000 lượt phân công, 50 bản sao lưu.

| Phần | Dung lượng |
|---|---|
| Lịch sử thay đổi (`private.log`) | 48 MB, trong đó dự án chiếm 34 MB |
| 50 bản sao lưu (`private.snapshots`) | 43 MB |
| `projects` | 13 MB trên đĩa (Postgres nhúng không tự dọn), nội dung thật 0,24 MB |
| `duties` | 5 MB |
| `assignments` | 2 MB |

Số thật phụ thuộc cách từng công ty làm việc, xem ở trang **Lưu trữ**. Kết luận dùng cho thiết kế: chuyển bản thân dự án đi gần như không giải phóng được gì, phần đáng chuyển là lịch sử thay đổi của dự án đã xong.

## Bản đồ quan hệ theo dự án

| Dữ liệu | Gắn với dự án qua | Khi lưu trữ dự án |
|---|---|---|
| `projects` | `id` | Ở lại Supabase, là danh bạ dự án. Danh sách, tìm kiếm, báo cáo không cần Hub |
| `assignments` | `project` | Ở lại, vì chấm công, mức bận và báo cáo theo người còn đọc |
| `trips` | `project`, rỗng là sự kiện | Ở lại, cùng lý do |
| `duties` | không gắn với dự án | Không đụng tới |
| `private.log` | `tbl = 'projects'` và `id`; hoặc `before`/`after` có `project` | Chuyển sang Hub |
| `private.files` | `project` | Danh sách ở lại, file vốn đã nằm trên Hub |
| `people`, `groups`, `settings`, `accounts` | dùng chung | Không đụng tới |
| `private.snapshots`, `private.calls`, `private.seen`, `private.quota` | toàn công ty | Không thuộc dự án nào |

`private.log` đồng thời là sổ đồng bộ: `pull(since)` tìm dòng đổi theo `seq`, `notices()` đọc 30 ngày gần nhất. Vì vậy không được xoá dòng nào trong đó khi chưa ghi lại mốc đã xoá để máy lâu không mở tự tải lại toàn bộ.

## Giới hạn của Supabase

Gói miễn phí tính 500 MB cho database, gói Pro có sẵn đĩa 8 GB và tự nở thêm. Database chuyển sang chỉ đọc khi đĩa đầy 95%. Xoá dòng thì chỗ trống được dùng lại cho dòng mới, nhưng con số dung lượng không giảm ngay. Nguồn: https://supabase.com/docs/guides/platform/database-size
