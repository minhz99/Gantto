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

## Sao lưu đầy đủ

- Thư mục sao lưu chứa `sao-luu-<ngày>.qlda` (dữ liệu) và `ho-so-<mã>-….qldf` (mỗi file hồ sơ một bản). Không gộp thành một file duy nhất: kho hồ sơ có thể hàng chục GB, gộp lại thì ngày nào cũng phải chép lại toàn bộ.
- Mỗi `.qldf` mã hoá từng khối 4 MB bằng AES-256-GCM, khoá riêng từng file, chỉ khoá khôi phục của công ty mở được. Thông tin của file (dự án, tên, người gửi) nằm trong chính nó, nên mất cả database vẫn khôi phục được.
- Ghi xong thì đọc lại từ đĩa và so mã kiểm tra rồi mới tính là có bản sao. File bị sửa thì chép bản mới và giữ thêm một bản trước đó.
- File bị gỡ khỏi dự án vẫn còn bản sao, và sẽ hiện lại trong danh sách khi khôi phục vào một công ty mới.

## Lưu trữ một dự án

Dự án đã xong và 90 ngày không ai sửa thì được đề nghị lưu trữ. Quản trị chọn dự án rồi bấm **Lưu trữ**:

1. `archive_start()` khoá dự án (trigger `keep_archived`, chặn ngay trong database) và trả về nội dung gói cùng mã băm SHA-256.
2. Máy lưu hồ sơ nén gói vào `Lưu trữ dự án/<tên> <mã>.json.gz`, đọc lại từ đĩa, so mã băm.
3. `archive_kept()` tự tính lại mã băm từ dữ liệu đang có rồi mới công nhận gói. Tới đây chưa xoá gì.
4. Gói được sao lưu cùng hồ sơ. Khi đã có bản sao đúng, `archive_trim()` đối chiếu lần nữa rồi xoá phần lịch sử đó khỏi `private.log` và ghi mốc đã xoá vào `private.trimmed`.

Dự án, lịch và danh sách hồ sơ không rời Supabase, chỉ chuyển sang chỉ đọc. **Mở lại** đưa lịch sử trong gói về đúng số thứ tự cũ rồi bỏ khoá. File gói vẫn được giữ trên máy.

Giới hạn đã biết:

- Dung lượng chỉ giảm sau lần `vacuum full private.log` hằng tuần. Trong vài giây dọn dẹp, việc ghi phải chờ.
- Công ty dựng lại từ bản sao lưu đánh số lịch sử từ đầu, nên khi mở lại dự án chỉ những dòng có số còn trống được đưa về. Phần còn lại vẫn nằm trong gói.
- Mất cả gói lẫn bản sao thì vẫn mở lại được dự án, chỉ mất lịch sử cũ.

Khác với bản đề xuất ban đầu: không cần cài PostgreSQL hay máy chủ riêng trên Hub. Mỗi dự án là một file độc lập, một file hỏng không ảnh hưởng dự án khác, chép sang máy mới là dùng được.

## Tự lưu trữ

Mặc định tắt, quản trị bật ở trang **Lưu trữ**. Sau mỗi lần sao lưu định kỳ, nếu database dùng từ 80% gói thì máy lưu hồ sơ lưu trữ lần lượt các dự án cũ nhất tới khi ước tính còn dưới 65%. Chỗ trống đã xoá nhưng chưa dọn được coi là đã giải phóng. Không theo dõi ai mở dự án nào: "cũ" nghĩa là đã xong và 90 ngày không có thay đổi.
