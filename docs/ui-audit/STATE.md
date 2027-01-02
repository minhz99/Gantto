# Theo dõi kiểm toán giao diện

Kiểm cuốn chiếu: mỗi lần chạy kiểm kỹ một số màn hình, sau nhiều lần phủ 100%. **Đọc file này trước mỗi lần chạy**, cập nhật khi xong. Không báo lại mục đã ghi, trừ khi nó xấu đi.

Liên quan: [`AUDIT.md`](../../AUDIT.md) là đợt kiểm giao diện một lần ở `e68a0a3`, mã lỗi U-xx. [`docs/audit/STATE.md`](../audit/STATE.md) theo dõi mã nguồn.

Lỗi đã sửa, mốc kiểm tra và nhật ký cũ nằm ở [`DA-SUA.md`](DA-SUA.md). Không cần đọc hết, tìm trong đó theo mã lỗi, tên file hoặc tên màn hình trước khi ghi một lỗi mới. Mã lỗi lớn nhất đã dùng: G-327.

## Vòng 9

Lần kiểm màn hình gần nhất: 02/01/2027, lần 35, trên commit `177789a` (bản 1.9.5).

**Vòng 9 đã kiểm 62 trên 62 màn hình, 100%.** Màn hình đã kiểm ở vòng này ghi "lần 33" trở đi ở cột cuối, còn lại là kết quả của vòng 8. Vòng 1 xong ở lần 5, vòng 2 ở lần 8, vòng 3 ở lần 11, vòng 4 ở lần 14, vòng 5 ở lần 18, vòng 6 ở lần 23, vòng 7 ở lần 28, vòng 8 ở lần 32. "Đã kiểm" là đã xem ảnh, thao tác thật và đọc mã. Phần không thử được ghi ở cột cuối.

Từ 31/12/2026, chủ dự án giao: chạy nối các lần kiểm, tự chọn phương án, CI xanh thì tự gộp PR và tự phát hành. Từ lần 13, chủ dự án yêu cầu lại: chỉ mở PR, không tự gộp, không phát hành. Từ 01/01/2027, chủ dự án cho tự gộp PR khi CI xanh. Phát hành vẫn chờ chủ dự án.

Mức: **A** luồng chính, dùng hằng ngày. **B** dùng thường xuyên hoặc hỏng thì kẹt việc. **C** ít dùng.

### Trước khi vào phần mềm

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M01 | Đăng nhập | `Gate` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |
| M02 | Đặt mật khẩu mới lần đầu | `Gate` | A | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium. Giãn chữ theo WCAG 1.4.12, 420×620, mật khẩu ngắn, máy chủ giả |
| M03 | Đang mở, mất mạng, Supabase tạm dừng | `Gate`, `Web` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |
| M04 | Nối điện thoại: hướng dẫn, số ghép, mã hết hạn | `Pair` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 320×568 |
| M05 | Vào công ty bằng lời mời | `Start` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |
| M06 | Dựng công ty mới | `Start`, `NewCompany` | B | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium. Giãn chữ theo WCAG 1.4.12, 420×620, tới bước Đang cài đặt, mã truy cập sai. Supabase giả, chưa cài tới cuối |
| M07 | Nâng cấp cơ sở dữ liệu, chờ nâng cấp | `Start` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |
| M08 | Chuyển sang Gantto Admin, sai phần mềm, máy khác đang giữ | `ToAdmin`, `Gate` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |
| M09 | Quản trị quên mật khẩu | `Recover` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |
| M10 | Chọn dữ liệu ban đầu | `Gate` | C | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |
| M11 | Đăng nhập cho kết nối MCP | `ClaudeLogin` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 320×568 |
| M12 | Màn hình khoá | `Lock` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium, máy chủ giả, 420×500 |

### Các trang

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M13 | Tổng quan, Việc của tôi | `Overview`, `Work`, `Ahead`, `Team` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100. Giãn chữ theo WCAG 1.4.12 ở 1100 và web 360 |
| M14 | Dự án: Tiến độ | `Projects`, `Gantt` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100. Kéo mốc rồi Escape, thả ra ngoài, cuộn, máy khác sửa giữa chừng |
| M15 | Dự án: Từng người | `Board` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, 1000 |
| M16 | Dự án: Bảng | `Projects` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, 1000 |
| M17 | Dự án: Khách hàng | `Customers` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M18 | Điều phối: Lịch, cả bản điện thoại | `TripViews`, `TripPhone` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100. Kéo chuyến rồi Escape, thả ra ngoài, cuộn, máy khác sửa giữa chừng |
| M19 | Điều phối: Danh sách chuyến | `TripViews` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M20 | Điều phối: Theo người | `ByPerson` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100 |
| M21 | Điều phối: Theo dự án | `ByProject` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, 1000 |
| M22 | Điều phối: Tải công việc | `Load` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, 1000 |
| M23 | Chấm công: Theo người | `Attendance` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100. Giãn chữ ở 1100 và web 360 |
| M24 | Chấm công: Theo nơi | `Attendance` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M25 | Chấm công trên điện thoại | `Punch` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, web 360 |
| M26 | Hồ sơ | `Docs` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M27 | Nhân sự | `People` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M28 | Tài khoản | `Accounts` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M29 | Lưu trữ | `Storage` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M30 | Bản web | `WebSite` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M31 | Cài đặt công ty, 4 thẻ | `Settings`, `Rows`, `Rights` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, 1000 |
| M32 | Chiếu TV | `Tv` | C | 02/01/2027, lần 35, `177789a`. 1366×768, 1920×1080 nền tối, 3840×2160: tự cuộn hết bảng, tự đổi sang lịch rồi quay lại. Chưa thử TV thật |

### Hộp thoại

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M33 | Thêm, sửa dự án, 4 thẻ | `ProjectForm`, `LeadUnits`, `DataList` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100. Gõ dở rồi bấm Back, xoá dự án có dấu cách lạ trong tên |
| M34 | Xem dự án | `ProjectFacts` | A | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium. Giãn chữ theo WCAG 1.4.12, bản web 360×740 |
| M35 | Sửa mốc, Thêm mốc | `StepForm` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M36 | Thêm, sửa, xem chuyến | `TripForm` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, 1000, cả lịch chọn ngày. Giữ phím Enter ở Lưu, ở Xoá |
| M37 | Phân công | `AssignForm` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M38 | Tìm nhanh | `Finder` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền trắng, 1000 |
| M39 | Thêm, sửa, xem khách hàng | `Customers` | B | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium. Giãn chữ theo WCAG 1.4.12, 900×620, tên trùng khách hàng đã có |
| M40 | Sửa người | `People` | B | 02/01/2027, lần 33, `d205c80`. Dán họ tên từ Word, Zalo: dấu cách đặc biệt, ký tự ẩn, dấu tiếng Việt tách rời |
| M41 | Nhóm người xem | `GroupsForm` | C | 02/01/2027, lần 35, `177789a`. Thêm nhóm, tên trùng, Escape khi đang sửa, 1100×620 |
| M42 | Mở quyền xem hàng loạt | `OpenUp` | C | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium. Giãn chữ theo WCAG 1.4.12, 600×620, 29 dự án, 20 người xem |
| M43 | Thông báo trong phần mềm, thẻ nhắc | `Bell`, `Reminder` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M44 | Thông báo đẩy trên điện thoại | `Notify` | B | 02/01/2027, lần 35, `177789a`. Giãn chữ theo WCAG 1.4.12, 360×740, trình duyệt đã chặn thông báo. Chưa thử điện thoại thật |
| M45 | Tạo ứng dụng | `AddToHome` | B | 02/01/2027, lần 35, `177789a`. Giãn chữ theo WCAG 1.4.12, 360×740. Chưa cài thật |
| M46 | Điện thoại: mã QR, danh sách máy | `Phones` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M47 | Kết nối MCP | `Claude` | C | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M48 | Cài đặt cá nhân | `Personal` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M49 | Chụp ảnh | `Shot`, `Shots` | C | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium, kéo một vùng, xem lại ảnh chụp ra. Chưa thử lưu vào thư mục Windows thật |
| M50 | Cập nhật phần mềm | `Update` | B | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium, Cài đặt, mục Cập nhật. Chưa cập nhật thật trên Windows |
| M51 | Thêm, sửa tài khoản, lời mời, chuyển quyền quản trị | `Accounts` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M52 | Sao lưu, khôi phục, khoá khôi phục | `Backup`, `AutoBackup`, `RecoveryKey` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768 |
| M53 | Cài hàm Supabase, MCP, thông báo đẩy | `Functions`, `ClaudeSetup`, `PushSetup` | C | 02/01/2027, lần 35, `177789a`. Chế độ tương phản cao, giả lập trên Chromium. Giãn chữ theo WCAG 1.4.12, 600×900, trang Bản web. Chưa cài hàm lên Supabase thật |

### Dùng chung

| Mã | Thành phần | File trong `src` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M54 | Khung trang: thanh trên, thẻ, dòng báo, phím tắt | `App`, `views/Web` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100. Bộ nhớ trình duyệt đầy |
| M55 | Hộp thoại, nút xoá hỏi lại | `ui`: `Modal`, `DeleteButton` | A | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768. Giữ phím Enter ở nút mở, nút Xoá, Đóng khi đang gõ dở |
| M56 | Ô ngày và lịch | `ui`: `DateInput` | A | 02/01/2027, lần 33, `d205c80`. Dán 20 kiểu ngày. Máy ở múi giờ Mỹ và Kiritimati |
| M57 | Danh sách chọn người, khách hàng | `views/PeoplePicker`, `views/CustomerPicker` | A | 02/01/2027, lần 35, `177789a`. Chỉ dùng bàn phím: mở, gõ không dấu, chọn, Escape, thêm khách hàng mới ngay trong danh sách |
| M58 | Bảng màu | `ui`: `ColorPick` | C | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100 |
| M59 | Menu | `menu` | A | 02/01/2027, lần 33, `d205c80`. Chế độ tương phản cao của Windows, giả lập trên Chromium, nền đen, 1100. Đi bằng phím mũi tên |
| M60 | Thanh thời gian, chọn khoảng thời gian | `views/TimeBar`, `views/PeriodPicker` | B | 02/01/2027, lần 34, `93dac1f`. Chế độ tương phản cao, giả lập trên Chromium nền đen, 900. Giãn chữ theo WCAG 1.4.12, 768. Giữ phím Enter ở nút Tiến |
| M61 | Danh sách sửa được, kéo xếp thứ tự | `views/Rows` | B | 02/01/2027, lần 35, `177789a`. Đổi thứ tự bằng phím mũi tên ở 7 danh sách của Cài đặt công ty, xuống cuối rồi về đầu |
| M62 | Thẻ thông tin khi rê chuột | `views/Peek` | C | 02/01/2027, lần 35, `177789a`. Rê chuột rồi mở Tìm nhanh, thu nhỏ cửa sổ lúc thẻ đang hiện |

Lần sau: vòng 9 đủ 62/62. Vòng 10 bắt đầu từ luồng chính: M13, M14, M18, M20, M23, M36, M40, M54.

## Còn mở, đã tái hiện, chưa sửa

| Mã | Mức | Lỗi | Chỗ | Tái hiện |
|---|---|---|---|---|

Bổ sung: G-172 bị cả ở cửa sổ 1360 với tên khách 108 ký tự. G-82: bỏ tích "Được phép đăng nhập" rồi cấp mật khẩu tạm mới thì việc khoá tài khoản cũng mất. G-68: email 56 ký tự thì cột "Mật khẩu tạm" cũng nằm ngoài khung, kể cả ở 1440. G-163 bị cả ở chuyến. G-20 bị cả ở thẻ chuyến của Lịch trên điện thoại.

## Nghi ngờ, chưa chứng minh được

- **N-01**: đã tái hiện, thành G-143.
- **N-02**: đã tái hiện, thành G-44.
- **N-03**: đọc lại mã: danh sách thông báo tải lại sau 0,7 giây khi dự án đổi và máy chủ đã lọc dự án bị xoá, nên không gặp.
- **N-04**: đã tái hiện, thành G-29.
- **N-05**: câu "Mã truy cập này bị giới hạn quyền" có thể hiện nhầm khi dán mã của tài khoản Supabase khác. Bộ giả trả 403, chưa biết Supabase thật trả 403 hay 404 (`install.ts`).
- **N-06**: nâng cấp xong mà máy chủ vẫn báo cần nâng cấp thì về lại biểu mẫu, không nói gì. Mới thấy với máy chủ giả (`Start.tsx`).
- **N-07**: nhãn khoảng thời gian và nhãn tuần không ghi năm, tiến lùi nhiều lần thì không biết đang ở năm nào (`PeriodPicker.tsx`, `Attendance.tsx`). Có thể là cố ý.
- **N-08**: đã tái hiện, thành G-321.
- **N-09**: tạo được hai tài khoản gắn cùng một người trong Nhân sự, không nhắc. Có thể là cố ý.
- **N-10**: điện thoại đang bật thông báo, chặn rồi cho phép lại: nếu trình duyệt đã bỏ đăng ký thì hộp vẫn hiện như đang bật (`notify.ts`). Cần điện thoại thật.
- **N-12**: đã tái hiện ở Cài đặt công ty với SQL thật, thành G-179. Các hộp thoại khác vẫn đóng trước khi máy chủ trả lời, chưa thấy dữ liệu thật nào bị từ chối.
- **N-13**: ngày 30/12/2026 gõ tắt "5/1" ra 05/01/2026, lưu luôn vào năm cũ mà không báo. `logic.test.ts` đang quy định như vậy.
- **N-14**: xoá chuyến mà người khác vừa sửa thì xoá luôn bản mới, không báo như nút Lưu (`TripForm.tsx`). Hoàn tác được.
- **N-15**: nhân viên chấm công trước cho ngày chưa tới được và cộng công ngay (`Attendance.tsx`). Có thể cố ý để báo nghỉ trước.
- **N-16**: tài khoản bị khoá lúc đang đặt mật khẩu thì báo "Bạn không có quyền sửa mục này". Mới thấy trên máy chủ giả.
- **N-17**: đã tái hiện, thành G-316.
- **N-18**: đã tái hiện, thành G-319.
- **N-19**: đã hết: máy chủ không trả lời thì sau 10 giây báo không kết nối được, có Thử lại. Đo lại ở lần 29.
- **N-20**: đã tái hiện, thành G-314.
- **N-21**: cài lại thông báo đẩy hỏng giữa chừng thì thẻ vẫn ghi "Đang chạy" dù khoá và máy đăng ký đã bị xoá. Trạng thái đầu là giả.
- **N-22**: màn hình khoá còn thay đổi chưa gửi thì nút Đăng xuất mờ mà không nói vì sao. Mới đọc mã (`Lock.tsx`).
- **N-23**: khôi phục mà máy chủ từ chối một nhóm thì các nhóm khác vẫn ghi, câu báo không nói mới xong một phần. Chỉ tạo được bằng lỗi giả, gần G-87.
- **N-24**: công ty còn hai quản trị thì tự bỏ quyền đăng nhập của chính mình được, không hỏi lại. Có thể cố ý.
- **N-25**: Từng người ghi "Phụ trách 1/6 dự án" mà bộ lọc ngay trên ghi 2, vì mức tối đa không tính dự án chờ nghiệm thu. Có vẻ cố ý.
- **N-26**: người nghỉ việc rồi làm lại, "Điền ngày trống theo lịch" có thể điền công cho cả quãng đã nghỉ. Mới đọc mã (`attendance.ts`).
- **N-27**: Tạo ứng dụng: trình duyệt từ chối mở lời mời thì nút bấm mãi không có gì, cài xong thì trang đang mở vẫn còn nút. Sự kiện là giả.
- **N-28**: Windows không tạo được biểu tượng ở khay thì ô "thu nhỏ ở khay" báo lỗi nhưng vẫn giữ trạng thái mới. Tauri giả.
- **N-29**: dự án có hai mốc Khảo sát cùng bị bỏ ngày rồi đặt lại từng mốc thì chuyến có thể nhận nhầm mốc, vì mọi mốc khảo sát lưu chung một khoá trong chuyến. Gặp 48 trên 19.782 bộ thử ngẫu nhiên. Muốn hết hẳn thì phải đổi cách lưu và hàm `surveys` trong database.
- **N-30**: mốc khảo sát nhiều ngày đã xếp tay một ngày: kéo ngày đó ra ngoài khoảng, hoặc xoá, thì cả mốc hiện lại. Kéo thanh của mốc lên ngày đã xếp tay thì thanh biến mất. Đúng theo D-06 nhưng dễ bất ngờ. Mới chạy thẳng hàm.
- **N-31**: thêm chuyến gắn vào mốc đã có ngày thì ngày của mốc đổi theo ngày chuyến, mặc định là hôm nay, không báo trước. Có vẻ cố ý.
- **N-32**: đã tái hiện phần tường lửa trả 403 dạng HTML, thành G-312. Phần `user_banned` thì phần mềm không dùng cách khoá đó.
- **N-33**: tài khoản gắn với người đã nghỉ việc vẫn tự chấm công được trên điện thoại. Có thể cố ý vì khoá tài khoản là việc riêng.
- **N-34**: đã tái hiện, thành G-317.
- **N-35**: đã tái hiện, thành G-291.
- **N-36**: đã tái hiện, thành G-294.
- **N-37**: dựng lại công ty từ file: mật khẩu tạm của mọi người chỉ hiện một lần, bấm Đăng nhập là tải lại trang, không hỏi. Mới đọc mã.
- **N-38**: đã tái hiện, thành G-313.
- **N-39**: đã gõ đủ ba ô đổi mật khẩu mà bấm Escape thì hộp đóng luôn, không hỏi. Có thể cố ý vì là mật khẩu.
- **N-40**: đã tái hiện, thành G-320.
- **N-41**: đã tái hiện, thành G-263.
- **N-42**: đã tái hiện, thành G-262.
- **N-43**: đã sửa, thành G-315.
- **N-44**: chặn cú chạm thứ hai dựa vào `event.detail`. Trên Android và iPhone thật chưa biết trình duyệt có đếm như vậy không.
- **N-45**: xoá trống Từ ngày của mốc nhiều ngày rồi Lưu luôn thì thành mốc một ngày, không báo (`StepForm.tsx`). Có thể coi là đúng ý.
- **N-46**: bấm đúp cỡ chữ "Rất lớn" ở 768 và 420 thì dừng ở "Lớn". Bản giả phóng bằng CSS, ứng dụng Windows phóng cả cửa sổ nên cần thử trên máy thật.
- **N-47**: đổi mật khẩu bị mất câu trả lời rồi gõ một mật khẩu mới khác thì báo "Mật khẩu hiện tại không đúng" dù màn hình không có ô đó (`Gate.tsx`). Máy chủ giả, gần G-131.
- **N-48**: việc làm tại công ty, như họp, thì hộp Thêm chuyến vẫn ghi "Rảnh" cho người đã chấm nghỉ. Khớp với cách tính trùng lịch hiện nay nên có thể cố ý (`trips.ts`: `busyWith`).
- **N-49**: cửa sổ từ 520px trở xuống, thanh thời gian của Tiến độ và Theo dự án: Tab đi từ ô đơn vị lên cụm Lùi, Tiến ở hàng trên rồi mới xuống lại. Có từ G-258.
- **N-50**: dựng công ty mới, Supabase hiện dự án vừa tạo trong danh sách chậm hơn khoảng 12 giây và lần bấm sau bị báo hết suất miễn phí thì dự án đó không được nhận lại. Độ chậm là giả định, chưa thấy với Supabase thật (`install.ts`: `newProject`).
- **N-51**: Tiến độ vẽ mốc Khảo sát là đã xong với ngày ở tương lai khi đã xếp tay một ngày trong khoảng đó, còn Danh sách chuyến ghi "dự kiến". Có thể là quy tắc có sẵn (`logic.ts`: `middleStep`).
- **N-52**: đã tái hiện, thành G-290.
- **N-53**: Hồ sơ: lần tải danh sách hỏng đúng lúc mở trang mà đã có bản cũ thì hiện bản cũ, không báo, khoảng một phút sau mới có file mới.
- **N-54**: nút ghi "Dự án đã làm (1)" nhưng hộp mở ra có hai dòng, vì gồm cả dự án đang xem.
- **N-55**: quản lý lưu lúc mất mạng, trong lúc đó bị đổi thành nhân viên gắn người khác, thì câu báo là "Người khác vừa sửa mục này", không nói là đã đổi quyền. Đang gõ trong Sửa dự án mà bị đổi thành nhân viên thì hộp chuyển sang chỉ xem, chữ đang gõ mất, không báo.
- **N-56**: dựng công ty mới, mất câu trả lời lúc tạo dự án rồi dán một mã truy cập khác của cùng tài khoản thì có thể tạo hai dự án. Mới gặp một lần, gần N-50.
- **N-57**: Điều phối: đang cuộn mà bấm Tiến rồi sang góc nhìn khác thì cuối trang có thể còn khoảng trống, vì chiều cao giữ cho nút Tiến chỉ bỏ khi sang trang khác (`PeriodPicker.tsx`: `stay`). Mới thấy giá trị còn lại, chưa thấy gây trở ngại.
- **N-58**: chủ dự án đã quyết, thành G-293.
- **N-59**: đã tái hiện, thành G-311.
- **N-60**: đã tái hiện cả với tên có dấu cách, thành G-310.
- **N-61**: đã sửa, thành G-322.
- **N-62**: ô ngày không nhận ngày dán kèm giờ ("20/12/2026 08:30", như ô ngày giờ của Excel) hoặc kiểu 2026/12/20, báo Ngày không đúng. Có thể coi là tính năng thêm.
- **N-63**: trình duyệt chặn hẳn việc lưu dữ liệu trang (chặn mọi cookie) thì trang trắng trơn, không báo gì. Mới đo trên bản thử.
- **N-64**: in ra giấy (Ctrl+P) thì bảng dài chỉ ra phần đang thấy trên màn hình. Phần mềm không có chức năng in, đã có nút Chụp, nên coi là đề xuất.
- **N-65**: chiếu lên màn hình 3840×2160 mà máy để tỉ lệ 100% thì chữ nhỏ, khó đọc từ xa, vì cỡ chữ chế độ chiếu cố định (`tv.css`). TV thường báo bề rộng 1920 nên không gặp. Coi là đề xuất.

## Đề xuất, cần chủ dự án duyệt

- **D-02**, đã duyệt ngày 30/12/2026, làm trong [#136](https://github.com/minhz99/Gantto/pull/136): "Cấp mật khẩu tạm mới" ở Sửa tài khoản chạy ngay khi bấm, không hỏi lại. Người kia bị đăng xuất ở mọi máy và mật khẩu cũ hết dùng, không hoàn tác được. Nút nằm cùng hàng với Lưu nên dễ bấm nhầm. Giờ hỏi lại tại chỗ như nút xoá.
- **D-03**, đã duyệt ngày 30/12/2026, làm trong [#136](https://github.com/minhz99/Gantto/pull/136): nút "Tạo lời mời" và "Huỷ lời mời" nằm bên trái chân hộp thoại, mọi nút chính khác nằm bên phải.
- **D-04**, chủ dự án trả lời ngày 30/12/2026 là chưa cần, không đề xuất lại: thêm nút hiện hoặc ẩn mật khẩu ở Đăng nhập, Đặt mật khẩu mới, Dựng công ty mới. Hiện gõ sai một chữ thì phải gõ lại cả ô mà không biết sai ở đâu.
- **D-05**, đã duyệt ngày 30/12/2026, làm trong [#163](https://github.com/minhz99/Gantto/pull/163): Phân công nhóm, nút "Phân công" bị khoá mà không nói còn thiếu gì, thường là chưa chọn dự án. Đề xuất cho bấm và chỉ ra ô còn thiếu, như ở Thêm chuyến.
- **D-06**, chủ dự án giao tự quyết ngày 31/12/2026, làm trong [#180](https://github.com/minhz99/Gantto/pull/180): mốc Khảo sát nhiều ngày mà đã xếp tay một ngày trong khoảng đó. Chọn theo cả mốc: Tải công việc, Theo dự án, Nhân sự, Chấm công tính theo phần xếp tay như Lịch và phần báo trùng lịch. Lý do: hai nơi kia vốn tính vậy, và phần xếp tay cụ thể hơn khoảng dự kiến của mốc.
- **D-07**, chủ dự án chốt ngày 01/01/2027: người có việc Di chuyển tính là đi công tác, như ở Nhân sự. Bấm vào ngày thì danh sách cũng hiện những người đó.
- Gợi ý nhỏ, chưa cần quyết: báo vị trí mới khi đổi thứ tự bằng phím, tự cuộn khi kéo tới mép, dung lượng ghi "1,0 GB" thay vì "1000 MB", hướng dẫn thêm vào màn hình chính trên iPhone không nhắc riêng Safari khi đang dùng Chrome.
- Gợi ý nhỏ của lần 11: bỏ biểu mẫu khi yêu cầu nối MCP đã hết hạn, điền sẵn email ở màn hình mật khẩu tạm, nhận khoá khôi phục khi dán cả nội dung file khoá, nói vì sao khách đang có dự án thì không xoá được, nhắc khoá tài khoản khi cho nghỉ việc, nút Hoàn tác nói sẽ hoàn tác việc gì, nới mép kéo của thanh thời gian thêm 2px.
- **D-01**, đã duyệt ngày 30/12/2026, làm trong bản 1.8.22: nút trên điện thoại ghi "Chấm cả ngày: Chấm công", lặp từ. Đổi thành tên loại công rồi tới "cả ngày": "Chấm công cả ngày", "Công tác cả ngày".
- Gợi ý nhỏ của lần 13: chọn mốc đã có ngày ở Thêm chuyến thì điền sẵn ngày của mốc, ô ngày nhận thêm kiểu dán từ Excel như `05/01/2027 00:00`, danh sách chọn người còn một kết quả thì Enter chọn luôn, máy ảnh quét trúng mã QR lạ thì nói ra.
- Gợi ý nhỏ của lần 14: màn hình chờ quản trị nâng cấp dùng thẻ hẹp ở giữa như các màn chờ khác, hỏi lại hoặc báo khi "Gộp vào khách hàng này", nới ô Vai trò ở Thêm chuyến vì "Trưởng nhóm" bị cắt một chữ, cuộn nút đang chọn của Điều phối vào giữa ở cửa sổ 420.

## Báo động giả, đừng báo lại

- axe `label-content-name-mismatch` ở lịch và dải 5 tuần, `target-size` trên biểu đồ Tiến độ: đã xét ở `AUDIT.md`, U-15 và phần Rủi ro còn lại.
- axe `region`, `skip-link`: thanh chọn tài khoản của bản xem thử và liên kết giữa các trang.
- Bản Windows ở 360px tràn ngang 14px với cỡ chữ thường: cửa sổ không thu nhỏ hơn 420px. Trường hợp chữ lớn là G-12.
- Chữ trên thanh chuyến ở lịch điện thoại bị cắt không có dấu ba chấm: thanh chỉ để nhận ra, chạm vào ngày thì hiện đủ tên bên dưới.
- axe `label-content-name-mismatch` ở nút Thông báo: axe ghép chữ và số thành "Thông báo9", tên đọc được là "Thông báo, 9 mục mới", vẫn bắt đầu bằng đúng chữ trên nút. `empty-table-header` ở Hồ sơ: cột nút đã có `aria-label`.
- Liên kết và nút xếp thứ tự trong bảng Nhân sự, thẻ nhắc cao 20 đến 21px: khoảng cách giữa các dòng đủ nên không phạm WCAG 2.5.8, axe cũng không báo. Màn cảm ứng đã có cỡ riêng.
- axe `label-content-name-mismatch` ở danh sách chọn nhiều mục: số đếm ghép vào chữ thành "Người hỗ trợ2", tên đọc được vẫn chứa đủ chữ trên nút.
- Kịch bản tự động chép chữ từ hai trang chạy song song có thể đọc nhầm của nhau, vì chung bộ nhớ tạm. Phần chép phải thử riêng.
- Dữ liệu ban đầu: bấm "Dùng dữ liệu mẫu" mà trang treo khi bộ kiểm luôn trả về dữ liệu trống. Đó là do bộ kiểm, trả lại dữ liệu bình thường trước khi bấm thì chạy được.
- Viền 2,34:1 ở thanh "Xem bằng tài khoản": thanh này chỉ có trong bản xem thử theo vai.
- Ô ngày của lịch và ô ở Theo người bị thanh chuyến đè lên: thanh thuộc đúng ngày đó, viền vẫn thấy quanh ô.
- Bộ đo của evondevKit: "chữ trong nút xuống dòng" ở tên khách hàng dài là cố ý, để thấy đủ tên. "Khung giấu mất chữ" ở `.gtrack`, `.tl-bar` là phần biểu đồ nằm ngoài khoảng đang xem. "Lớp nổi bị vỡ" ở nút Sản phẩm của biểu đồ là các dòng con mở ra, không phải lớp nổi. "Thông báo" gãy dòng trên bản web là chữ ẩn dành cho trình đọc màn hình. Tương phản 1:1 đo lúc đang mở hộp thoại là do lớp phủ.
- Chuyển sang Gantto Admin: trong trình duyệt báo "Cannot read properties of undefined (reading 'transformCallback')" vì không có Tauri. Trong ứng dụng Windows thì có.
- Chữ "supabase.com/dashboard/account/tokens" trong hình minh hoạ bị cắt có dấu ba chấm: đó là thanh địa chỉ vẽ mẫu, nút mở trang nằm ngay bên cạnh.
- Kịch bản tự động bấm hai lần rời nhau vẫn xoá được: đó là hai cú bấm riêng (`event.detail` bằng 1), người dùng thật bấm đúp thì cú sau bằng 2. Thử bấm đúp phải dùng chuột thật hoặc gửi `clickCount: 2`.
- Ô ở mép bảng Theo dự án và Tải công việc: bộ dò phím báo viền bị cắt, đó là phần nằm ngoài vùng đang cuộn, viền vẫn thấy.
- Tải công việc, ô "3/5": bộ đo báo gãy dòng vì ô có thêm một dòng ghi chú bên dưới.
- Ô ngày ở Cài đặt công ty "mất năm" ở 900 đến 1050: bộ quét trừ lề hai lần vì `clientWidth` của ô nhập đã trừ sẵn lề. Đo bằng `offsetWidth` thì đủ chỗ.
- File ảnh tải về tên "download": do Chromium của bộ kiểm với tên có dấu, phần mềm đặt đúng tên.
- Cỡ chữ "Rất lớn" trong bản xem thử phóng bằng CSS `zoom` nên thẻ nhắc lệch. Trong ứng dụng Windows là phóng cả cửa sổ, đo ở bề rộng tương đương thì đúng.
- "Giờ báo hằng ngày" không có viền khi Shift+Tab: con trỏ đang ở biểu tượng đồng hồ của trình duyệt, chỗ đó có viền riêng.
- `#tv` chỉ có ở bản web, mở ở bản theo vai thì ra trang thường.
- Tên người quản trị trên thanh trên bị cắt ở bề rộng 1241 đến 1400: cố ý, có `title` ghi đủ.
- Chuyển lịch sử xong mà dung lượng database không đổi: database chỉ nhỏ lại sau lần dọn hằng tuần, xem `docs/hub.md`.
- "Choose File", "No file chosen": theo ngôn ngữ trình duyệt, cùng loại G-13.
- `pageerror … reading 'path'` khi mở `dist-app`, `dist-admin` trong trình duyệt: do Tauri giả. "Multiple GoTrueClient instances" là phiên phụ để thử mật khẩu, cố ý.
- Thẻ nhắc che nút đang có con trỏ: thẻ tự sang đầu kia sau một khung hình. Đợi 70ms sau mỗi lần Tab rồi mới đo.
- Hồ sơ đứng ở "Đang mở…" khi làm hỏng hàm `docs` ở bản xem thử: do bộ hồ sơ giả, bản thật có bắt lỗi.
- Tìm nhanh, Escape lần đầu chỉ xoá chữ: ô `type="search"` của trình duyệt làm vậy.
- Điện thoại: bấm Nghỉ ngay sau khi chấm cả ngày thì không ăn, đó là khoảng chặn chạm đúp.
- Ô Theo dự án: đổi Từ ngày mà tiêu đề vẫn là ngày cũ. Tiêu đề nói về ô vừa bấm, phần dưới mới là ngày sẽ xếp.
- Cột "Mốc trễ" ở bảng Hôm nay đếm mốc, danh sách mở ra đếm dự án: hai đơn vị khác nhau.
- Bản dựng `dist-admin` luôn đòi mã khi nâng cấp: bản xem thử không mang chữ ký, bản phát hành thì có (`scripts/sign-db.mjs`).
- Màn hình khoá: Tab qua `body` một nhịp là con trỏ ra khung trình duyệt rồi quay lại, không lọt ra trang phía sau.
- Kịch bản gõ ngay sau khi bấm "Thêm…" mất vài chữ đầu: con trỏ vào ô ở khung hình kế tiếp. Đợi 150ms.
- Kéo dòng rồi thả đúng giữa dòng cuối mà chưa đổi chỗ: phải qua quá nửa dòng, cố ý.
- Nhân sự "Ngày đi trong tháng" ít hơn số ô có việc ở Theo người: Báo cáo và Đi học không phải ngày đi.
- Nhân viên thấy ba dự án Cáp điện Trường Sơn, Quảng Trường, Phân bón Phù Sa: dữ liệu mẫu cố ý cho xem.
- axe `scrollable-region-focusable` ở bảng Quyền sửa khi các ô đang khoá: Chrome tự cho con trỏ vào khung cuộn được.
- Dải thẻ của Cài đặt nằm ngoài hộp khi hẹp hơn khoảng 560: dải thẻ cuộn ngang được.
- Mở thẳng một trang rồi bấm Back thì ra `about:blank`: kịch bản chưa có trang trước. Đi qua một trang khác trong phần mềm trước.
- Chuột phải vào dòng đang ở ngoài màn hình mà menu không hiện: cú cuộn tự động làm menu đóng. Cuộn tới trước, đợi 300ms.
- Đăng xuất xong tự vào lại: do máy chủ giả không cho phiên chết.
- Có mạng lại mà dòng "Mất kết nối" còn tới 30 giây trên bản xem thử: nhịp thử lại thưa dần, bộ giả không phát tín hiệu nối lại.
- Dự án chỉ có mốc Khảo sát không có trong danh sách của Thêm chuyến: dự án đó được coi là đã xong.
- Chiếu TV không hiện "Mất kết nối, đang hiện bản cũ" khi ngắt mạng (trước là N-11): bản xem thử không có kết nối thật để mất. Phát tín hiệu mất kết nối thì dòng đó hiện đúng.
- Từng người không kéo được thẻ: không có tính năng này, thẻ chỉ là nút mở dự án.
- Chạm ô màu ngay sau khi kéo dòng bằng cảm ứng giả mà bảng màu không mở: Chromium bỏ cú chạm sát cử chỉ trước, đợi 800ms.
- Lỗi console "An invalid form control is not focusable" khi Ctrl+S mà ô trống nằm ở thẻ khác của Cài đặt công ty: phần mềm vẫn mở đúng thẻ và đưa con trỏ vào ô.
- Nhóm người xem báo trùng dù hai máy sửa hai phần khác nhau: cố ý, không mất dữ liệu.
- Khoá Cloudflare lúc mất mạng khoảng 14 giây mới báo: cố ý thử lại ba lần.
- Bấm đúp "Cài ứng dụng" gọi lời mời của trình duyệt hai lần: lần sau bị từ chối và đã được bắt lỗi.
- Nâng cấp bằng mã báo "reading 'ledger'": bộ giả trả danh sách rỗng.
- Dò Tab ở Lịch cỡ 720 x 450 báo 19 chỗ bị che: phải đợi 70ms cho thẻ nhắc kịp dời đi.
- Điện thoại: chạm ra ngoài menu lại mở hộp dự án: menu nằm ở đáy màn hình, điểm chạm trúng mục "Mở…".
- Bấm vào chuyến trên Lịch của bản web không mở hộp: theo thiết kế, chi tiết hiện ngay dưới tuần đó.
- Playwright: hai lần `mouse.click` cùng chỗ luôn có `detail` bằng 1, không phải bấm đúp. Phải gửi `clickCount`.
- Bản xem thử ở cỡ chữ 130: thẻ nhắc việc trễ che nút Tiến, Lùi. Do bản xem thử phóng bằng CSS, cỡ 100 không bị.
- Bản Gantto Admin: tạo tài khoản lúc mất mạng thì đứng ở "Đang cài đặt" tới 18 giây: cố ý thử lại sáu lần.
- Hai người cùng sửa Quyền riêng của một dự án ở hai vai trò khác nhau thì bị dừng lưu: quyền được so theo cả khối, hộp vẫn mở, không mất gì.
- Nhân viên bấm Alt+6 không có gì xảy ra: vai này chỉ có năm thẻ.
- Lịch và Theo người: bộ đo báo tên chuyến đè nhau. Chữ bị khung thanh cắt, mắt không thấy đè. Tên trang và số "4" ở trục Tổng quan là chữ ẩn.
- axe `target-size` ở ô ngày của Theo dự án: cùng loại với biểu đồ Tiến độ đã xét ở `AUDIT.md`.
- Ảnh chụp lưu ra tên `download` khi chạy Playwright: trình duyệt thử bỏ tên file có dấu tiếng Việt, file tên không dấu thì đúng tên.

## Cách kiểm

- Giao diện: React 19, CSS thuần với biến màu trong `src/styles.css`, tiếng Việt, sáng và tối theo máy hoặc chọn tay. Không có thư viện UI.
- Bản xem thử theo vai (`npm run build:vai`) cho phần Windows. Bản web, đăng nhập và lỗi mạng: dựng tạm ngoài repo với `__WEB__`, `__DEMO__` và nơi lưu giả `src/demo.ts`. Không kết nối tới công ty nào.
- Trạng thái đang chờ, lỗi, tên dài, máy lưu tắt: dựng tạm bản theo vai ngoài repo, bọc `demo` trong một Proxy để làm chậm hoặc làm hỏng từng hàm. Màn hình vào công ty: dùng thẳng `dist-app`, `dist-admin`, chặn `supabase.co` rồi trả lời giả. Dựng công ty mới: `npm run build:xemthu`, mở `#cai-cong-ty-moi`. Nâng cấp, sai phần mềm, máy khác giữ: bản theo vai dựng với `__EDITION__` là `staff` hoặc `admin`, cho `me` trả về trạng thái cần xem.
- Viền con trỏ: axe không đo. Bấm Tab và Shift+Tab qua từng màn hình, ở mỗi chỗ dừng so màu `outline` với nền ngay dưới, xem viền có bị khung cắt, ô có bị phần dính hay thẻ nhắc che không. Đợi thẻ nhắc hiện ra rồi mới bấm. Sửa quy tắc `:focus-visible` thì kiểm cả bản điện thoại, vì `web.css` có viền riêng.
- Bộ đo `probe.mjs` của [evondevKit](https://github.com/evondev/evondevKit), skill `ui-ux`, giấy phép MIT: kéo bề rộng từ 1440 xuống 375 mỗi bước 25px (`--sweep`), bơm tên dài và số lớn (`--stress`), tự mở menu và hộp thoại ở màn hẹp. Tìm được G-51, G-52 mà ba bề rộng cố định không thấy. Chỉ chạy trên bản xem thử với dữ liệu giả, để ngoài repo. Kết quả phải lọc: mục "Gu" của họ là khẩu vị, không phải lỗi.
- Sửa xong, trước khi mở PR, giao cho agent độc lập tìm cách làm sai từng bản sửa trên bản gộp. Lần 15 tìm ra 8 chỗ đáng sửa mà test và kịch bản của người sửa đều bỏ sót, nhất là ở bản điện thoại và khi hai việc xảy ra sát nhau.
- Không theo luật I13 của skill đó. Luật này bỏ viền khi bấm Tab, trái với WCAG 2.4.7.
- Bề rộng 360, 768, 1440, thêm 1360 (cửa sổ mặc định) và 420 (nhỏ nhất) cho bản Windows. Sáng và tối.
- Chạy `public.save` thật trên Postgres nhúng (như trong `sim/`) để bắt lỗi máy chủ từ chối, bản xem thử không thấy được, ví dụ G-134, G-178.
- So hai nơi cùng tính một con số bằng 20.000 bộ dữ liệu ngẫu nhiên, ví dụ Lịch với Tải công việc: tìm được G-181, G-182 mà dữ liệu mẫu không có.
- Bấm đúp, chạm đúp: bấm hai cú vào cùng một điểm, cách nhau 110 đến 250ms, xem sau cú đầu điểm đó nằm trên nút nào. Đổi bố cục của một hàng nút thì phải làm lại phép này: G-236 sinh ra từ lần sửa CSS #197. Bấm đúp nút quay lại, nút mở hộp, nút làm hiện thêm nút khác hay bị sót. Đổi chiều cao cửa sổ nữa: chỗ cú thứ hai rơi vào phụ thuộc vị trí hộp, nên G-239 không lộ ra ở một cỡ mà lộ ở cỡ khác.
- Đo nút bằng toạ độ thì đừng để kịch bản tự cuộn tới nút: khung có `overflow: hidden` vẫn cuộn được bằng lệnh, nên nút bị cắt vẫn báo đạt. Kiểm phần tử nằm dưới con trỏ trước khi bấm, rồi xem cả ảnh.
- Câu báo lỗi có trong hộp chưa chắc đã thấy: sau khi bấm Lưu, dùng `elementFromPoint` ở giữa câu báo xem có bị khuất không. Tìm được G-301 mà kịch bản chỉ đọc chữ bỏ sót.
- Câu báo bị khuất phải đo cả ở cửa sổ thấp, như 1366x640 của laptop, không chỉ cửa sổ hẹp.
- Chưa thử được: ứng dụng Windows thật, iPhone, Android, trình đọc màn hình thật, máy ảnh quét mã QR, thông báo đẩy thật.

## Nhật ký

- 02/01/2027, lần 27: PR #299 đã gộp. Kiểm 17 màn hình. Sửa G-307 ở PR #300, ghi N-60. Chưa phát hành.
- 02/01/2027, lần 28: PR #300 đã gộp. Kiểm 19 màn hình, hết vòng 7, 62/62. Sửa G-308, G-309 ở PR #301. Chưa phát hành.
- 02/01/2027, lần 29: PR #301 đã gộp. Mở vòng 8, tái hiện các nghi ngờ cũ. Sửa G-310 đến G-314 ở PR #302. N-19 đã hết. Chưa phát hành.
- 02/01/2027, lần 30: PR #302 đã gộp. Quét chữ bị cắt, bị đè với nội dung dài ở mọi trang. Sửa G-315 đến G-318 ở PR #303. Chưa phát hành.
- 02/01/2027, lần 31: PR #303 đã gộp. Quét cửa sổ rộng vừa và cửa sổ nhỏ nhất, thử trang quản trị lúc máy chủ chậm. Sửa G-319 đến G-321 ở PR #304, ghi N-61. Chưa phát hành.
- 02/01/2027, lần 32: PR #304 đã gộp. Kiểm 20 màn hình cuối của vòng 8, đủ 62/62. Sửa G-322 ở PR #305. Chưa phát hành.
- 02/01/2027, lần 33: PR #305 đã gộp. Mở vòng 9 bằng các góc chưa từng thử. Sửa G-323 đến G-326 ở PR #306, ghi N-62, N-63. Chưa phát hành.
- 02/01/2027, lần 34: PR #306 đã gộp. Kiểm 36 màn hình với tương phản cao, giãn chữ, giữ phím Enter, laptop cảm ứng. Sửa G-327 ở PR #307, ghi N-64. Chưa phát hành.
- 02/01/2027, lần 35: kiểm 15 màn hình còn lại của vòng 9, đủ 62/62. Không có vấn đề mới. Ghi N-65. Chưa phát hành.
- 02/01/2027: chủ dự án cho phát hành. G-298 đến G-327 ra cùng bản 1.9.6.
