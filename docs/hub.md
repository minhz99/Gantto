# Hub: chuyển lịch sử thay đổi về máy lưu hồ sơ

Hub là phần tuỳ chọn của máy lưu hồ sơ, chỉ có trong Gantto Admin. Không có Hub thì Gantto vẫn chạy đủ, chỉ cảnh báo khi database gần đầy.

## Cái gì làm database lớn lên

Đo bằng Postgres nhúng (PGlite) với dữ liệu giả của công ty 20 người trong 5 năm: 300 dự án, mỗi dự án sửa 60 lần, 50.000 buổi chấm công, 15.000 lượt phân công, 50 bản sao lưu.

| Phần | Dung lượng |
|---|---|
| Lịch sử thay đổi (`private.log`) | 48 MB, trong đó dự án chiếm 34 MB |
| 50 bản sao lưu (`private.snapshots`) | 43 MB |
| `projects` | 13 MB trên đĩa (Postgres nhúng không tự dọn), nội dung thật 0,24 MB |
| `duties` | 5 MB |
| `assignments` | 2 MB |

Số thật phụ thuộc cách từng công ty làm việc, xem ở trang **Lưu trữ**. Kết luận dùng cho thiết kế: chuyển bản thân dự án đi gần như không giải phóng được gì, phần đáng chuyển là lịch sử thay đổi.

`private.log` đồng thời là sổ đồng bộ: `pull(since)` tìm dòng đổi theo `seq`, `notices()` đọc 30 ngày gần nhất. Vì vậy giữ lại 35 ngày gần nhất và luôn giữ dòng mới nhất. Mốc đã xoá nằm trong `private.trimmed`, máy nào còn dữ liệu cũ hơn mốc đó thì tự tải lại toàn bộ.

## Giới hạn của Supabase

Gói miễn phí tính 500 MB cho database, gói Pro có sẵn đĩa 8 GB và tự nở thêm. Database chuyển sang chỉ đọc khi đĩa đầy 95%. Xoá dòng thì chỗ trống được dùng lại cho dòng mới, nhưng con số dung lượng không giảm ngay. Nguồn: https://supabase.com/docs/guides/platform/database-size

## Chuyển lịch sử

Mặc định tắt. Quản trị bật một lần ở trang **Lưu trữ** trên máy lưu hồ sơ, từ đó 30 phút chạy một lần. Lịch sử cũ hơn 35 ngày đi theo từng đoạn khoảng 2 MB:

1. `history_next()` trả về đoạn cũ nhất chưa chuyển cùng mã băm SHA-256.
2. Máy lưu hồ sơ nén vào `Lịch sử thay đổi/<từ ngày> den <đến ngày>, <số>.json.gz`, đọc lại từ đĩa, so mã băm.
3. Chép thêm một bản mã hoá `lich-su-<số>.qlda` vào thư mục sao lưu, đọc lại từng byte.
4. `history_trim()` tự tính lại mã băm từ dữ liệu đang có, khớp mới xoá đoạn đó và ghi vào sổ `private.packs`.

Hỏng hay mất mạng ở bước nào thì lần sau làm lại đoạn đó, không mất dòng nào. Dung lượng giảm sau lần `vacuum full private.log` cuối tuần, chỉ đặt lịch khi trong 15 ngày qua có gói được chuyển (`private.tidy()`), việc ghi phải chờ vài giây lúc đó.

## Không phụ thuộc máy lưu hồ sơ

Gantto của nhân viên chỉ nối với Supabase. Hub tắt thì lịch sử chỉ nằm lại trên Supabase lâu hơn, mọi việc khác vẫn chạy. Chỉ gửi, tải file hồ sơ và tự lưu file `.qlda` ra thư mục là cần máy đó bật. File hồ sơ không nằm trong bản sao lưu nào.

Không cần cài PostgreSQL hay máy chủ riêng trên Hub. Mỗi gói là một file độc lập, một file hỏng không ảnh hưởng gói khác.
