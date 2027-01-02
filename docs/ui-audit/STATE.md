# Theo dõi kiểm toán giao diện

Kiểm cuốn chiếu: mỗi lần chạy kiểm kỹ một số màn hình, sau nhiều lần phủ 100%. **Đọc file này trước mỗi lần chạy**, cập nhật khi xong. Không báo lại mục đã ghi, trừ khi nó xấu đi.

Liên quan: [`AUDIT.md`](../../AUDIT.md) là đợt kiểm giao diện một lần ở `e68a0a3`, mã lỗi U-xx. [`docs/audit/STATE.md`](../audit/STATE.md) theo dõi mã nguồn.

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

## Đã sửa

| Mã | Mức | Lỗi | Chỗ | Test | PR |
|---|---|---|---|---|---|
| G-01 | Cao | Bấm đúp là bỏ qua bước hỏi lại, vì nút đồng ý hiện ra đúng chỗ vừa bấm. Bấm đúp "Xoá" là xoá chuyến, bấm đúp "Đóng" là mất hết phần đang gõ, bấm đúp "Đăng xuất" trên bản web là phải quét lại mã QR. Nút hỏi lại dùng ở 9 chỗ, có cả "Gỡ hẳn bản web" | `ui.tsx`: `DeleteButton`, `Modal`. `menu.tsx`: `pick` | `ui.test.tsx`, "bấm đúp thì mới hỏi" | [#129](https://github.com/minhz99/Gantto/pull/129) |
| G-02 | Cao | Chấm công trên điện thoại: chạm đúp "Chấm cả ngày" thì nút đó biến mất, hàng dưới dồn lên, cú thứ hai ghi buổi sáng thành loại khác mà không báo. Sai ở 16 trên 48 vị trí chạm đã thử. Chạm đúp "Xoá" thì ghi lại cả ngày | `views/Punch.tsx`: `put` | `punch.test.tsx` | [#129](https://github.com/minhz99/Gantto/pull/129) |
| G-03 | Cao | Lịch chọn ngày bị hộp thoại che: Sửa mốc ở cửa sổ mặc định chỉ thấy hai tuần đầu, thẻ Mốc ở cửa sổ hẹp mất cột Chủ nhật và nút Tháng sau. Danh sách chọn người mất mấy dòng cuối | `ui.tsx`: `Drop` | `ui.test.tsx`, "lịch đứng ngay dưới ô ngày" | [#126](https://github.com/minhz99/Gantto/pull/126) |
| G-04 | Trung bình | Bấm lại một con số ở Tổng quan thì ra bộ lọc đổi lần trước: số ghi 2 mà mở ra 29 dự án | `views/Projects.tsx`, `kept.ts` | `states.test.tsx`, "mở lại từ một con số" | [#127](https://github.com/minhz99/Gantto/pull/127) |
| G-05 | Trung bình | Năm góc nhìn của Điều phối không tìm được khi gõ không dấu, trong khi trang Dự án thì được | `TripViews`, `ByPerson`, `ByProject`, `Load` | `states.test.tsx`, "gõ không dấu" | [#128](https://github.com/minhz99/Gantto/pull/128) |
| G-14 | Cao | Nối điện thoại: máy hỏi số thì con trỏ đang ở nút Đóng. Gõ số không ăn, bấm Enter là hộp thoại đóng và lần nối bị huỷ, phải quét lại | `views/Phones.tsx` | `submit.test.tsx`, "điện thoại xin vào" | [#132](https://github.com/minhz99/Gantto/pull/132) |
| G-06 | Trung bình | Gửi biểu mẫu mà máy chủ báo lỗi thì con trỏ rơi về đầu trang, vì nút gửi bị khoá trong lúc chờ. Bị ở đăng nhập, tài khoản, đổi mật khẩu và mọi chỗ dùng `useSubmit` | `views/Gate.tsx`: `useSubmit` | `submit.test.tsx`, "máy chủ báo lỗi" | [#132](https://github.com/minhz99/Gantto/pull/132) |
| G-12 | Trung bình, nâng từ Thấp | Cửa sổ hẹp thì nút tên người dùng nằm ngoài màn hình, trang không cuộn ngang được nên không tới được Cài đặt, Đăng xuất. Bị cả ở cỡ chữ thường: cửa sổ 420 đang có nút Cập nhật thì thừa ra 94px. Cỡ "Rất lớn" thừa 51px | `styles.css`, `.actions` | Đo 54 tổ hợp bằng trình duyệt | [#133](https://github.com/minhz99/Gantto/pull/133) |
| G-15 | Trung bình | Thêm tài khoản: chọn nhầm người rồi chọn lại thì Họ tên vẫn là người đầu, tài khoản và lời mời gửi đi ghi sai tên | `views/Accounts.tsx`: `AccountForm` | `accounts.test.tsx` | [#134](https://github.com/minhz99/Gantto/pull/134) |
| G-16 | Thấp | Ô "Báo trước" luôn viền đỏ dù nhập đúng, vì CSS bắt cả `aria-invalid="false"`. Ba câu báo lỗi dùng class `error` chưa có kiểu nên hiện như chữ thường | `styles.css`, `views/Reminder`, `Personal`, `Shot` | `styles.test.ts` | [#135](https://github.com/minhz99/Gantto/pull/135) |
| G-24 | Trung bình | Cài đặt công ty: bấm "Bỏ thay đổi" thì ô số công và ô các lựa chọn vẫn hiện số vừa bỏ, thanh lưu đã biến mất nên tưởng là đã lưu | `views/Settings.tsx` | `settingsview.test.tsx` | [#139](https://github.com/minhz99/Gantto/pull/139) |
| G-25 | Trung bình | "Số dự án tối đa": xoá 6, gõ 8 thì thành 18 và lưu luôn. Hai ô số ngày thành 09, 030 | `views/Settings.tsx` | `settingsview.test.tsx` | [#139](https://github.com/minhz99/Gantto/pull/139) |
| G-22 | Trung bình, nâng từ Thấp | Mất mạng lúc mở trang thì chỉ có câu báo, không có nút Thử lại. Bị ở Tài khoản, ba phần của Lưu trữ, hai phần của Sao lưu | `views/Gate.tsx`: `LoadError` | `loaderror.test.tsx` | [#140](https://github.com/minhz99/Gantto/pull/140) |
| G-19 | Thấp | Khách có nhiều dự án thì hộp Hồ sơ, dòng "Đang chuyển" và nút nộp giống hệt nhau, dễ nộp nhầm dự án | `views/Docs.tsx` | `docsview.test.tsx` | [#141](https://github.com/minhz99/Gantto/pull/141) |
| G-17 | Thấp | Thông báo ghi ngày kiểu "10:22 30-12", mọi chỗ khác là "30/12" | `dates.ts`: `dmTime` | `notices.test.ts` | [#142](https://github.com/minhz99/Gantto/pull/142) |
| G-29 | Trung bình, trước là N-04 | Bản web: mất mạng hoặc Supabase bận thì ba phần Hàm trên Supabase, Kết nối MCP, Thông báo đẩy đứng mãi ở "Đang kiểm tra", không báo lỗi, không có nút Thử lại, mất cả nút "Bật thông báo đẩy" | `views/Functions.tsx`: `useFunctions` | `retry.test.tsx`, "bản web" | [#143](https://github.com/minhz99/Gantto/pull/143) |
| G-30 | Trung bình | Đăng nhập cho kết nối MCP: mất mạng lúc mở là ngõ cụt. Trang chỉ có câu báo, còn tải lại thì mất yêu cầu, ra trang Tổng quan. Hộp Kết nối MCP cũng không có nút Thử lại | `views/ClaudeLogin.tsx`, `views/Claude.tsx` | `retry.test.tsx`, "đăng nhập MCP" | [#143](https://github.com/minhz99/Gantto/pull/143) |
| G-31 | Trung bình | Hàm MCP còn bản cũ hoặc chưa cài thì ba câu báo chỉ quản trị vào phần Kết nối MCP, bấm Cập nhật. Phần đó không có nút nào như vậy, việc cập nhật nằm ở phần Hàm trên Supabase | `views/ClaudeLogin.tsx`, `views/Claude.tsx`, `docs/mcp.md` | Trình duyệt, ba trường hợp | [#144](https://github.com/minhz99/Gantto/pull/144) |
| G-18 | Trung bình, nâng từ Thấp | Tên chỉ có dấu cách. Mốc trong Sửa dự án thì lưu luôn thành mốc không tên, dựng công ty mới thì cài luôn công ty không tên. Khách hàng, nhân sự, Thêm mốc thì bấm Lưu không có gì xảy ra | `ui.tsx`: `NOT_BLANK` | `forms.test.tsx`, "chỉ gõ dấu cách" | [#145](https://github.com/minhz99/Gantto/pull/145) |
| G-32 | Trung bình | Bản xem thử: bước cài công ty gửi email và mật khẩu người xem gõ vào tới một địa chỉ ngoài, dù ghi "không tạo gì thật". Gọi không được nên không bao giờ cài xong | `preview.ts`, `views/NewCompany.tsx` | `preview.test.ts` | [#146](https://github.com/minhz99/Gantto/pull/146) |
| G-41 | Trung bình | Tìm, Thông báo, lớp chụp ảnh, và hai hộp của bản web: ở giao diện sáng không thấy con trỏ bàn phím. Viền trắng dành cho thanh xanh lan vào các hộp mở từ đó, thành trắng trên trắng, tỉ lệ 1:1 | `styles.css`: `.top :focus-visible` | `styles.test.ts`, "viền con trỏ màu trắng" | [#147](https://github.com/minhz99/Gantto/pull/147) |
| G-37 | Trung bình | Chiếu TV, Lịch hai tuần: màn hình rộng 1280 mất 3 ngày cuối, 1366 mất 2 ngày. TV chỉ tự cuộn dọc nên không ai thấy được | `tv.css` | Đo ở 1280, 1366, 1536, 1920 | [#148](https://github.com/minhz99/Gantto/pull/148) |
| G-38 | Trung bình | Nhãn giai đoạn mờ ở Tiến độ kiểu Đầy đủ và trên TV: tương phản 4,07 đến 4,44, cần 4,5. Nhãn lấy màu chữ mờ của dòng chứa nó | `styles.css`: `.tag` | `styles.test.ts`, "nhãn có màu chữ riêng" | [#149](https://github.com/minhz99/Gantto/pull/149) |
| G-39 | Trung bình | Thông báo đẩy: phần nhận thông báo chưa tải xong thì bấm "Bật thông báo" là nút bị khoá mãi, không báo gì, phải tải lại trang | `notify.ts`: `worker` | `notifyview.test.tsx` | [#150](https://github.com/minhz99/Gantto/pull/150) |
| G-40 | Thấp | Chụp ảnh: bấm Tab quá hai nút thì con trỏ rơi vào các nút của trang đang bị che, Enter vẫn chạy, Escape không trả con trỏ về nút Chụp | `views/Shot.tsx`: `Picker` | `shotview.test.tsx` | [#151](https://github.com/minhz99/Gantto/pull/151) |
| G-47 | Trung bình | Ở giao diện sáng không thấy con trỏ bàn phím ở ba chỗ: thẻ nhắc việc trễ (1:1, #147 bỏ sót), thẻ của trang đang mở (1,11:1), thanh dưới của bản điện thoại (1:1). Chỗ thứ ba hỏng do chính #147, từ bản 1.8.24: `:not()` nâng độ ưu tiên nên đè mất viền xanh trong `web.css` | `styles.css`: `.top :focus-visible` | `styles.test.ts`, "viền con trỏ màu trắng" | [#153](https://github.com/minhz99/Gantto/pull/153) |
| G-48 | Trung bình | Con trỏ bàn phím nằm hẳn dưới đầu, chân hộp thoại, dòng tiêu đề và cột tên của bảng, thẻ nhắc, thanh dưới của bản điện thoại (WCAG 2.4.11) | `styles.css`: `scroll-padding`. `views/Reminder.tsx`: `DuePopup` | `reminderview.test.tsx`, và dò bằng trình duyệt | [#154](https://github.com/minhz99/Gantto/pull/154) |
| G-49 | Thấp | Con trỏ ở nút Lùi, Tiến và ô chấm công hàng đầu, hàng cuối bị khung cắt, chỉ còn một hai vạch | `styles.css`: `.period-at`. `attendance.css` | Trình duyệt | [#155](https://github.com/minhz99/Gantto/pull/155) |
| G-11 | Thấp | Bấm đúp "Lưu" ở Thêm chuyến: cú thứ hai trúng lịch bên dưới và mở thêm một biểu mẫu trống | `ui.tsx`: `Modal` | `ui.test.tsx`, "bấm đúp nút làm đóng hộp thoại" | [#156](https://github.com/minhz99/Gantto/pull/156) |
| G-43 | Thấp | Điều phối, Theo người: thẻ hiện khi rê chuột không tắt được bằng Escape (WCAG 1.4.13) | `views/Peek.tsx` | `peek.test.tsx` | [#157](https://github.com/minhz99/Gantto/pull/157) |
| G-53 | Trung bình, gồm cả G-26 | Mở lịch hoặc bảng màu rồi bấm Tab ra ngoài thì khung vẫn mở, che các ô con trỏ đang đứng (WCAG 2.4.11), và Escape đóng luôn cả biểu mẫu | `ui.tsx`: `useOutside`, `DateInput`, `ColorPick` | `ui.test.tsx`, "đi khỏi ô ngày hoặc ô màu" | [#158](https://github.com/minhz99/Gantto/pull/158) |
| G-51 | Trung bình | Tổng quan ở cửa sổ rộng 961 đến 1200px: cột Đang làm chỉ thấy 13 đến 57% tên khách hàng, hẹp nhất là "Nh…" | `track.css`: `.team-job` | Đo ở 11 bề rộng | [#159](https://github.com/minhz99/Gantto/pull/159) |
| G-52 | Trung bình | Thanh thời gian: tên tháng trong vùng đang chọn có tương phản 4,20:1 | `gantt.css`: `.tl-bar > span` | `styles.test.ts`, "tên tháng trên thanh thời gian" | [#160](https://github.com/minhz99/Gantto/pull/160) |
| G-54 | Trung bình | Tám câu báo hiện ra lúc đang điền biểu mẫu không có `role="alert"` nên trình đọc màn hình không đọc (WCAG 4.1.3) | `views/StepForm`, `AssignForm`, `ProjectForm`, `TripForm` | `alerts.test.ts` | [#161](https://github.com/minhz99/Gantto/pull/161) |
| G-55 | Thấp | Đặt mật khẩu mới, Đổi mật khẩu: con trỏ không đứng sẵn ở ô nào, khác với Đăng nhập | `views/Gate.tsx`: `PasswordForm` | `submit.test.tsx`, "đặt mật khẩu mới" | [#162](https://github.com/minhz99/Gantto/pull/162) |
| G-57 | Cao | Điều phối, Theo dự án: bấm vào ô có việc thì hộp báo "Chưa có việc nào trong ngày này". 10 trên 10 ô đã thử đều sai, trên điện thoại cũng vậy | `views/AssignForm.tsx` | `projectday.test.tsx` | [#164](https://github.com/minhz99/Gantto/pull/164) |
| G-58 | Cao | Ngày lễ lặp hằng năm: gõ Tết của năm sau thì kỳ nghỉ kéo từ năm nay sang, 31 ngày của tháng 12 thành ngày nghỉ ở Chấm công và Điều phối. Sửa qua kết nối MCP cũng bị | `settings.ts`: `holidayWith`. `views/Settings.tsx`, `mcp/company.ts` | `rules.test.ts`, `settingsview.test.tsx`, `mcp/company.test.ts` | [#165](https://github.com/minhz99/Gantto/pull/165) |
| G-59 | Cao | Đang gõ trong hộp thoại mà lùi trang (nút Back của điện thoại, nút bên của chuột, Alt + mũi tên trái) thì mất hết phần đang gõ, không hỏi. Hộp mở từ khung chung thì còn, nhưng trang phía sau bị đổi | `back.ts`: `keepPage` | `back.test.tsx` | [#166](https://github.com/minhz99/Gantto/pull/166) |
| G-60 | Cao | Hộp Cập nhật: đóng hộp lúc đang tải thì tải xong vẫn cài và mở lại phần mềm, mất phần đang gõ ở biểu mẫu khác | `views/Update.tsx`: `run` | `updateview.test.tsx` | [#167](https://github.com/minhz99/Gantto/pull/167) |
| G-61 | Cao | Phần mềm Windows: Supabase của công ty bị xoá hoặc đổi thì đứng mãi ở "Không kết nối được máy chủ", không sang được công ty khác, không tới được phần dựng lại từ file sao lưu | `views/Gate.tsx`: `OtherCompany` | `gateview.test.tsx` | [#168](https://github.com/minhz99/Gantto/pull/168) |
| G-62 | Cao | Khôi phục từ file sao lưu: bấm Huỷ hoặc Đóng lúc đang thay dữ liệu thì hộp đóng mà dữ liệu vẫn bị thay. Cùng nguyên nhân, nút rời đi không khoá lúc đang chạy: tạo khoá khôi phục, gỡ bản web, chuyển quyền, tạo tài khoản, quên mật khẩu, vào công ty bằng lời mời | `ui.tsx`: `Modal`, `DeleteButton`. `views/Backup.tsx`, `Accounts`, `RecoveryKey`, `WebSite`, `Recover`, `Start` | `backupview.test.tsx`, `accounts.test.tsx` | [#170](https://github.com/minhz99/Gantto/pull/170) |
| G-63 | Cao | Dựng công ty mới: đã chọn dự án Supabase rồi đổi mã của tài khoản khác thì bước 3 mất ô Nơi cất dữ liệu và Tên công ty, bấm Cài đặt báo nhầm là mã bị giới hạn quyền | `views/NewCompany.tsx` | `newcompanyview.test.tsx` | [#171](https://github.com/minhz99/Gantto/pull/171) |
| G-66 | Trung bình | Dựng công ty mới: lùi rồi đi tiếp thì ô Nhóm trên Supabase về nhóm đầu, dự án được tạo sai nhóm | `views/NewCompany.tsx` | `newcompanyview.test.tsx` | [#171](https://github.com/minhz99/Gantto/pull/171) |
| G-120 | Cao | Tiến độ: kéo mốc quá mép biểu đồ thì mốc biến mất, lượt kéo không kết thúc, và mốc của dự án khác được thả hoặc bấm vào ngay sau đó bị dời ngày mà không báo | `views/Gantt.tsx`: `marks`, `onUp` | `ganttview.test.tsx` | [#172](https://github.com/minhz99/Gantto/pull/172) |
| G-121 | Cao | Nút "Nộp hồ sơ" trong hộp thoại Hồ sơ và Khách hàng: danh sách Nộp thư mục, Nộp file nằm sau hộp thoại, không bấm được | `menu.tsx`: `MenuHost` | `docsview.test.tsx`, "từ trong hộp thoại" | [#173](https://github.com/minhz99/Gantto/pull/173) |
| G-122 | Cao | Sửa dự án, thẻ Khách hàng, "Số liệu cần xin": nút Thêm số liệu che hết nút xoá, bấm xoá thì lại thêm dòng | `styles.css`: `.product-list`, `.data-list` | Đo ở 360, 460, 768, 1440 | [#174](https://github.com/minhz99/Gantto/pull/174) |
| G-123 | Cao | Điện thoại: nối được rồi mà máy tính báo "Mã đã hết hạn", 14 trên 28 lần thử. Điện thoại rớt mạng ngay sau đó thì máy tính lại báo "Đã nối" | `views/Phones.tsx`: `Phones` | `phones.test.tsx` | [#175](https://github.com/minhz99/Gantto/pull/175) |
| G-148 | Thấp | Điện thoại: gỡ máy hỏng rồi gỡ lại được thì câu lỗi cũ vẫn còn | `views/Phones.tsx`: `drop` | `phones.test.tsx` | [#175](https://github.com/minhz99/Gantto/pull/175) |
| G-124 | Cao | Mất kết nối, bấm "Đổi công ty", có mạng lại rồi dán lời mời của người khác cùng công ty: vào thẳng bằng tài khoản người cũ, không hỏi mật khẩu | `views/Gate.tsx`: `leaveCompany`. `views/Start.tsx`: `enter`. `personal.ts`: `forgetSession` | `gateview.test.tsx` | [#176](https://github.com/minhz99/Gantto/pull/176) |
| G-129 | Trung bình | Đăng nhập: bấm "Đổi công ty" là thôi nối ngay, không hỏi. Ở màn hình mất kết nối thì có hỏi | `views/Gate.tsx`: `Login` | `gateview.test.tsx` | [#176](https://github.com/minhz99/Gantto/pull/176) |
| G-146 | Thấp | Đăng xuất lúc máy chủ chậm thì vẫn ở trong phần mềm tới 30 giây, không báo gì | `store.ts`: `logout` | `store.test.ts` | [#176](https://github.com/minhz99/Gantto/pull/176) |
| G-125 | Cao | Hồ sơ: nộp hỏng lúc đang ở trang khác thì dòng đang nộp biến mất, không báo gì | `transfer.ts`: `prepare` | `transfer.hub.test.ts`, `docsview.test.tsx` | [#178](https://github.com/minhz99/Gantto/pull/178) |
| G-140 | Trung bình | Hồ sơ: chọn nhiều file, một file hỏng thì các file sau bị bỏ, câu báo không nói file nào | `transfer.ts`: `submit`, `attach`. `zipper.ts`. `disk.ts`: `fileError` | `transfer.hub.test.ts` | [#178](https://github.com/minhz99/Gantto/pull/178) |
| G-126 | Trung bình | Đăng nhập, đặt mật khẩu, nối điện thoại xong mà bước tải dữ liệu hỏng hoặc chậm thì màn hình đứng im, không báo | `store.ts`: `enter`. `views/Gate.tsx`, `Start.tsx`, `Pair.tsx` | `store.test.ts`, "vừa đăng nhập xong" | [#179](https://github.com/minhz99/Gantto/pull/179) |
| G-127 | Trung bình | Điện thoại đang đăng nhập mà mở lại liên kết QR đã dùng thì kẹt ở "Mã đã hết hạn" | `views/Web.tsx`: `WebGate`. `views/Pair.tsx` | `webgate.test.tsx` | [#179](https://github.com/minhz99/Gantto/pull/179) |
| G-138 | Trung bình | Chấm công: đang lọc một bộ phận, "Điền ngày trống theo lịch" vẫn điền cho cả công ty | `attendance.ts`: `blanks`. `views/Attendance.tsx` | `forms.test.tsx`, "đang lọc bộ phận và thứ" | [#181](https://github.com/minhz99/Gantto/pull/181) |
| G-135 | Trung bình | Thêm dự án: chọn nhầm khách rồi đổi thì ngành nghề, địa chỉ, người liên hệ của khách trước lưu cho khách sau. Cùng loại G-15 | `views/ProjectForm.tsx`: `choose` | `forms.test.tsx`, "đổi khách hàng" | [#182](https://github.com/minhz99/Gantto/pull/182) |
| G-139 | Trung bình | Người đã nghỉ việc vẫn nhận thêm việc và chuyến, bị giao kèm khi giao cho người khác | `views/AssignForm.tsx`, `ByPerson.tsx`, `TripForm.tsx`, `actions.tsx`: `dayMenu`, `workMenu` | `forms.test.tsx`, "người đã nghỉ việc" | [#183](https://github.com/minhz99/Gantto/pull/183) |
| G-134 | Trung bình | "Tạo dự án giống thế này" từ Tiến độ: Hoàn tác và Xoá đều bị máy chủ từ chối, báo nhầm là người khác vừa sửa | `views/Gantt.tsx`: `onMenu`. `views/ByProject.tsx` | `ganttview.test.tsx`, "tạo dự án giống thế này" | [#184](https://github.com/minhz99/Gantto/pull/184) |
| G-128 | Trung bình | Bản web: đăng xuất khi chấm công còn chờ gửi mà không được báo. Bản Windows thì khoá nút | `views/Web.tsx`, `views/Pair.tsx` | `webgate.test.tsx`, "còn chờ gửi" | [#185](https://github.com/minhz99/Gantto/pull/185) |
| G-133 | Trung bình | Ô "Sau ngày ký" không xoá trống được, gõ 90 thành 690 và lưu được. Cùng loại G-25 | `views/StepForm.tsx` | `forms.test.tsx`, "sau ngày ký" | [#186](https://github.com/minhz99/Gantto/pull/186) |
| G-136 | Trung bình | Gõ ngày liền không dấu ở "Từ ngày" thì "Đến ngày" nhảy sang năm khác | `ui.tsx`: `DateInput` | "gõ liền không dấu" | [#186](https://github.com/minhz99/Gantto/pull/186) |
| G-144 | Trung bình | Ngày lễ hằng năm: gõ "Đến ngày" trước "Từ ngày" thì có thể lưu thành kỳ nghỉ gần cả năm | `settings.ts`: `holidayIn` | `rules.test.ts` | [#186](https://github.com/minhz99/Gantto/pull/186) |
| G-154 | Thấp | Mốc xong trễ: xoá từng chữ "Đến ngày" rồi gõ lại thì Ngày xong đổi ngầm theo | `views/StepForm.tsx` | "mốc đã xong trễ" | [#186](https://github.com/minhz99/Gantto/pull/186) |
| G-155 | Thấp | Thời hạn gõ sai rồi đặt "Sau ngày ký" thì ô vẫn giữ chữ sai, không lưu được | `ui.tsx`: `DateInput` | "đang có chữ gõ sai" | [#186](https://github.com/minhz99/Gantto/pull/186) |
| G-173 | Cao | Nâng cấp database xong mà mất câu trả lời thì "Thử lại" đòi mã truy cập Supabase, máy không có người ngồi cũng kẹt ở đó | `install.ts`: `selfSteps`. `views/Start.tsx` | `upgradeview.test.tsx` | [#187](https://github.com/minhz99/Gantto/pull/187) |
| G-175 | Trung bình | Màn hình khoá: máy chủ báo thử quá nhiều lần mà phần mềm ghi "Mật khẩu hiện tại không đúng" | `cloud.ts`: `refused` | `cloud.test.ts`, "hỏi lại mật khẩu" | [#188](https://github.com/minhz99/Gantto/pull/188) |
| G-176 | Trung bình | Đổi mật khẩu không thành mà mọi điện thoại vẫn bị ngắt, không báo | `cloud.ts`: `password` | `cloud.test.ts`, "đổi mật khẩu không thành" | [#188](https://github.com/minhz99/Gantto/pull/188) |
| G-177 | Trung bình | Đang đổi mật khẩu mà bấm Đóng hoặc sang thẻ khác thì không biết kết quả. Cùng loại G-62 | `views/Personal.tsx`, `views/Gate.tsx` | `submit.test.tsx`, "đang đổi mật khẩu" | [#188](https://github.com/minhz99/Gantto/pull/188) |
| G-178 | Cao | Cài đặt công ty: lưu xong gõ tiếp thì phần gõ thêm biến mất khi máy chủ trả lời. Postgres trả các khoá theo thứ tự khác nên biểu mẫu tưởng cài đặt vừa đổi | `views/Settings.tsx`, `draft.ts` | `settingsview.test.tsx`, "lưu xong gõ tiếp" | [#189](https://github.com/minhz99/Gantto/pull/189) |
| G-179 | Trung bình, trước là N-12 | Cài đặt công ty: máy chủ không nhận thì mất thay đổi của cả bốn phần | `draft.ts`, `store.ts`: `refusedHeard` | `settingsview.test.tsx`, "máy chủ không nhận" | [#189](https://github.com/minhz99/Gantto/pull/189) |
| G-180 | Trung bình | Cài đặt công ty: nơi khác lưu một mục không liên quan thì phần đang sửa mất, không báo | `changes.ts`: `carry` | `settingsview.test.tsx`, `changes.test.ts` | [#189](https://github.com/minhz99/Gantto/pull/189) |
| G-80 | Trung bình | Cài đặt công ty: bấm Hoàn tác ngay sau khi lưu thì mất phần đang gõ tiếp ở cả bốn thẻ. Hết nhờ sửa G-180 | `views/Settings.tsx` | `settingsview.test.tsx`, "gõ tiếp rồi bấm Hoàn tác" | [#189](https://github.com/minhz99/Gantto/pull/189) |
| G-181 | Trung bình | Chuyến gắn với mốc mà chưa chọn ai đi thì người phụ trách vẫn bị tính bận, bảng công ghi "Công tác" | `logic.ts`: `openSteps` | `trips.test.ts`, "chưa chọn ai đi" | [#190](https://github.com/minhz99/Gantto/pull/190) |
| G-182 | Trung bình | Dự án có hai mốc Khảo sát thì Lịch chỉ hiện một, Tải công việc đếm cả hai | `logic.ts`: `datedStep`. `trips.ts` | `trips.test.ts`, "hai mốc khảo sát" | [#190](https://github.com/minhz99/Gantto/pull/190) |
| G-183 | Trung bình | Sửa Nơi đến của một ngày khảo sát xếp tay thì cả mốc hiện lại thành chuyến thứ hai | `logic.ts`: `openSteps` | `trips.test.ts`, "sửa một ngày khảo sát" | [#190](https://github.com/minhz99/Gantto/pull/190) |
| G-217 | Cao | Sửa dự án mở từ Thông báo, thẻ nhắc: bấm Lưu là xoá mất phần người khác vừa sửa, không báo. Dự án bị xoá từ máy khác thì phần đang gõ mất theo | `views/Bell.tsx` | `bell.test.tsx` | [#193](https://github.com/minhz99/Gantto/pull/193) |
| G-218 | Cao | Bấm đúp mục có mũi tên trong menu là chọn luôn mục con: đổi giai đoạn, đổi người phụ trách, thêm việc. Bấm đúp ở Tìm, menu, thẻ nhắc thì cú thứ hai mở hộp khác. Cùng loại G-01, G-11 | `menu.tsx`: `pick`. `views/Finder.tsx`, `views/Reminder.tsx` | `ui.test.tsx`, "menu: bấm đúp" | [#194](https://github.com/minhz99/Gantto/pull/194) |
| G-219 | Trung bình | Sửa năm của "Từ ngày" trước rồi mới sửa ngày, tháng thì "Đến ngày" nhảy sang gần một năm sau và lưu được. Bị ở mốc và chuyến. Cùng loại G-136 | `ui.tsx`: `useEnd`. `views/StepForm.tsx`, `views/TripForm.tsx` | `forms.test.tsx`, "sửa năm của Từ ngày" | [#195](https://github.com/minhz99/Gantto/pull/195) |
| G-220 | Trung bình | Dự án có hai mốc Khảo sát: Thêm chuyến ghi tên mốc của sản phẩm này mà lưu lại dời mốc của sản phẩm kia | `trips.ts`: `freeSteps` | `trips.test.ts`, "tên mốc khi thêm chuyến" | [#196](https://github.com/minhz99/Gantto/pull/196) |
| G-221 | Trung bình | Chấm công trên điện thoại: từ 5 loại chấm công trở lên thì các nút bị bóp, chữ dính nhau | `punch.css` | Đo ở 360, 412, 768, 1440 | [#197](https://github.com/minhz99/Gantto/pull/197) |
| G-174 | Trung bình | Vừa chọn "Tự khóa khi không dùng" là bị khoá ngay, dù đang dùng máy | `views/Personal.tsx` | `lockview.test.tsx` | [#192](https://github.com/minhz99/Gantto/pull/192) |
| G-222 | Trung bình | Hai mốc khảo sát cùng ngày hiện thành một chuyến. Kéo, sửa hay xoá chuyến thì chỉ một mốc đổi, chuyến cũ vẫn còn và người đi bị tính bận hai đợt | `trips.ts`: `asOne`, `setDays` | `trips.test.ts`, "hai mốc khảo sát cùng ngày" | [#200](https://github.com/minhz99/Gantto/pull/200) |
| G-192 | Trung bình | Hai người cùng sửa một khách hàng thì mất phần người kia vừa sửa, không báo. Khách bị xoá từ máy khác thì lưu xong mất tên công ty | `views/Customers.tsx`: `CustomerForm` | `forms.test.tsx`, "sửa khách hàng: máy khác vừa đổi" | [#201](https://github.com/minhz99/Gantto/pull/201) |
| G-224 | Trung bình | Đặt mật khẩu lần đầu: bấm Đăng xuất lúc đang đổi thì mật khẩu vẫn đổi mà không báo, mật khẩu tạm hết dùng. Cùng loại G-177 | `views/Gate.tsx`: `FirstPassword` | `gateview.test.tsx`, "đặt mật khẩu lần đầu" | [#202](https://github.com/minhz99/Gantto/pull/202) |
| G-225 | Trung bình | Mật khẩu đã đổi mà rớt mạng ngay sau đó thì chỉ báo "Không kết nối được Supabase". Sót của G-176 | `cloud.ts`: `password` | `cloud.test.ts` | [#202](https://github.com/minhz99/Gantto/pull/202) |
| G-141 | Trung bình | Bấm "Cập nhật ngay" ở màn hình "Đang mở…" thì phần mềm tự cài và mở lại giữa lúc đang làm. Cùng loại G-60 | `views/Update.tsx`: `UpdateButton` | `updateview.test.tsx`, "bấm Cập nhật ngay lúc đang mở" | [#203](https://github.com/minhz99/Gantto/pull/203) |
| G-236 | Cao | Chấm công trên điện thoại: chạm đúp một loại công lúc buổi đó chưa chấm thì công vừa ghi bị xoá, hoặc thành loại khác nếu công ty có nhiều loại, không báo. Rộng 360 bị 9 trên 9 lần chạm. Cùng loại G-02, do #197 cho nút "Xoá" xuống dòng | `views/Punch.tsx`: `put` | `punch.test.tsx`, "chạm đúp một loại công lúc buổi đó còn trống" | [#205](https://github.com/minhz99/Gantto/pull/205) |
| G-237 | Trung bình | Menu mở gần đáy màn hình: bấm đúp "‹" để quay lại thì cú thứ hai chạy luôn một mục của danh sách gốc và ghi dữ liệu, không báo. Sót của G-218 | `menu.tsx`: `pick` và nút của `parts` | `ui.test.tsx`, "menu: bấm đúp nút quay lại" | [#207](https://github.com/minhz99/Gantto/pull/207) |
| G-238 | Trung bình | Mốc nhiều ngày: xoá trống "Từ ngày" để gõ lại thì ô tự điền "Đến ngày", gõ tiếp ra "29/12/202620/12/2026" và không lưu được | `views/StepForm.tsx`: `StepDates` | `forms.test.tsx`, "mốc nhiều ngày: xoá trống Từ ngày" | [#208](https://github.com/minhz99/Gantto/pull/208) |
| G-239 | Trung bình | Bấm đúp một chuyến thì cú thứ hai rơi vào biểu mẫu vừa mở, tự tick thêm người đi hoặc loại việc. Lịch ở 768 bị 9 trên 14 chuyến, ở 1360 x 900 bị 4 trên 14. Trên điện thoại, chạm đúp thì hộp đóng lại ngay | `ui.tsx`: `Modal` gọi `swallowSecond` cả lúc mở | `ui.test.tsx`, "bấm đúp thứ mở hộp thoại" | [#207](https://github.com/minhz99/Gantto/pull/207) |
| G-240 | Trung bình | Cài đặt công ty: đang lưu mà nơi khác lưu trước thì phần vừa sửa ẩn đi, không có thanh lưu, sửa thêm một ô là mất. Sót của G-179 | `draft.ts`: `useReturned`. `views/Settings.tsx`: `Form` | `settingsview.test.tsx`, "bản của nơi khác về trước" | [#209](https://github.com/minhz99/Gantto/pull/209) |
| G-137 | Trung bình | Người đã chấm Nghỉ vẫn ghi "Rảnh" khi thêm chuyến và vẫn đếm là còn trống. Lịch không tô đỏ trong khi Theo người báo trùng lịch | `logic.ts`: `restsOf`, `loadIn`. `trips.ts`: `busyWith`. `views/ByPerson.tsx`, `views/Team.tsx` | `trips.test.ts`, "người đã chấm nghỉ ở bảng công". `logic.test.ts`, "trừ ngày đã chấm nghỉ". `states.test.tsx`, "không được đếm là còn trống", "lịch tô đỏ người đã chấm nghỉ" | [#215](https://github.com/minhz99/Gantto/pull/215) |
| G-185 | Trung bình | Dựng công ty mới: mất câu trả lời lúc tạo dự án rồi cài lại thì có hai dự án Supabase | `install.ts`: `newProject`. `views/NewCompany.tsx` | `supabase/install.test.ts`, "mất câu trả lời lúc tạo dự án". `newcompanyview.test.tsx`, "các lần bấm Cài đặt nhớ chung" | [#218](https://github.com/minhz99/Gantto/pull/218) |
| G-186 | Trung bình | Dựng lại công ty từ file: mất mạng lúc tạo tài khoản nhân viên vẫn báo "Đã cài xong", không có nút thử lại | `revive.ts`: `inviteAgain`. `views/NewCompany.tsx`: `Invites` | `reviveview.test.tsx` | [#217](https://github.com/minhz99/Gantto/pull/217) |
| G-223 | Trung bình | Chuyến của mốc đã xong vẫn có nút Xoá. Xoá rồi lịch dựng lại chuyến đó, chuyến đã nhập còn mất người đi, nơi đến, thiết bị và bị thay bằng người phụ trách dự án | `trips.ts`: `staysOn`. `views/TripForm.tsx` | `forms.test.tsx`, "chuyến của mốc đã xong thì không có nút Xoá" | [#216](https://github.com/minhz99/Gantto/pull/216) |
| G-252 | Thấp | Tổng quan, Biểu đồ: bấm đúp "Năm" hoặc "Tháng" thì nhảy sang kỳ khác | `views/PeriodPicker.tsx` | `periodview.test.tsx`, "bấm đúp một đơn vị" | [#214](https://github.com/minhz99/Gantto/pull/214) |
| G-257 | Trung bình | Cài đặt công ty, thẻ Dự án: sửa tên vai trò, Nhắc việc, bảng Quyền hoặc thêm vai trò mà máy chủ từ chối lần lưu đó thì mọi phần sửa đều mất, thanh lưu không hiện lại. Do #209 gây ra | `views/Settings.tsx`: `Form` | `settingsview.test.tsx`, bốn test "máy chủ từ chối" | [#224](https://github.com/minhz99/Gantto/pull/224) |
| G-258 | Trung bình | Bấm Tiến hoặc Lùi liên tiếp tại chỗ thì bị đưa về kỳ hiện tại, ở mọi trang có cụm này: nút "Hiện tại" hiện thêm và nhãn đổi bề rộng làm nút trôi khỏi con trỏ. Điện thoại bị ở cả Bảng, Từng người và Tổng quan khi xoay ngang. Ở cửa sổ 420, nút Tiến còn bị che ở Tiến độ | `views/PeriodPicker.tsx`, `styles.css`, `gantt.css`, `web.css` | `periodview.test.tsx`, "rời kỳ hiện tại". `styles.test.ts`, "nhãn của khoảng thời gian" | [#214](https://github.com/minhz99/Gantto/pull/214) |
| G-259 | Trung bình | Hai người cùng đổi tên một khách hàng chưa có dòng riêng: người lưu sau đè tên người trước, không báo, sinh thêm một khách trống, chuyến mang tên khác dự án. Sót của G-192 | `views/Customers.tsx`: `CustomerForm`. `customers.ts`: `nowOf` | `forms.test.tsx`, "sửa khách hàng chỉ mới có tên trong dự án" | [#223](https://github.com/minhz99/Gantto/pull/223) |
| G-69 | Trung bình | Tải công việc xem theo Quý: tuần đầu đếm thiếu ngày khảo sát nằm trước ngày đầu quý | `views/Load.tsx` | `loadview.test.tsx`, "tuần đầu của Quý" | [#229](https://github.com/minhz99/Gantto/pull/229) |
| G-100 | Thấp | Con trỏ ở thanh thời gian thì Ctrl và dấu trừ, Alt và mũi tên bị nuốt, trang không thu nhỏ, không lùi | `views/TimeBar.tsx`: `key` | `ganttview.test.tsx`, "thanh thời gian: Alt và Ctrl" | [#232](https://github.com/minhz99/Gantto/pull/232) |
| G-187 | Trung bình | Cài đặt công ty: xoá hẳn được dòng mà nơi khác vừa dùng ở cả chín danh sách, công vừa chấm thành 0. Bộ cài đặt mẫu cũng làm mất loại việc riêng đang có trong lịch | `company.ts`: `keepUsed`. `views/Settings.tsx`: `save` | `settingsview.test.tsx`, "xoá … mà nơi khác vừa dùng tới" | [#227](https://github.com/minhz99/Gantto/pull/227) |
| G-279 | Trung bình | Cài đặt công ty: xoá một bộ phận tên dài mà vai trò của nó đang có trong dự án thì cả trang không lưu được, câu báo nói về vai trò không có trên màn hình | `company.ts`: `retired`, dùng ở `dropUnit` và `keepUsed` | `settingsview.test.tsx`, "xoá bộ phận tên dài" | [#227](https://github.com/minhz99/Gantto/pull/227) |
| G-266 | Trung bình | Bản web, Dự án, Bảng: chữ trong thẻ không xuống dòng nên đè sang ô bên. Chữ dài ở cột phải thì trang rộng hơn màn hình, thanh điều hướng bị đẩy khỏi khung nhìn | `web.css`: `.projects td` | `styles.test.ts`, "ô dự án trên điện thoại" | [#231](https://github.com/minhz99/Gantto/pull/231) |
| G-267 | Trung bình | Tiến độ: con trỏ ở một mốc mà bấm Alt+Trái để lùi trang, hoặc Ctrl, Shift kèm mũi tên thì mốc bị dời một ngày và lưu, không báo | `views/Gantt.tsx`: `onKey` | `ganttview.test.tsx`, "phím có Alt, Ctrl hoặc Shift" | [#232](https://github.com/minhz99/Gantto/pull/232) |
| G-274 | Trung bình | Đang mở Sửa dự án mà nơi khác thêm chữ vào cuối tên khách rồi bấm Lưu: tên chuyến bị thêm phần đó lần nữa. Nhân viên thì cả lần lưu bị từ chối, mất phần vừa gõ | `views/ProjectForm.tsx`: `save` | `forms.test.tsx`, "tên chuyến chỉ đổi theo lần đổi tên khách" | [#230](https://github.com/minhz99/Gantto/pull/230) |
| G-67 | Trung bình | Nhân viên vào công ty chưa có dữ liệu thì chỉ thấy "Chưa có dữ liệu", không có nút nào, không đăng xuất được | `views/Gate.tsx` | `gateview.test.tsx`, "công ty chưa có dữ liệu" | [#237](https://github.com/minhz99/Gantto/pull/237) |
| G-130 | Trung bình | Vào công ty: máy chủ bận hoặc Supabase tạm dừng thì báo "Mã công ty không còn dùng được" | `views/Start.tsx`: `Join` | `gateview.test.tsx`, "vào công ty, máy chủ trả" | [#237](https://github.com/minhz99/Gantto/pull/237) |
| G-131 | Trung bình | Đặt mật khẩu lần đầu: báo "Mật khẩu hiện tại không đúng" mà màn hình không có ô đó | `views/Gate.tsx`: `PasswordForm` | `gateview.test.tsx`, "mật khẩu tạm đang nhớ vừa bị cấp lại" | [#237](https://github.com/minhz99/Gantto/pull/237) |
| G-132 | Trung bình | Đăng nhập: dán lời mời của công ty khác thì báo "Email hoặc mật khẩu không đúng" | `views/Gate.tsx`: `Login` | `gateview.test.tsx`, "dán lời mời của công ty khác" | [#237](https://github.com/minhz99/Gantto/pull/237) |
| G-78 | Trung bình | Nhóm người xem: sửa nhóm có sẵn thì không lưu được vì một nhóm trống tự thêm bắt điền tên | `views/GroupsForm.tsx` | `forms.test.tsx`, "sửa nhóm có sẵn thì lưu được" | [#238](https://github.com/minhz99/Gantto/pull/238) |
| G-79 | Trung bình | Cài đặt công ty: bấm đúp "Lưu cài đặt" thì cú thứ hai trúng nút xoá của dòng nằm dưới. Cùng loại G-11 | `views/Settings.tsx`: `save` | `settingsview.test.tsx`, "bấm đúp Lưu cài đặt" | [#238](https://github.com/minhz99/Gantto/pull/238) |
| G-82 | Trung bình | Sửa tài khoản: "Cấp mật khẩu tạm mới" bỏ mất phần đang sửa mà màn hình hiện như đã đổi | `views/Accounts.tsx`: `AccountForm` | `accounts.test.tsx`, "cấp mật khẩu tạm lúc đang sửa dở" | [#238](https://github.com/minhz99/Gantto/pull/238) |
| G-75 | Trung bình | Để máy mở qua đêm thì Chấm công, Điều phối và Lịch trên điện thoại vẫn đứng ở ngày cũ, sang trang khác rồi về cũng vậy | `kept.ts`: `useKept` | `kept.test.tsx`, "để mở qua đêm" | [#239](https://github.com/minhz99/Gantto/pull/239) |
| G-268 | Trung bình | Tổng quan: đang lọc theo một người mà dự án cuối của người đó xong thì ô chọn ghi "Mọi người" nhưng danh sách và "5 tuần tới" vẫn lọc theo người cũ, thành trống. Chọn lại "Mọi người" không có tác dụng | `views/Work.tsx`, `views/Overview.tsx` | `kept.test.tsx`, "người đang lọc hết việc" | [#239](https://github.com/minhz99/Gantto/pull/239) |
| G-83 | Trung bình | Cài đặt công ty, cửa sổ rộng 621 đến 740: ô Tên của Loại chấm công không còn chỗ cho chữ, nút xoá lòi ra ngoài. Ô Tên của Ngày lễ còn cắt chữ tới bề rộng 840 | `styles.css` | `styles.test.ts`, "cửa sổ hẹp thì ô Tên" | [#242](https://github.com/minhz99/Gantto/pull/242) |
| G-191 | Trung bình | Loại mốc: cửa sổ rộng 621 đến 960 cắt mất chữ của ô Tên và ô Chấm công. Cùng gốc G-83 | `styles.css` | `styles.test.ts`, "cửa sổ hẹp thì ô Tên" | [#242](https://github.com/minhz99/Gantto/pull/242) |
| G-85 | Trung bình | Cửa sổ rộng 621 đến 1000: bảng màu của Loại mốc mở ra ngoài mép trái, mất tới 30 ô màu | `styles.css`: `.palette` | `styles.test.ts`, "cửa sổ hẹp thì ô Tên" | [#242](https://github.com/minhz99/Gantto/pull/242) |
| G-84 | Trung bình | Cài đặt công ty: con trỏ bàn phím nằm hẳn dưới thanh lưu (WCAG 2.4.11), sót khi sửa G-48 | `styles.css`: `scroll-padding-bottom` | `styles.test.ts`, "cửa sổ hẹp thì ô Tên" | [#242](https://github.com/minhz99/Gantto/pull/242) |
| G-71 | Trung bình | Tên tháng trên đầu biểu đồ đè lên nhau khi xem cả năm: 11 cặp ở cửa sổ 1360 | `timeline.ts`: `ticks` | `timeline.test.ts`, "xem cả năm" | [#242](https://github.com/minhz99/Gantto/pull/242) |
| G-74 | Trung bình | Chấm công, Theo người: cột Công tháng bị cột tên che chữ số đầu, 25 công đọc thành "5" | `ui.tsx`: `useNowShown` | `ui.test.tsx`, "dừng ở mép một cột" | [#242](https://github.com/minhz99/Gantto/pull/242) |
| G-86 | Trung bình | Chiếu TV, Lịch hai tuần: tên người bốn chữ tràn khỏi cột, đè lên ngày đầu | `tv.css` | Đo trên trình duyệt, chưa có test | [#242](https://github.com/minhz99/Gantto/pull/242) |
| G-64 | Trung bình | Cài vào dự án đã có quản trị thì báo "Đã cài xong, đăng nhập bằng email và mật khẩu bạn vừa đặt", nhưng tài khoản đó không được tạo | `install.ts`: `setUp` | `supabase/install.test.ts`, "cài mới từ đầu đến cuối" | [#243](https://github.com/minhz99/Gantto/pull/243) |
| G-65 | Trung bình | Dựng công ty mới: cài hỏng thì trang cuộn về đầu, câu báo ở cuối biểu mẫu nên không thấy | `views/NewCompany.tsx` | `newcompanyview.test.tsx`, "đổi mã Supabase" | [#243](https://github.com/minhz99/Gantto/pull/243) |
| G-68 | Trung bình | Dựng lại từ file: nút "Chép" lời mời của từng người nằm ngoài khung khi email dài hoặc cửa sổ hẹp | `views/NewCompany.tsx`: `Invites`, `setup.css` | Đo trên trình duyệt, chưa có test | [#243](https://github.com/minhz99/Gantto/pull/243) |
| G-89 | Trung bình | Bản web: nút "Đưa web lên" khoá mãi, không nói vì sao, khi khoá Cloudflare thiếu quyền hoặc mất mạng ở bước hỏi tên miền | `views/WebSite.tsx`: `SetUp` | `website.test.tsx`, "hỏi tên miền bị lỗi" | [#244](https://github.com/minhz99/Gantto/pull/244) |
| G-90 | Trung bình | Bản web: đổi nhanh tài khoản Cloudflare thì web lên một tài khoản, địa chỉ lưu lại là của tài khoản khác | `views/WebSite.tsx`: `pick` | `website.test.tsx`, "đổi nhanh tài khoản" | [#244](https://github.com/minhz99/Gantto/pull/244) |
| G-188 | Trung bình | Đổi khoá sang tài khoản Cloudflare khác thì địa chỉ web đổi mà không báo trước, trang cũ còn lại | `views/WebSite.tsx`: `SetUp` | `website.test.tsx`, "đổi khoá sang tài khoản khác" | [#244](https://github.com/minhz99/Gantto/pull/244) |
| G-189 | Trung bình | Đang đưa web lên mà sang trang khác thì hỏng không ai biết | `views/WebSite.tsx`: `useUpload` | `website.test.tsx`, "đổi khoá sang tài khoản khác" | [#244](https://github.com/minhz99/Gantto/pull/244) |
| G-142 | Trung bình | Tổng quan: biểu đồ chọn Tháng, Quý, Năm thì bấm vào số mở ra danh sách khác số | `views/Overview.tsx`, `views/Projects.tsx` | `states.test.tsx`, "biểu đồ theo quý" | [#245](https://github.com/minhz99/Gantto/pull/245) |
| G-143 | Trung bình | Trước là N-01. Nhân viên thấy "2 dự án có mốc trễ", bấm vào ra 3 | `views/Projects.tsx`: `fits` | `staffview.test.tsx`, "số dự án có mốc trễ" | [#245](https://github.com/minhz99/Gantto/pull/245) |
| G-76 | Trung bình | Nhân sự, vai nhân viên: số dự án và ngày đi của người khác đếm thiếu, có cả số 0 sai, mà không nói là thiếu | `views/People.tsx` | `staffview.test.tsx`, "số dự án và ngày đi" | [#245](https://github.com/minhz99/Gantto/pull/245) |
| G-72 | Trung bình | Dự án, Từng người: chọn giai đoạn Hoàn thành thì trang trắng, không giải thích | `views/Board.tsx` | `states.test.tsx`, "lọc dự án đã hoàn thành" | [#245](https://github.com/minhz99/Gantto/pull/245) |
| G-73 | Trung bình | Danh sách chuyến: "Xem cũ hơn" bấm bốn trên bảy lần không ra gì, vì mỗi lần chỉ lùi 180 ngày | `views/TripViews.tsx`: `TripList` | `states.test.tsx`, "Xem cũ hơn" | [#245](https://github.com/minhz99/Gantto/pull/245) |
| G-88 | Trung bình | Tự sao lưu: đã ngừng hoặc đổi thư mục mà dòng đỏ "Không tự lưu được bản sao" vẫn còn | `views/AutoBackup.tsx` | `autobackup.test.tsx`, "tự sao lưu hỏng" | [#246](https://github.com/minhz99/Gantto/pull/246) |
| G-190 | Trung bình | Mất mạng đúng lúc đặt khoá khôi phục: máy chủ đã nhận mà hộp Sao lưu vẫn ghi chưa có khoá | `views/Backup.tsx`: `Outside` | `backupview.test.tsx`, "mất câu trả lời" | [#246](https://github.com/minhz99/Gantto/pull/246) |
| G-226 | Trung bình | Hồ sơ đã tải mà file bị dời hoặc xoá: bấm "Mở thư mục" không có gì xảy ra, cũng không còn nút Tải về | `views/Docs.tsx`: `DocList`, `JobRow` | `docsview.test.tsx`, "bị dời hoặc xoá" | [#246](https://github.com/minhz99/Gantto/pull/246) |
| G-70 | Trung bình | Theo dự án, Tiến độ, Tổng quan: hai nút cùng tên "Hiện tại" làm hai việc khác nhau | `views/PeriodPicker.tsx` | `periodview.test.tsx`, "rời kỳ hiện tại" | [#250](https://github.com/minhz99/Gantto/pull/250) |
| G-77 | Trung bình | Nhân sự: đang lọc mà thêm người thì người mới không hiện, không có câu báo, bộ phận chọn sẵn không theo bộ lọc. Trang Dự án cũng vậy: đang lọc hoặc tìm mà thêm, sửa thì dự án biến mất | `views/People.tsx`, `views/Projects.tsx` | `filtered.test.tsx` | [#250](https://github.com/minhz99/Gantto/pull/250) |
| G-81 | Trung bình | Cài đặt công ty: xoá trắng tên rồi ngừng dùng dòng đó, hoặc ẩn phần đang có ô sai, thì không lưu được mà không biết sai ở đâu | `company.ts`: `filled` | `settingsview.test.tsx`, "xoá trắng tên" | [#250](https://github.com/minhz99/Gantto/pull/250) |
| G-87 | Trung bình | Máy chủ từ chối lưu lúc hộp thoại đang mở thì câu báo nằm mờ dưới hộp, không bấm được. Bị ở Khôi phục và Nhóm người xem | `ui.tsx`: `Toast` | `ui.test.tsx`, "thẻ báo nằm trong hộp thoại" | [#251](https://github.com/minhz99/Gantto/pull/251) |
| G-184 | Trung bình | Bật tự cập nhật hàm: rớt mạng lúc xét quyền thì báo nhầm mã có nhiều quyền hơn mức cần | `functions.ts`: `mayKeep` | `functions.test.ts`, "chỉ giữ mã quyền hẹp" | [#251](https://github.com/minhz99/Gantto/pull/251) |
| G-194 | Trung bình | Lưu ảnh chụp hỏng, chọn thư mục khác lâu hơn 20 giây thì thẻ báo tự tắt, không biết đã lưu chưa | `views/Shot.tsx` | `shotview.test.tsx`, "thẻ báo ảnh chụp không tự tắt" | [#251](https://github.com/minhz99/Gantto/pull/251) |
| G-282 | Thấp | Khoảng cách giữa các phần không theo một thang, 63 chỗ | các file `.css` | `styles.test.ts`, "khoảng cách giữa các phần" | [#249](https://github.com/minhz99/Gantto/pull/249) |
| G-283 | Thấp | Hồ sơ, Tài khoản: tên và dòng phụ cách xa nhau | `styles.css` | Xem ảnh, chưa có test | [#249](https://github.com/minhz99/Gantto/pull/249) |
| G-284 | Thấp | Gantto Admin: dải cảnh báo có nút chính thứ hai cạnh nút chính của trang | `views/AutoBackup.tsx`, `views/Storage.tsx` | Xem ảnh, chưa có test | [#249](https://github.com/minhz99/Gantto/pull/249) |
| G-285 | Thấp | Lưu trữ: các khung chỉ chiếm nửa trái màn hình | `storage.css` | Xem ảnh, chưa có test | [#249](https://github.com/minhz99/Gantto/pull/249) |
| G-286 | Thấp | Tên người dùng dính nút Chụp, tiêu đề hai khung cạnh nhau ở Tổng quan lệch hàng | `account.css`, `track.css` | Xem ảnh, chưa có test | [#249](https://github.com/minhz99/Gantto/pull/249) |
| G-46 | Thấp | Nhóm người xem: đặt được hai nhóm cùng tên, danh sách chọn hiện hai dòng khó phân biệt | `views/GroupsForm.tsx` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-95 | Thấp | Theo dự án: hai dự án cùng khách hiện giống hệt nhau, nút Thành viên cùng tên | `views/ByProject.tsx` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-96 | Thấp | Tải công việc: ngày lễ bị ghi là "cuối tuần" | `views/Load.tsx` | Chưa có test | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-97 | Thấp | Theo dự án: tìm không ra hoặc công ty chưa có dự án đều báo "Không có dự án nào trong khoảng này" | `views/ByProject.tsx` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-101 | Thấp | "Báo trước (ngày)" báo sai nhưng vẫn lưu số gõ dở: gõ 91 thì thành 9 | `views/Reminder.tsx` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-105 | Thấp | Loại chấm công: số công 11 qua được ô, lưu mới báo chung chung là không hợp lệ | `views/Settings.tsx`, `settings.ts` | `settingsview.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-106 | Thấp | Thông tin thêm kiểu Danh sách chọn, không có lựa chọn nào mà vẫn lưu được, thành ô gõ chữ | `views/Settings.tsx` | `settingsview.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-117 | Thấp | Ngày phát hành của bản cập nhật sai một ngày với bản ra từ 0 đến 7 giờ sáng | `views/Update.tsx` | Chưa có test | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-165 | Thấp | Phân công không ghi "Đã có việc" cho người bận khảo sát theo mốc | `views/AssignForm.tsx` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-166 | Thấp | Tick rồi bỏ tick "Chưa có ngày" thì mất ngày và "Kế hoạch chính thức" | `views/TripForm.tsx` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-167 | Thấp | "Khoảng trống công tác" bị tính là bận ở dòng Còn trống | `views/ByPerson.tsx` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-169 | Thấp | Người đã nghỉ việc còn dự án mà không tìm ra | `find.ts` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-204 | Thấp | Tổng quan "Cơ cấu lịch" và Sửa dự án "Số ngày trong lịch" bỏ sót khảo sát theo mốc | `views/Overview.tsx`, `views/ProjectForm.tsx`: chưa cộng `surveyWork` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-227 | Thấp | Ngày đang báo sai mà bấm "Đã xong ngày…" thì vẫn lưu và đóng, mất ngày vừa gõ | `views/StepForm.tsx`: nút gọi thẳng `save` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-228 | Thấp | Mốc đã xong mà chưa có ngày dự kiến: điền ngày dự kiến thì ngày xong đổi ngầm. Sót của G-154 | `views/StepForm.tsx`: `was` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-231 | Thấp | Quét chuột chọn nhiều hàng ở Chấm công thì chấm luôn cho người đã nghỉ việc. Cùng loại G-139 | `views/Attendance.tsx`: `useSweep` | Chưa có test | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-244 | Thấp | Ngày lễ cuối tháng 12 chọn "Hằng năm, âm lịch" thì nhảy về tháng 1 cùng năm, chọn lại "Một lần" vẫn giữ ngày sai | `settings.ts`: `holidayIn` lấy kỳ đầu tiên khi một năm có hai kỳ | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-271 | Thấp | Tổng quan, Cơ cấu lịch: chuyến Sự kiện bị đếm vào Hiện trường, trong khi bảng Hôm nay ghi đúng. Nên sửa chung với G-204 | `views/Overview.tsx`: `kindCounts` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-276 | Thấp | Số liệu cần xin nhận tên chỉ có dấu cách. Sót của G-18 | `views/DataList.tsx`: thiếu `NOT_BLANK` | `figures.test.tsx` | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-34 | Thấp | Bật thông báo đẩy: dán mã rồi bấm Huỷ, mở lại thì mã vẫn còn trong ô. Phần Hàm trên Supabase ngay phía trên thì xoá | `views/PushSetup.tsx` | `retry.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-42 | Thấp | Thông báo đẩy: Gửi thử hỏng rồi bấm Tắt thì câu báo cũ vẫn còn, kể cả khi đã tắt được. Hỏng cả hai thì hiện hai câu giống nhau | `views/Notify.tsx`: `Body` | `notifyview.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-111 | Thấp | Sao lưu: câu báo của lần trước còn lại cạnh câu mới | `views/Backup.tsx` | `backupview.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-113 | Thấp | Gỡ bản web hỏng thì hiện lỗi của lần đưa lên trước đó | `views/WebSite.tsx` | Chưa có test | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-114 | Thấp | Hàm trên Supabase, Thông báo đẩy: mã sai, bấm Huỷ rồi mở lại thì câu lỗi cũ vẫn còn | `views/Functions.tsx`, `views/PushSetup.tsx` | `retry.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-149 | Thấp | Đăng nhập: lỗi cũ của lời mời hiện lại trong lúc đang gửi | `views/Gate.tsx` | Chưa có test | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-202 | Thấp | Khôi phục: chọn file khác mà câu lỗi của file trước vẫn còn. Cùng loại G-111 | `views/Backup.tsx` | Chưa có test | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-211 | Thấp | Thông báo đẩy: đổi giờ mà chưa bấm Lưu, chữ "Đã lưu." vẫn còn đó | `views/Notify.tsx` | `notifyview.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-233 | Thấp | Điện thoại: mất mạng, bấm "Cho vào" rồi "Không phải tôi" thì hiện hai câu lỗi giống nhau. Cùng loại G-42 | `views/Phones.tsx`: `refuse` | `phones.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-234 | Thấp | Hồ sơ: mạng chậm, bấm Gỡ hai lần thì gỡ được rồi vẫn báo "Bạn không gỡ được file này", câu lỗi cũ không mất | `views/Docs.tsx`: `DocList.remove` | `docsview.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-245 | Thấp | "Sao lưu ngay" đã tạo xong bản sao mà lần tải lại danh sách hỏng thì báo mất mạng. Cùng kiểu G-198 | `views/Backup.tsx` | `backupview.test.tsx` | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-254 | Thấp | Hàm trên Supabase: "Cập nhật ngay" hỏng vì mã hết hạn, dán mã mới chạy được rồi mà câu lỗi cũ vẫn còn. Cùng loại G-114 | `views/Functions.tsx`: `now.error` | Chưa có test | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-255 | Thấp | Chuyển sang Gantto Admin: cài hỏng rồi máy có Gantto Admin thì nút đổi thành "Mở Gantto Admin" mà câu "Không cài được" vẫn còn | `views/ToAdmin.tsx` | Chưa có test | [#254](https://github.com/minhz99/Gantto/pull/254) |
| G-07 | Thấp | Tìm người không ra thì danh sách trống trơn, không nói gì | `views/PeoplePicker.tsx`: `Picker` | `small.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-21 | Thấp | Lẫn hai cách đặt dấu: "khóa" 13 chỗ, "khoá" 177 chỗ. Màn hình khoá ghi "Mở khóa", trang Tài khoản ghi "Đã khoá" | `views/Lock.tsx`, `views/Personal.tsx`, `personal.ts` | `lockview.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-102 | Thấp | Đổi mật khẩu xong mà câu lỗi mạng cũ của "Đăng xuất khỏi các máy khác" vẫn còn | `views/Personal.tsx` | Chưa có test | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-103 | Thấp | Khoá màn hình lúc đang ở lớp chụp ảnh thì phím Tab không đi được | `views/Shot.tsx` | Chưa có test | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-112 | Thấp | Tạo khoá khôi phục: dán 4 ký tự cuối có dấu cách hay gạch nối, hoặc gõ chữ O thay số 0, thì bị báo sai | `views/RecoveryKey.tsx` | Chưa có test | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-150 | Thấp | Chỉ gõ vào ô tìm người, chưa chọn ai, rồi Đóng thì vẫn hỏi "Chưa lưu thay đổi" | `ui.tsx`: `Modal`, `onInput` | `small.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-152 | Thấp | Mã công ty dính dấu chấm, phẩy, ngoặc kép hoặc `*` thì báo không thấy mã | `connection.ts` | `small.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-157 | Thấp | Mở lại danh sách chọn người thì chữ tìm cũ còn nguyên | `views/PeoplePicker.tsx`, `CustomerPicker.tsx` | `small.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-213 | Thấp | Bấm Ctrl+K lúc lớp chụp ảnh đang mở thì hộp Tìm hiện chồng lên, Tab không đi được | `views/Finder.tsx` | `small.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-235 | Thấp | Tìm nhanh: bôi đen chữ mà thả chuột ngoài hộp thì hộp đóng | `views/Finder.tsx`: `onClick` của `dialog` | `small.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-249 | Thấp | Mở quyền xem hàng loạt: đã tick nhiều dự án mà bấm Escape thì mất hết phần chọn, không hỏi lại | `views/OpenUp.tsx`: `Modal` chưa có `guard` | `small.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-250 | Thấp | Chụp ảnh: bấm đúp nút "Chụp" thì chụp luôn cả trang, không kịp chọn vùng. Cùng loại G-11 | `views/Shot.tsx` | `shotview.test.tsx` | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-251 | Thấp | Chụp ảnh: bấm đúp một khung thì cú thứ hai trúng trang bên dưới, mở Thêm chuyến hoặc Sửa chuyến. Cùng loại G-11 | `views/Shot.tsx`: `Picker` chưa gọi `swallowSecond` | Chưa có test | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-260 | Thấp | Cửa sổ từ 560px trở xuống: bấm đúp một thẻ trong Cài đặt cá nhân thì cú thứ hai đổi luôn một cài đặt hoặc đóng hộp. Cùng loại G-11 | `views/Personal.tsx`: gọi `swallowSecond` khi đổi thẻ | Chưa có test | [#255](https://github.com/minhz99/Gantto/pull/255) |
| G-23 | Thấp | Ô gõ số nối điện thoại định rộng 6 chữ nhưng kéo hết bề ngang, vì `styles.css` nạp sau đè `width` | `account.css`, `.pair-type input` | Chưa đo lại, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-45 | Thấp | Chiếu TV: nút "Thoát chiếu" mờ 35% khi chưa rê chuột, không đạt tương phản chữ. Rê chuột hoặc Tab tới thì rõ | `tv.css`: `.tv .actions` | Chưa đo lại, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-56 | Thấp | Cửa sổ rộng khoảng 521 đến 560px: chữ "Thông báo" và "Hoàn tác" trên thanh trên cùng gãy thành hai dòng | `styles.css`, `.actions` | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-91 | Thấp | Câu báo có địa chỉ dài tràn khỏi khung, ở 420 cả trang cuộn ngang | `styles.css`: `.warn` | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-99 | Thấp | Danh sách chuyến ở cửa sổ 660 đến 700: ngày gãy giữa số năm | `trips.css` | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-160 | Thấp | Tiến độ: viền con trỏ ở mốc bị khung dòng cắt mất một cạnh | `gantt.css`: `.pg-step`, `.pg-due` | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-172 | Thấp | Hộp thoại tên dài ở cửa sổ hẹp: nút "Đóng" bị bóp, chữ cách mép 1px | `styles.css`: `dialog header` | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-261 | Thấp | Khách hàng: dự án đã có file hồ sơ thì ở cửa sổ hẹp cột Hồ sơ còn 119px, mỗi dòng cao khoảng 260px | `customers.css`: `.history` | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-272 | Thấp | Tổng quan, Hôm nay: chuyến có hai loại việc thì nhãn vượt cột 28 đến 75px ở bề rộng tới 420, tên khách ngắn thì chạm cả số dự án | `track.css`: `.team-job`. `styles.css`: `.tag` | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-281 | Thấp | Bản web, Dự án: chữ trên bốn nút góc nhìn đè nhau khi tăng cỡ chữ, tới 26px ở bề rộng 320, 12px ở 360. Cỡ 100 không bị | Khối `.seg` trên điện thoại | Đo trên trình duyệt, chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-156 | Thấp | Thêm mốc, Thêm sản phẩm, Thêm số liệu xong thì con trỏ ở lại nút, gõ tiếp là thêm dòng trống | `views/ProjectForm.tsx`, `views/DataList.tsx` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-163 | Thấp | Dự án bị người khác xoá lúc hộp đang mở: câu báo vẫn bảo đóng rồi mở lại | `ui.tsx`: `Clash` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-164 | Thấp | Mở ô của dự án rồi bấm "Thêm chuyến" thì mất dự án | `views/AssignForm.tsx` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-205 | Thấp | Thả chuyến chỉ có tháng vào "Kế hoạch chính thức" thì lưu xong vẫn ở "Dự kiến" | `views/TripViews.tsx` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-210 | Thấp | "Thêm cả nhóm" thêm người xem mà không cho thấy, nhóm rỗng cũng không có phản hồi | `views/ProjectForm.tsx` | `rights.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-215 | Thấp | Thêm được người trùng tên y hệt, dễ gắn nhầm tài khoản, không nhắc | `views/People.tsx` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-216 | Thấp | Sửa họ tên thì "Tên gọi trên lịch" do phần mềm tự đặt vẫn là tên cũ | `views/People.tsx` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-229 | Thấp | Mốc một ngày: sửa "Đến ngày" để kéo dài thì "Từ ngày" cũng đổi theo | `views/StepForm.tsx`: mốc một ngày không lưu `from` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-230 | Thấp | Ngày khảo sát bị điền "Chấm công" thay vì "Công tác" khi ngày đó có chuyến khảo sát gắn với mốc khác | `logic.ts`: `surveyWork`, biến `have` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-246 | Thấp | Công ty còn dùng ngày lễ mặc định, hai nơi cùng thêm ngày lễ thì mất ngày lễ của nơi lưu sau. Có câu báo xem lại | `changes.ts`: `carry`, gốc là `undefined` nên không ghép theo mã | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-247 | Thấp | Thêm chuyến: dự án có hai mốc Khảo sát, mốc đứng trước đã có ngày thì không tự gắn mốc còn trống. Có từ trước #196 | `trips.ts`: `freeSteps` gộp mốc trùng khoá trước khi xét `open` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-262 | Thấp | Dự án bị xoá lúc hộp Sửa mốc đang mở thì các ô bị khoá, nút Lưu biến mất, không nói vì sao | `views/StepForm.tsx`: không còn dự án thì chưa hiện `Clash` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-265 | Thấp | Hộp xem khách hàng đang mở mà máy khác đổi tên khách đó thì ghi "Chưa có dự án" tới khi mở lại | `views/Customers.tsx`: hộp xem vẫn tìm theo tên cũ | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-269 | Thấp | Đang kéo một chuyến mà máy khác sửa chuyến đó thì lúc thả, bản cũ ghi đè, phần người kia vừa sửa mất, không báo. Bị cả ba nơi: Danh sách, Lịch, Theo người | `views/TripViews.tsx`, `views/ByPerson.tsx`: dùng bản chụp lúc nhấc lên | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-270 | Thấp | Phân công: dự án đang chọn bị xoá lúc hộp đang mở thì ô ghi "Chọn dự án" nhưng vẫn bấm được, máy chủ từ chối và phần vừa chọn mất. Cùng loại G-163, G-262 | `views/AssignForm.tsx`: `noProject` | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-277 | Thấp | Nhân viên đang gõ Người liên hệ mà bị rút quyền sửa ô đó thì cả lần lưu bị từ chối, hộp đã đóng, mất luôn phần Ghi chú vẫn được phép sửa | `views/ProjectForm.tsx`: `save` chỉ lọc tên khách và người hỗ trợ theo quyền | `rights.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-280 | Thấp | Cài đặt công ty: đổi kiểu một mục rồi đổi lại, hoặc ngừng dùng một mốc rồi Dùng lại, thì báo "Đã lưu cài đặt" nhưng thanh lưu còn mãi | `views/Settings.tsx`: biểu mẫu ghi `options` hoặc `off` là `undefined`, `same()` coi là khác | `live.test.tsx` | [#259](https://github.com/minhz99/Gantto/pull/259) |
| G-36 | Thấp | Nâng cấp cơ sở dữ liệu: lần đầu mất mạng, sau đó dán mã sai thì hiện hai câu báo lỗi cùng lúc, câu mất mạng đã cũ | `views/Start.tsx` | `upgradeview.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-108 | Thấp | Kéo xếp thứ tự nhanh quá đầu hoặc cuối danh sách thì dừng sai chỗ | `views/Rows.tsx` | `tell.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-110 | Thấp | Thêm, sửa tài khoản, chuyển quyền: con trỏ đứng ở nút Đóng. Cùng loại G-55 | `views/Accounts.tsx` | `accounts.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-115 | Thấp | Bản điện thoại: cho phép thông báo trong cài đặt rồi quay lại thì hộp vẫn ghi đã chặn | `views/Notify.tsx` | `notifyview.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-116 | Thấp | Bản điện thoại: không đọc được lựa chọn cũ thì coi như chưa bật, bấm Bật là ghi đè giờ đã chọn | `views/Notify.tsx` | `notifyview.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-118 | Thấp | Lưu trữ: chọn gói Pro thì ô về "Miễn phí" cho tới khi lưu xong, không báo đang lưu | `views/Storage.tsx` | `remote.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-151 | Thấp | Bấm lại nút tên thì menu mở lại chứ không tắt. Nút không có `aria-expanded` | `menu.tsx` | `tell.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-159 | Thấp | Xem dự án: Thời hạn và mốc không ghi năm, dự án ký 2023 ghi "15/01". Gần N-07 | `views/ProjectFacts.tsx` | `tell.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-161 | Thấp | Tiến độ: kéo hạn về trước ngày ký thì thả ra nhảy về chỗ khác, không nói vì sao | `actions.tsx`: `shiftStep` | `tell.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-170 | Thấp | Thẻ nhắc giữ danh sách cũ sau khi đã đánh dấu xong | `views/Bell.tsx` | `remote.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-171 | Thấp | Số trên chuông sai khi thông báo về lúc hộp đang mở | `views/Bell.tsx` | `remote.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-195 | Thấp | Dán nhầm chữ tiếng Việt vào ô mã truy cập thì báo mất mạng | `external.ts`, `install.ts` | `tell.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-196 | Thấp | Xoá mã lúc đang "Đổi mã" thì mã mới vẫn được lưu | `views/Functions.tsx` | `remote.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-197 | Thấp | Cài hàm hỏng ở hàm thứ hai thì bảng vẫn ghi hàm thứ nhất "Còn bản cũ" | `views/Functions.tsx` | `remote.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-198 | Thấp | Ngắt kết nối MCP xong mà lần đếm lại hỏng thì báo mất mạng và vẫn ghi còn kết nối | `views/Claude.tsx` | `remote.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-203 | Thấp | File sao lưu bị ghi đè sau khi chọn thì báo bằng tiếng Anh | `views/Backup.tsx` | `backupview.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-207 | Thấp | Thẻ rê chuột giữ nội dung cũ khi chuyến vừa được máy khác sửa | `views/Peek.tsx` | `peek.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-208 | Thấp | Bấm "Đưa cài đặt về mặc định" lần thứ hai thì nút hỏi lại vẫn đứng đó | `views/Personal.tsx` | `remote.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-212 | Thấp | Trình duyệt không đăng ký được thông báo thì hiện câu tiếng Anh | `notify.ts` | `notifyview.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-214 | Thấp | Nút "Chép lại" vẫn hỏng thì không có phản hồi, bấm rồi Đóng ngay thì thẻ hiện lại | `views/Shot.tsx` | `shotview.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-232 | Thấp | Công ty tắt quyền tự chấm công thì trang Chấm công trên điện thoại chỉ còn bảng tháng, không nói vì sao | `views/Punch.tsx` | `punch.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-256 | Thấp | "Bắt đầu trống" không được nhớ: mở lại phần mềm khi chưa có người hay dự án thì hỏi lại từ đầu | `views/Gate.tsx`: `started` chỉ nằm trong bộ nhớ | `gateview.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-263 | Thấp | Theo dự án: "Chép sang", "Chép cả nhóm sang" ngày đã có đúng việc đó thì không thêm gì và không báo | `actions.tsx`: `addWork` | `tell.test.tsx` | [#260](https://github.com/minhz99/Gantto/pull/260) |
| G-35 | Thấp | Dự án, Khách hàng: mọi nút "Sửa tên" đọc lên giống hệt nhau, trình đọc màn hình không biết của khách nào. Nút "Xoá" ở Nhóm người xem cũng vậy | `views/Customers.tsx`, `views/GroupsForm.tsx` | Chưa có test | [#253](https://github.com/minhz99/Gantto/pull/253) |
| G-44 | Thấp | Chiếu TV: vẫn cuộn mượt khi máy đặt giảm chuyển động. Đồng hồ nằm trong vùng `role="status"` nên mỗi phút đổi chữ một lần, trình đọc màn hình có thể đọc lại | `views/Tv.tsx` | Chưa có test | [#256](https://github.com/minhz99/Gantto/pull/256) |
| G-98 | Thấp | Khách hàng: đổi tên xong thì dòng đang mở tự đóng, con trỏ về đầu trang | `views/Customers.tsx` | `live.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-104 | Thấp | Loại hình dự án thêm lại đúng tên đã ngừng dùng: câu báo không nói tên đang nằm trong "Dùng lại" | `settings.ts`, `company.ts`: `twice` | `settingsview.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-107 | Thấp | Vai trò mới: đổi Bộ phận bằng phím mũi tên thì mất con trỏ, phím sau không ăn | `company.ts`: đổi `key` khi đang gõ | `settingsview.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-109 | Thấp | Hai ngày lễ cùng tên vẫn lưu được. Phần hai loại công cùng ký hiệu đã sửa ở #253 | `company.ts`: `twice` | `settingsview.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-241 | Thấp | Cài đặt công ty: lưu hai lần liền lúc mạng chậm, lần đầu bị từ chối thì phần của lần đầu mất. Cùng gốc G-240 | `draft.ts`: `sent` chỉ nhớ lần lưu cuối | `settingsview.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-242 | Thấp | Cài đặt công ty: đang gõ mà bấm Ctrl+S, hoặc nơi khác vừa lưu, thì con trỏ rời ô và chữ gõ tiếp bị mất. Gần G-08 | `views/Settings.tsx`: `key` của `Form` theo nội dung cài đặt | `settingsview.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-243 | Thấp | Cài đặt công ty: câu "Nơi khác vừa lưu cài đặt…" mất khi nơi khác lưu thêm lần nữa, dù chưa ai xem lại | `views/Settings.tsx`: `error` lấy từ `start.clash` | `settingsview.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-275 | Thấp | Chọn một khách trong Thêm, Sửa dự án, trước khi Lưu thì nơi khác đổi tên khách đó: dự án mang tên cũ, sinh thêm một khách tên cũ, không báo. Cùng họ G-192, G-259 | `views/ProjectForm.tsx`: `save`. Khách chưa có dòng riêng thì phải nhớ thêm các dự án của khách lúc chọn | `live.test.tsx` | [#264](https://github.com/minhz99/Gantto/pull/264) |
| G-10 | Thấp | Thẻ Mốc ở cửa sổ rộng 420: bảng màu của dòng cuối bị hàng nút che. Nên chuyển sang `Drop` như lịch | `ui.tsx`: `ColorPick` | Ảnh [G-10](anh/G-10.jpg) | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-145 | Thấp | Menu đang mở mà lùi trang thì trang phía sau đổi luôn | `menu.tsx`: chưa dùng `keepPage` | `back.test.tsx` | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-153 | Thấp | Đang hỏi "Đổi công ty" mà biết ra Supabase tạm dừng thì câu hỏi tự mất | `views/Gate.tsx` | `gateview.test.tsx` | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-168 | Thấp | Tìm lại đúng người vừa mở thì không có gì xảy ra | `views/Finder.tsx` | `small.test.tsx` | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-199 | Thấp | Lùi trang lúc đang khoá thì hộp Sao lưu nằm phía sau bị đóng | `back.ts`, `App.tsx`: thứ tự của `Lock` | `back.test.tsx` | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-200 | Thấp | Đăng xuất lúc đang nâng cấp bằng mã thì chữ đang gõ ở Đăng nhập bị xoá | `views/Start.tsx` | `upgradeview.test.tsx` | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-201 | Thấp | Mất câu trả lời khi tạo tài khoản, bấm lại thì báo email đã có tài khoản | `views/Accounts.tsx` | `accounts.test.tsx` | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-209 | Thấp | "Về mặc định" tắt "Mở cùng Windows", trong khi Gantto tự bật mục này ở lần đầu | `views/Personal.tsx`, `desktop.ts` | Chưa có test | [#265](https://github.com/minhz99/Gantto/pull/265) |
| G-92 | Thấp | Dựng công ty mới: mã hết hạn ở bước 3 thì câu báo bảo dán lại nhưng không có ô dán | `install.ts` | `newcompanyview.test.tsx` | [#268](https://github.com/minhz99/Gantto/pull/268) |
| G-278 | Thấp | Cài đặt công ty: dòng được giữ lại vì nơi khác vừa dùng thì mất phần gắn kèm. Vai trò được giữ thì mốc giao riêng cho vai trò đó không gắn lại. Bộ phận được giữ thì vai trò của nó vẫn mất, với Kinh doanh thì phần Kinh doanh phụ trách cũng tắt. Có từ trước G-187 | `company.ts`: `dropRole`, `dropUnit` gỡ liên kết lúc bấm ✕, `keepUsed` chỉ thêm lại dòng | `settings.test.ts` | [#268](https://github.com/minhz99/Gantto/pull/268) |
| G-09 | Thấp | Biểu đồ Tiến độ vẽ lần đầu theo bề rộng 900 rồi mới giãn ra, thấy nháy một nhịp lúc mở. CLS 0,68 ở cửa sổ 1360 | `views/TimeBar.tsx`: `useWidth` | Đo trước và sau trên Edge | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-20 | Thấp | Tên dài không có dấu cách: ở cửa sổ 768 cột Hồ sơ co còn một chữ mỗi dòng, tên máy đè lên nút Gỡ, tên ở Từng người, Theo dự án, Mở quyền xem tràn sang bên cạnh. Tên 80 chữ viết liền làm Tổng quan tràn ngang ở mọi bề rộng | `docs.css`, `views/Phones.tsx` | Đo trước và sau trên Edge | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-27 | Thấp | Cài đặt công ty ở cửa sổ từ 620px trở xuống: ẩn tên cột mà các ô không có tên riêng, chỉ thấy "X", "1", "0,5" | `styles.css`, `.own-steps > li.heads` | Ảnh [G-27](anh/G-27.jpg) | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-28 | Thấp | Cửa sổ nhỏ nhất với cỡ chữ Lớn: ô ngày lễ mất chữ số cuối của năm, 14/14 ô. Ở Lưu trữ, chữ của ô "Tự chuyển lịch sử" rơi xuống dưới ô đánh dấu | `styles.css`, `storage.css` | Đo trước và sau trên Edge | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-50 | Thấp | Dự án, Bảng: bảng đang cuộn ngang mà đi lùi bằng Shift+Tab thì nút xếp thứ tự "Giai đoạn" nằm dưới cột Công ty. `scroll-padding` không ăn với nút nằm trong dòng tiêu đề dính | `track.css`, `.projects` | `styles.test.ts` | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-119 | Thấp | Cửa sổ nhỏ nhất với cỡ chữ Lớn: bảng "Việc chạy nền" và bảng của hộp Khôi phục rộng hơn khung. Cùng điều kiện với G-28 | `storage.css`, `views/Backup.tsx` | Đo trước và sau trên Edge, trừ hộp Khôi phục | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-158 | Thấp | Thẻ Mốc: nút "Thêm mốc" trong sản phẩm dính sát dòng cuối | `views/ProjectForm.tsx` | Đo trước và sau trên Edge | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-162 | Thấp | Tiến độ trên màn cảm ứng rộng: vuốt dọc bắt đầu trên mốc thì trang không cuộn mà mốc đổi ngày | `gantt.css`: `touch-action` | Đo trước và sau trên Edge | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-206 | Thấp | Chụm hai ngón trên thanh thời gian thì khung nhảy vài tháng, không co giãn | `views/TimeBar.tsx` | `ganttview.test.tsx` | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-248 | Thấp | Chiếu TV, Lịch hai tuần ở 1366: thẻ hai dòng lộ nét của dòng thứ ba ở mép dưới | `schedule.css`: `.runs .chip` | Ảnh [G-248](anh/G-248.jpg) | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-253 | Thấp | Cửa sổ hẹp, chụp "Cả trang" ở Lịch thì cuối ảnh thừa một dải trống | `shot.ts`: `whole` đo chiều cao lúc trang còn hẹp | Đo trước và sau trên Edge | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-264 | Thấp | Điện thoại: trang đang cuộn mà bấm Tiến liên tiếp tới kỳ ít dự án thì trang ngắn lại, cả cụm Lùi, Tiến dịch khỏi ngón tay. Ở Bảng cú kế tiếp trúng Hiện tại, ở Tiến độ trúng thẻ Khách hàng. Sót của G-258 | `web.css`, `gantt.css`: cụm nằm trên danh sách, danh sách ngắn lại thì trình duyệt kéo trang về đầu | `periodview.test.tsx` | [#269](https://github.com/minhz99/Gantto/pull/269) |
| G-08 | Thấp | Nút vừa bấm biến mất thì `document.activeElement` là `body`, trình đọc màn hình mất chỗ. Ở lần 6 đã thử: nút biến mất tại chỗ thì bấm Tab vẫn đi tiếp từ đó, chỉ khi hộp thoại đóng luôn mới về đầu trang. Các chỗ: "Chấm cả ngày" trên điện thoại, xoá xong một chuyến, tạo xong tài khoản, gỡ điện thoại, "Tải về" và gỡ hồ sơ, "Xoá lọc" ở Nhân sự, "Đổi mật khẩu" và "Về mặc định" trong Cài đặt, "Lưu cài đặt" và "Bỏ thay đổi" ở Cài đặt công ty, các bước ở Bản web, "Cập nhật ngay", các bước dựng công ty và quên mật khẩu, xoá và gộp khách hàng, "Ngắt mọi kết nối MCP", "Lưu file" và "Đóng" sau khi chụp ảnh, "Tắt" thông báo đẩy, mở quyền xem cho mọi dự án, "Thoát chiếu", "Thử lại" ở Kết nối MCP và Thông báo đẩy, xoá ngày lễ cuối cùng | `views/Punch`, `TripForm`, `Accounts`, `Phones`, `Docs`, `People`, `Personal`, `NewCompany`, `Recover`, `Customers`, `Claude`, `Shot`, `Notify`, `OpenUp`, `Tv` | `foothold.test.ts` | [#273](https://github.com/minhz99/Gantto/pull/273) |
| G-13 | Thấp | Ô "Giờ báo hằng ngày" hiện theo định dạng của Windows, máy tiếng Anh ra "08:00 AM". Câu báo ở ô bỏ trống đã sửa ở #268 | `views/Reminder.tsx` | `reminderview.test.tsx` | [#273](https://github.com/minhz99/Gantto/pull/273) |
| G-93 | Thấp | Mở phần mềm lúc mất mạng thì đứng ở "Đang mở…" 7 đến 25 giây. Windows báo không có mạng thì nay báo ngay, xem #268. Có mạng mà không tới được máy chủ thì vẫn chờ. Phần nhân viên thấy nút "Mở trang Supabase" sửa ở #265 | `views/Gate.tsx` | `store.test.ts` | [#272](https://github.com/minhz99/Gantto/pull/272) |
| G-94 | Thấp | Dựng công ty mới: tải lại trang giữa lúc cài rồi cài lại thì ra hai dự án cùng tên | `views/NewCompany.tsx` | `newcompanyview.test.tsx` | [#272](https://github.com/minhz99/Gantto/pull/272) |
| G-273 | Thấp | Tổng quan, 5 tuần tới: số người đi công tác không kể người có việc Di chuyển, còn Nhân sự thì có kể | `views/Ahead.tsx`, `views/Work.tsx` | `figures.test.tsx` | [#275](https://github.com/minhz99/Gantto/pull/275) |
| G-193 | Trung bình | Hoàn tác "Thêm người" sau khi đã cấp tài khoản thì tài khoản còn mã người không tồn tại. Phần chuyến, lịch, nhóm sửa ở #272 | `20270101020000_go_nguoi_khoi_tai_khoan.sql` | `policies.test.ts` | [#276](https://github.com/minhz99/Gantto/pull/276) |
| G-147 | Thấp | Bị đăng xuất từ nơi khác lúc đang gõ thì mất phần đang gõ. Phần nói rõ vì sao sửa ở #272 | `store.ts`, `views/Gate.tsx`, `App.tsx` | `cover.test.tsx`, `store.test.ts` | [#277](https://github.com/minhz99/Gantto/pull/277) |
| G-287 | Trung bình | Điện thoại, xem dự án: khoảng ngày đè lên tên mốc "Viết báo cáo" khi mốc thuộc năm khác. Rộng 320 bị 7 trên 8 dự án, 360 bị 1 trên 8 | `project.css`: `.facts-steps` | Đo ở năm bề rộng | [#288](https://github.com/minhz99/Gantto/pull/288) |
| G-288 | Thấp | Dự án, cửa sổ rộng 961 đến 1500: ô lọc "Mọi bộ phận" bị cắt chữ cuối. Bản web 360 cắt ở "Mọi thời gian" | `styles.css`, `gantt.css`: `.tl-side .period` | Đo ở mười bề rộng | [#288](https://github.com/minhz99/Gantto/pull/288) |
| G-289 | Thấp | Hoàn tác "Thêm người" mà nơi khác đã giao người đó phụ trách dự án: database từ chối với câu "Bản ghi trỏ tới mục không tồn tại.", không nói vì sao | `store.ts`: `stillUsed` | `store.test.ts` | [#288](https://github.com/minhz99/Gantto/pull/288) |
| G-290 | Thấp, trước là N-52 | Gõ hai dấu cách liền nhau thì mọi ô tìm trong trang đều không ra | `customers.ts`: `plain` | `states.test.tsx` | [#288](https://github.com/minhz99/Gantto/pull/288) |
| G-291 | Trung bình, trước là N-35 | Gantto Admin: dán mã Supabase hoặc khoá Cloudflare rồi bỏ đó năm phút thì máy coi là rảnh, tự cập nhật và mở lại, mất mã vừa dán. Mã chỉ hiện một lần nên phải tạo lại. Gặp ở Thông báo đẩy, bước 2 của Bản web, Nâng cấp, Quên mật khẩu | `views/NewCompany.tsx`: `TokenField`, `views/WebSite.tsx`: `SetUp` | `website.test.tsx` | [#289](https://github.com/minhz99/Gantto/pull/289) |
| G-292 | Thấp | Đang xem dự án, trên điện thoại hoặc vai nhân viên, mà người khác xoá dự án đó: hộp vẫn hiện như bình thường, tên và ngày quay về bản lúc mới mở | `views/ProjectFacts.tsx` | `tell.test.tsx` | [#290](https://github.com/minhz99/Gantto/pull/290) |
| G-293 | Thấp, trước là N-58 | Gỡ bản web xoá luôn khoá Cloudflare đã lưu mà không nói trước. Chủ dự án chọn vẫn xoá, ghi rõ trên nút xác nhận | `views/WebSite.tsx`: `Live` | Xem ở 420 và 1440 | [#290](https://github.com/minhz99/Gantto/pull/290) |
| G-294 | Thấp, gồm N-36 | Người hoặc dự án đang chọn bị nơi khác xoá thì màn hình hiện như đã đổi nhưng vẫn gửi mục đã xoá. Chấm công điện thoại ghi tên người này mà gửi người đã xoá, Phân công nhóm cũng vậy, database từ chối nên mất lần nhập. Thêm chuyến thì lưu luôn mục đã xoá | `views/Punch.tsx`, `AssignForm.tsx`, `TripForm.tsx`, `Accounts.tsx` | `punch.test.tsx`, `live.test.tsx`, `accounts.test.tsx` | [#291](https://github.com/minhz99/Gantto/pull/291) |
| G-295 | Thấp, cùng kiểu G-294 | Người phụ trách, người hỗ trợ, người xem, thành viên nhóm vừa chọn bị nơi khác xoá thì biến khỏi màn hình nhưng vẫn gửi đi. Người phụ trách thì database từ chối cả lần lưu, còn lại thì lưu mã của người đã xoá | `units.ts`: `stillHere`, `views/ProjectForm.tsx`, `GroupsForm.tsx` | `live.test.tsx` | [#292](https://github.com/minhz99/Gantto/pull/292) |
| G-296 | Thấp | Đang mở Sửa khách hàng mà nơi khác vừa thêm dự án cho khách đó thì vẫn xoá được, mất tên công ty đầy đủ | `views/Customers.tsx`: `CustomerForm` | `live.test.tsx` | [#293](https://github.com/minhz99/Gantto/pull/293) |
| G-297 | Thấp | Khách đang mở bị nơi khác xoá thì hộp báo là vừa sửa, bảo đóng rồi mở lại | `views/Customers.tsx`: `CustomerForm` | `live.test.tsx`, `forms.test.tsx` | [#293](https://github.com/minhz99/Gantto/pull/293) |
| G-298 | Thấp, cùng kiểu G-294 | Đang Thêm mốc mà dự án bị nơi khác xoá: bấm Lưu thì hộp đóng như đã lưu, mốc không được ghi, không báo gì | `views/StepForm.tsx`: `AddStep` | `live.test.tsx` | [#297](https://github.com/minhz99/Gantto/pull/297) |
| G-299 | Thấp, cùng kiểu G-297 | Mốc đang sửa bị nơi khác xoá, dự án vẫn còn: hộp báo là vừa sửa, bảo đóng rồi mở lại. Sót của G-262 | `views/StepForm.tsx`: `StepForm` | `live.test.tsx` | [#297](https://github.com/minhz99/Gantto/pull/297) |
| G-300 | Thấp | Tổng quan, Cơ cấu lịch: chuyến nhiều loại việc trùng màu với Khảo sát, trong khi Lịch tô màu "Nhiều việc" | `views/Overview.tsx`: `kindCounts` | `figures.test.tsx` | [#297](https://github.com/minhz99/Gantto/pull/297) |
| G-301 | Trung bình | Sửa chuyến mà máy khác vừa sửa cùng ô: bấm Lưu thì câu báo nằm cuối hộp, ngoài chỗ đang thấy, tưởng là nút Lưu hỏng. Câu "tối đa 3 tháng" cũng khuất ở cửa sổ 420 | `ui.tsx`: `Clash`, `views/TripForm.tsx` | `live.test.tsx` | [#298](https://github.com/minhz99/Gantto/pull/298) |
| G-302 | Thấp, cùng kiểu G-292 | Nhân viên đang xem một chuyến mà chuyến bị sửa hoặc xoá từ máy khác: hộp vẫn hiện ngày, nơi đến cũ, không báo | `views/TripForm.tsx` | `tripview.test.tsx` | [#298](https://github.com/minhz99/Gantto/pull/298) |
| G-303 | Thấp | Trang Dự án đang lọc theo một người mà người đó bị xoá từ máy khác: ô lọc ghi "Mọi người" nhưng danh sách trống. Giai đoạn tự đặt cũng vậy, mới đọc mã | `views/Projects.tsx` | `states.test.tsx` | [#298](https://github.com/minhz99/Gantto/pull/298) |
| G-304 | Trung bình, cùng kiểu G-301 | Thêm, sửa dự án: bấm Lưu mà chưa chọn khách hàng hoặc thời hạn sớm hơn ngày ký thì câu báo nằm trên đầu thẻ, ngoài chỗ đang thấy. Gặp ở cửa sổ 420 và laptop cao 640 | `views/ProjectForm.tsx` | `forms.test.tsx` | [#299](https://github.com/minhz99/Gantto/pull/299) |
| G-305 | Thấp | Nhóm người xem: đặt trùng tên thì nút Lưu khoá mà câu báo nằm cuối danh sách dài, không thấy vì sao | `views/GroupsForm.tsx` | `forms.test.tsx` | [#299](https://github.com/minhz99/Gantto/pull/299) |
| G-306 | Thấp | Thêm khách hàng ngay trong ô chọn của dự án: lưu xong con trỏ về đầu hộp thay vì ô Khách hàng | `views/CustomerPicker.tsx` | `forms.test.tsx` | [#299](https://github.com/minhz99/Gantto/pull/299) |
| G-307 | Thấp, cùng kiểu G-301 | Sao lưu và khôi phục: lưu file, tải bản đọc được, đặt khoá xong thì câu báo hiện ở đầu hộp đã cuộn khuất, không biết là đã xong | `views/Backup.tsx` | `backupview.test.tsx` | [#300](https://github.com/minhz99/Gantto/pull/300) |
| G-308 | Trung bình | Dựng công ty mới: mã truy cập hết hạn lúc đang cài thì về đầu trang Lấy mã truy cập, câu báo lý do nằm khuất ở cuối trang | `views/NewCompany.tsx` | `newcompanyview.test.tsx` | [#301](https://github.com/minhz99/Gantto/pull/301) |
| G-309 | Thấp | Bản web: lưu hoặc huỷ dán mã thì biểu mẫu dài đóng lại, chỗ đang xem trôi sang phần khác, không thấy kết quả của phần vừa làm | `ui.tsx` (`useStay`), `views/Keys.tsx`, `Functions.tsx`, `PushSetup.tsx` | `remote.test.tsx` | [#301](https://github.com/minhz99/Gantto/pull/301) |
| G-310 | Trung bình, trước là N-60 | Thẻ nhắc việc và thẻ báo sau khi chụp ảnh không xuống dòng: tên công ty dài bị nhãn "Trễ … ngày" đè lên, đường dẫn đã lưu ảnh bị cắt | `account.css`, `shot.css` | `styles.test.ts` | [#302](https://github.com/minhz99/Gantto/pull/302) |
| G-311 | Trung bình, trước là N-59 | Tìm nhanh: máy khác xoá một dự án lúc đang chọn dòng bằng mũi tên thì Enter mở nhầm dự án khác | `views/Finder.tsx` | `small.test.tsx` | [#302](https://github.com/minhz99/Gantto/pull/302) |
| G-312 | Trung bình, trước là N-32 | Đăng nhập, mở khoá, đổi mật khẩu: tường lửa trả về trang chặn thì báo sai mật khẩu. Giờ báo không kết nối được | `cloud.ts` | `cloud.test.ts` | [#302](https://github.com/minhz99/Gantto/pull/302) |
| G-313 | Thấp, trước là N-38 | Nâng cấp cơ sở dữ liệu: lần tự thử lại sau 60 giây chạy chồng lên lần đang nâng cấp bằng mã | `views/Start.tsx` | `upgradeview.test.tsx` | [#302](https://github.com/minhz99/Gantto/pull/302) |
| G-314 | Thấp, trước là N-20 | Dựng công ty mới: mất mạng suốt lúc chờ thì bị báo là Supabase đang tạm dừng | `install.ts` | `install.test.ts` | [#302](https://github.com/minhz99/Gantto/pull/302) |
| G-315 | Trung bình, trước là N-43 | Bấm ba cú liền vào một chuyến thì cú thứ ba vẫn đổi biểu mẫu vừa mở | `ui.tsx` | `ui.test.tsx` | [#303](https://github.com/minhz99/Gantto/pull/303) |
| G-316 | Thấp, trước là N-17 | Hồ sơ: nhân viên không gỡ được file chính mình nộp dở từ máy khác, dù máy chủ cho phép | `views/Docs.tsx` | `docsview.test.tsx` | [#303](https://github.com/minhz99/Gantto/pull/303) |
| G-317 | Thấp, trước là N-34 | Hồ sơ: tải về không được thì im lặng | `views/Docs.tsx` | `docsview.test.tsx` | [#303](https://github.com/minhz99/Gantto/pull/303) |
| G-318 | Trung bình | Sửa dự án: cửa sổ hẹp, hoặc cỡ chữ Rất lớn ở cửa sổ 768, thì ô ngày mất phần năm, ô Sau ngày ký mất số | `styles.css` | `styles.test.ts` | [#303](https://github.com/minhz99/Gantto/pull/303) |
| G-319 | Thấp, trước là N-18 | Sửa dự án: gõ nhầm năm của thời hạn thì trình duyệt báo lỗi ở ô Sau ngày ký, không phải ô gõ sai | `views/ProjectForm.tsx`, `views/StepForm.tsx` | `forms.test.tsx` | [#304](https://github.com/minhz99/Gantto/pull/304) |
| G-320 | Thấp, trước là N-40 | Bấm đúp tên dự án trong Thông báo thì cú thứ hai mở một danh sách chọn của Sửa dự án | `ui.tsx` | `ui.test.tsx` | [#304](https://github.com/minhz99/Gantto/pull/304) |
| G-321 | Thấp, trước là N-08 | Thẻ báo sau khi chụp ảnh tự tắt dù con trỏ đang ở nút của thẻ | `views/Shot.tsx` | `shotview.test.tsx` | [#304](https://github.com/minhz99/Gantto/pull/304) |
| G-322 | Thấp, trước là N-61 | Cài đặt công ty: cửa sổ rộng 621 đến khoảng 700 thì ô chọn Chấm công, Bộ phận bị cắt chữ | `styles.css` | `styles.test.ts` | [#305](https://github.com/minhz99/Gantto/pull/305) |
| G-323 | Trung bình | Chế độ tương phản cao của Windows: bảng màu trống trơn, không biết nút, thẻ, dòng menu nào đang chọn, thanh tiến độ và chấm màu biến mất | `styles.css` | `styles.test.ts` | [#306](https://github.com/minhz99/Gantto/pull/306) |
| G-324 | Thấp | Bộ nhớ trình duyệt đầy thì bấm đổi thẻ xem, đổi cài đặt cá nhân không có tác dụng | `personal.ts` | `personal.test.ts` | [#306](https://github.com/minhz99/Gantto/pull/306) |
| G-325 | Thấp | Thêm người: họ tên dán từ nơi khác có dấu cách đặc biệt thì tên gọi trên lịch thành cả họ tên | `views/People.tsx`, `settings.ts` | `forms.test.tsx` | [#306](https://github.com/minhz99/Gantto/pull/306) |
| G-326 | Thấp | Xoá dự án: tên có hai dấu cách liền hoặc dấu cách đặc biệt thì gõ đúng như trên màn hình vẫn không xoá được | `views/ProjectForm.tsx` | `forms.test.tsx` | [#306](https://github.com/minhz99/Gantto/pull/306) |
| G-327 | Trung bình | Giữ phím Enter hơi lâu thì nhịp lặp bấm tiếp vào nút vừa nhận con trỏ: xoá một mốc thì mất luôn các mốc sau, hộp vừa mở thì đóng lại | `heldkey.ts`, `root.tsx` | `heldkey.test.ts` | [#307](https://github.com/minhz99/Gantto/pull/307) |

G-01 đến G-05 đã gộp, ra cùng bản 1.8.22. G-06, G-12, G-14 đến G-16 ra cùng bản 1.8.23, có cả D-02, D-03. G-17 đến G-19, G-22, G-24, G-25, G-29 đến G-32, G-37 đến G-41 ra cùng bản 1.8.24. G-11, G-26, G-43, G-47 đến G-49, G-51 đến G-55, G-57 đến G-61 ra cùng bản 1.8.25, có cả D-05. G-62, G-63, G-66, G-120 đến G-125, G-129, G-140, G-146, G-148 ra cùng bản 1.8.26. G-80, G-126 đến G-128, G-133 đến G-136, G-138, G-139, G-144, G-154, G-155, G-173, G-175 đến G-183 ra cùng bản 1.8.27, có cả D-06. G-174, G-217 đến G-221 ra cùng bản 1.8.28. G-141, G-192, G-222, G-224, G-225, G-236 ra cùng bản 1.8.29. G-237 đến G-240 ra cùng bản 1.8.30. G-69, G-100, G-137, G-185 đến G-187, G-223, G-252, G-257 đến G-259, G-266, G-267, G-274, G-279 ra cùng bản 1.8.31. G-67, G-75, G-78, G-79, G-82, G-130 đến G-132, G-268 ra cùng bản 1.8.32, chưa có ảnh trước và sau. G-64, G-65, G-68, G-71, G-72, G-73, G-74, G-76, G-83, G-84, G-85, G-86, G-88, G-89, G-90, G-142, G-143, G-188, G-189, G-190, G-191, G-226 ra cùng bản 1.8.32. G-70, G-77, G-81, G-87, G-184, G-194, G-282 đến G-286, 58 lỗi Thấp ở PR #253 đến #256 và 40 lỗi Thấp ở PR #259, #260 ra cùng bản 1.9.0. 30 lỗi Thấp ở PR #264, #265, #268, #269 ra cùng bản 1.9.1. Ảnh trước và sau nằm trong [`anh/`](anh).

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

## Mốc kiểm tra

Ở `9720e9c`, trước khi sửa: type-check, lint, 6 bản dựng đạt, 449/449 test. Quét 168 lượt trang: không lỗi console, không yêu cầu mạng hỏng, không trang nào tràn ngang ở cỡ dùng thật.

Gộp thử cả bốn nhánh sửa: không xung đột, 454/454 test, các bản dựng đạt, 168 lượt trang như cũ. `npm run test:sim` do CI chạy.

Lần 2, ở `cb418a1`: lint, 6 bản dựng đạt, 456/456 test. Gộp thử bốn nhánh sửa: không xung đột, 462/462 test, các bản dựng đạt, 72 lượt trang trước và sau không có lỗi mới.

Lần 3, ở `3a9113a`: lint, 6 bản dựng đạt, 469/469 test. Gộp thử bốn nhánh sửa: không xung đột, 475/475 test, 48 lượt trang trước và sau như nhau.

Lần 4, ở `3bcfdc3`: lint, 6 bản dựng đạt, 475/475 test. Gộp thử bốn nhánh sửa: không xung đột, 479/479 test, `npm run test:sim` 37/37, 102 lượt trang của 9 màn hình không có lỗi console, không tràn ngang.

Lần 5, ở `90292f6`: lint, 6 bản dựng đạt, 479/479 test. Gộp thử năm nhánh sửa: không xung đột, 484/484 test, `npm run test:sim` 37/37, 90 lượt trang không có lỗi console, không tràn ngang. So màu của 126 kiểu nhãn ở 40 trang: chỉ đổi đúng các nhãn của G-38.

Lần 6, ở `808bda5`: lint, các bản dựng đạt, 484/484 test. Gộp thử năm nhánh sửa: không xung đột, 487/487 test, 96 lượt trang trước và sau không có lỗi mới, dò bàn phím hai chiều qua 25 màn hình.

Lần 7, ở `46087d2`: lint, các bản dựng đạt, 487/487 test. Gộp thử năm nhánh sửa: không xung đột, 491/491 test, 96 lượt trang trước và sau không có lỗi mới, 102 lượt của 13 màn hình mới kiểm không có lỗi console, không tràn ngang. Bộ đo của evondevKit chạy 22 màn hình.

Lần 8, ở `3bcc044`: lint, các bản dựng đạt, 493/493 test. Gộp thử năm nhánh sửa: không xung đột, 504/504 test, các bản dựng đạt. Chạy lại kịch bản tái hiện của cả năm lỗi trên bản gộp: không còn lỗi nào.

Lần 9, ở `dddbacb`: lint, các bản dựng đạt, 504/504 test. Gộp cả năm nhánh sửa: không xung đột, 511/511 test, các bản dựng đạt.

Lần 12, ở `17e9795` gộp thêm #190: lint, các bản dựng đạt, 548/548 test. `npm run test:sim` do CI chạy ở từng PR.

Lần 13, ở `5fbaaf8`: lint, các bản dựng đạt, 548/548 test. Gộp thử năm nhánh sửa: không xung đột, 553/553 test, các bản dựng đạt, chạy lại kịch bản của cả năm lỗi không còn lỗi nào. So Lịch và Theo người với cách tính của Tải công việc trên 20.000 bộ dữ liệu ngẫu nhiên: khớp hết. `npm run test:sim` do CI chạy ở từng PR.

Lần 14, ở `77929eb`: lint, các bản dựng đạt, 554/554 test. Gộp thử năm nhánh sửa: không xung đột, 559/559 test, `build:app`, `build:admin`, `build:vai`, `build:web` đạt. So 16.745 lượt dời và xoá chuyến ngẫu nhiên cho G-222: bản cũ sai 3.286 lượt mỗi loại, bản sửa không sai lượt nào. `npm run test:sim` do CI chạy ở từng PR, đều đạt. Chưa thử ở lần này: nút Back lúc hộp đang mở, mất mạng lúc lưu ở nhóm dự án, khách hàng, nhân sự, phóng 200% ở M09, M11, M12, M24, M30, M41, M53, M62.

Sửa G-237 đến G-240, ở `5c9f1a0` (bản 1.8.29): gộp thử ba nhánh sửa, không xung đột, lint, 563/563 test, `build:app`, `build:admin`, `build:vai`, `build:web` đạt. Chạy lại kịch bản của cả bốn lỗi trước và sau: không còn lỗi nào. Đã thử thêm Thêm mốc, Sửa dự án, hộp hỏi lại trong hộp thoại, mở bằng phím. `npm run test:sim` do CI chạy ở từng PR. Chưa thử trên ứng dụng Windows thật.

Lần 15, ở `1800b13`: lint, bốn bản dựng đạt, 563/563 test. Gộp thử chín nhánh sửa (bảy của sổ này, hai của `docs/db-audit/STATE.md`): không xung đột, lint, 592/592 test, `build:app`, `build:admin`, `build:vai`, `build:web` đạt, chạy lại kịch bản tái hiện không còn lỗi nào. So 19.669 lượt bận, rảnh ngẫu nhiên và 19.661 lượt xoá chuyến ngẫu nhiên để tìm G-137, G-223. Sau khi sửa, 64.111 chuyến ngẫu nhiên đều ẩn hiện nút Xoá đúng. `npm run test:sim` do CI chạy ở từng PR. Chưa thử ở ứng dụng Windows thật và điện thoại thật.

Lần 16, ở `cd4f2e4`: lint, bốn bản dựng đạt, 592/592 test. Gộp thử tám nhánh sửa (năm của sổ này, ba của `docs/db-audit/STATE.md`): không xung đột, lint, 638/638 test, `build:app`, `build:admin`, `build:vai`, `build:web` đạt, chạy lại kịch bản tái hiện không còn lỗi nào. So 117.520 ô ngẫu nhiên của Tải công việc với cách tính riêng sau khi sửa: khớp hết. Thẻ dự án trên điện thoại đo ở bề rộng 320 đến 767, cỡ chữ 100 đến 130%: không ô nào đè chữ. `npm run test:sim` do CI chạy ở từng PR. Chưa thử ở ứng dụng Windows thật và điện thoại thật.

Sửa chín lỗi Trung bình và DB-17, ở `f5f176b` (bản 1.8.31): gộp thử bốn nhánh sửa, không xung đột, lint, 651/651 test, `build:app`, `build:admin`, `build:vai`, `build:web` đạt. 12 test mới hỏng trên mã cũ. Chưa xem trên trình duyệt, ứng dụng Windows, điện thoại thật.

Sửa 22 lỗi Trung bình, ở `b0b7807`: gộp thử năm nhánh sửa, không xung đột, lint, 665/665 test, `build:app`, `build:admin`, `build:vai`, `build:web` đạt. 16 test mới hỏng trên mã cũ. Đo Cài đặt công ty ở chín bề rộng từ 640 đến 1360, Chấm công và Theo dự án ở ba bề rộng. Còn sót: tên "Khoảng trống công tác" ở Loại việc vẫn bị cắt ở cửa sổ dưới 700, như trước. Chưa thử trên ứng dụng Windows, Supabase, Cloudflare thật.

Rà giao diện theo skill `unslop-dashboard`, ở `8845658`: mười màn hình ở 1440 và 390, chỉ dùng phần kiểm kê và kiểm lại, giữ kiểu dáng của Gantto. Gộp thử ba nhánh sửa, không xung đột, lint, 673/673 test, `build:app`, `build:admin`, `build:vai`, `build:web` đạt. Axe không báo lỗi ở Tài khoản, Lưu trữ, Hồ sơ, sáng và tối. Chưa thử trên ứng dụng Windows, Supabase thật.

Lần 17, ở `da7e9d4`: lint, bốn bản dựng đạt, 801/801 test. Sau khi sửa: lint, 802/802 test, bốn bản dựng đạt, chạy lại kịch bản không còn lỗi nào. Hai test mới hỏng trên mã cũ. 62 lượt trang không lỗi console, không tràn ngang. Chiều cao thanh công cụ ở 12 bề rộng như trước khi sửa. `npm run test:sim` do CI chạy. Chưa thử ở ứng dụng Windows thật và điện thoại thật.

Lần 18, ở `b0e9eda`: lint, `tsc`, bốn bản dựng đạt, 803/803 test. Test mới hỏng trên mã cũ. Chạy lại kịch bản G-291 hai lần: trước khi sửa máy coi là rảnh, sau khi sửa thì không. Chưa chờ một lần tự cập nhật thật từ đầu tới cuối vì cần ứng dụng Windows. `npm run test:sim` do CI chạy.

Lần 19, ở `4c9cd49`: lint, `tsc`, bốn bản dựng đạt, 804/804 test. Test mới của G-292 hỏng trên mã cũ. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại thật.

Lần 20, ở `a1e735e`: lint, `tsc`, bốn bản dựng đạt, 808/808 test. Bốn test mới của G-294 hỏng trên mã cũ, chạy lại kịch bản hai lần không còn lỗi. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 21, ở `2978e34`: lint, `tsc`, bốn bản dựng đạt, 810/810 test. Hai test mới của G-295 hỏng trên mã cũ. Kịch bản người hỗ trợ tái hiện ba lần trên mã cũ, hai lần trên mã mới không còn lỗi. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 22, ở `a0b3a77`: lint, `tsc`, bốn bản dựng đạt, 811/811 test. Test mới hỏng trên mã cũ, mỗi lỗi tái hiện hai lần trên mã cũ và chạy lại hai lần trên mã mới. Câu báo trong một test có sẵn ở `forms.test.tsx` được tách theo từng trường hợp. Giả mất mạng thì hàm phải ném `ApiError(0)`, ném lỗi khác thì phần mềm coi là bị từ chối. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 23, ở `fd61474`: lint, `tsc`, bốn bản dựng đạt, 811/811 test. Không có vấn đề mới, không sửa mã. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 24, ở `b17350c`: lint, `tsc`, bốn bản dựng đạt, 812/812 test. Sau khi sửa: 815/815 test, lint, `tsc`, bốn bản dựng đạt. Ba test mới hỏng trên mã cũ. Ba lỗi tái hiện ở 420 và 1440 trên mã cũ, chạy lại trên mã mới không còn. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 25, ở `1ccb5e4`: lint, `tsc`, bốn bản dựng đạt, 815/815 test. Sau khi sửa: 818/818 test, lint, `tsc`, bốn bản dựng đạt. Ba test mới hỏng trên mã cũ. G-301 đo ở 420, 768, 1360, 1440: trước khi sửa câu báo khuất ở cả bốn, sau khi sửa đều thấy. G-302, G-303 tái hiện ở hai bề rộng. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 26, sửa trên `8d69b85`: 821/821 test, lint, `tsc`, bốn bản dựng đạt. Ba test mới hỏng trên mã cũ. G-304 đo ở 420x740, 768x800, 1366x640, 1440x900: trước khi sửa khuất ở 420 và 1366, sau khi sửa đều thấy. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 27, sửa trên `835a581`: 822/822 test, lint, `tsc`, bốn bản dựng đạt. Test mới hỏng trên mã cũ. G-307 đo ở 420x740 và 1366x640, ba nút. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 28, sửa trên `e7a4936`: 823/823 test, lint, `tsc`, bốn bản dựng đạt. Hai test mới hỏng trên mã cũ. G-308, G-309 đo ở 420x740 và 1366x640. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase và Cloudflare thật.

Lần 29, sửa trên `9de438d`: 827/827 test, lint, `tsc`, bốn bản dựng đạt. Test mới hỏng trên mã cũ. G-310 đến G-312 đo trên trình duyệt, G-313 và G-314 bằng test. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 30, sửa trên `679872e`: 829/829 test, lint, `tsc`, bốn bản dựng đạt. Test mới hỏng trên mã cũ. G-315 và G-318 đo trên trình duyệt. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 31, sửa trên `0b0e9e3`: 830/830 test, lint, `tsc`, bốn bản dựng đạt. Test mới hỏng trên mã cũ. Cả ba lỗi đo trên trình duyệt. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 32, sửa trên `974afb0`: 831/831 test, lint, `tsc`, bốn bản dựng đạt. Test mới hỏng trên mã cũ. G-322 đo trên trình duyệt ở 10 bề rộng. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 33, sửa trên `d205c80`: 834/834 test, lint, `tsc`, bốn bản dựng đạt. Test mới hỏng trên mã cũ. Cả bốn lỗi đo trên trình duyệt. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 34, sửa trên `93dac1f`: 835/835 test, lint, `tsc`, bốn bản dựng đạt. Test mới hỏng trên mã cũ. G-327 đo trên trình duyệt. Test của G-314 dựng cả Postgres nhúng dù không cần nên quá 5 giây khi máy bận, đã đổi sang máy chủ giả nhẹ, vẫn hỏng trên mã cũ. `npm run test:sim` do CI chạy. Chưa thử trên ứng dụng Windows, điện thoại, Supabase thật.

Lần 35: không sửa mã, chỉ cập nhật sổ. Đo trên bản thử và bản dựng với máy chủ giả. Chưa thử trên ứng dụng Windows, điện thoại, TV, Supabase thật.

## Nhật ký

- 30/12/2026: lần đầu. Lập danh sách 62 màn hình, kiểm 29 màn hình thuộc luồng chính. Sửa G-01 đến G-05, ghi G-06 đến G-13.
- 30/12/2026: gộp PR #126 đến #129. Chủ dự án duyệt D-01 và cho ra bản 1.8.22.
- 30/12/2026, lần 2: kiểm M23 đến M25 vì code vừa đổi, và 10 màn hình mới. Hết mức A. Sửa G-06, G-12, G-14, G-15, G-16, ghi G-17 đến G-23, D-02, D-03.
- 30/12/2026: chủ dự án duyệt D-02, D-03. Gộp PR #132 đến #135, rồi #136, ra bản 1.8.23.
- 30/12/2026, lần 3: kiểm 7 màn hình của Gantto Admin và phần cập nhật. Sửa G-17, G-19, G-22, G-24, G-25, ghi G-26 đến G-28, N-04.
- 30/12/2026: gộp PR #139 đến #142, chưa ra bản nào.
- 30/12/2026, lần 4: kiểm 9 màn hình về dựng công ty, nâng cấp, quên mật khẩu, kết nối MCP, khách hàng, tạo ứng dụng. Sửa G-18, G-29 đến G-32, ghi G-33 đến G-36.
- 30/12/2026: gộp PR #143 đến #146, chưa ra bản nào.
- 30/12/2026, lần 5: kiểm 7 màn hình cuối, đủ 100% vòng 1. Sửa G-37 đến G-41, ghi G-42 đến G-46.
- 30/12/2026: gộp PR #147 đến #151, ra bản 1.8.24.
- 30/12/2026, lần 6: bắt đầu vòng 2, dò bàn phím 25 màn hình, kiểm lại 12 màn hình mức A. Sửa G-11, G-43, G-47 đến G-49, ghi G-50. Ra bản 1.8.24 đã kiểm: đủ file, chữ ký, SHA-256 khớp.
- 30/12/2026: gộp PR #153 đến #157, chưa ra bản nào.
- 30/12/2026, lần 7: kiểm nốt 13 màn hình mức A của vòng 2, dùng thêm bộ đo của evondevKit. Sửa G-26, G-51 đến G-55, ghi G-56, D-04, D-05.
- 30/12/2026: gộp PR #158 đến #162, chưa ra bản nào. Chủ dự án duyệt D-05, chưa cần D-04. M37 đã kiểm lại ở ba bề rộng, sáng và tối, khi làm D-05.
- 30/12/2026, lần 8: chia năm nhóm, kiểm nốt 37 màn hình còn lại, xong vòng 2. Ghi 69 lỗi. Sửa G-57 đến G-61, ghi G-62 đến G-119, D-06, N-05 đến N-11.
- 30/12/2026: gộp PR #163 đến #168, ra bản 1.8.25.
- 31/12/2026, lần 9: bắt đầu vòng 3, chia bốn nhóm, kiểm 28 màn hình và phần Ngày lễ của M31, thử nhiều người dùng, mạng hỏng và máy chủ từ chối. Sửa G-62, G-63, G-66, G-120 đến G-122, ghi G-123 đến G-172, N-12 đến N-18.
- 31/12/2026: gộp PR #170 đến #174. Lần 10 bắt đầu bằng G-123 đến G-125, G-129, G-140, G-146, G-148, gộp PR #175, #176, #178, ra bản 1.8.26.
- 31/12/2026, lần 10 làm tiếp: sửa G-126, G-127, làm D-06, gộp PR #179, #180.
- 31/12/2026, lần 11: chia bốn nhóm, kiểm nốt 34 màn hình, xong vòng 3. Ghi 44 lỗi, G-173 đến G-216. Sửa G-138, G-135, G-139, G-134, G-128, gộp PR #181 đến #185.
- 31/12/2026, lần 12: chỉ sửa lỗi. Sửa G-133, G-136, G-144, G-154, G-155, G-173, G-175 đến G-183, hết cả hai lỗi mức Cao. Gộp PR #186 đến #190, ra bản 1.8.27.
- 31/12/2026, lần 13: chủ dự án cho gộp PR #191, bản 1.8.27 đã ra. Bắt đầu vòng 4, chia bốn nhóm, kiểm 28 màn hình thuộc luồng chính. Ghi 19 mã lỗi, sửa G-217 đến G-221 ở PR #193 đến #197.
- 31/12/2026: chủ dự án duyệt gộp PR #192 đến #198 và cho ra bản 1.8.28. Đợt kiểm tiếp theo chủ dự án tự chạy.
- 31/12/2026, lần 14: chia bốn nhóm, kiểm nốt 34 màn hình và năm màn hình vừa sửa, xong vòng 4. Ghi 21 lỗi, G-236 đến G-256, và N-35 đến N-42. Sửa G-222, G-192, G-224, G-225, G-141 ở PR #200 đến #203. G-236 mức Cao do #197 gây ra, chủ dự án cho sửa thêm ở PR #205.
- 31/12/2026: chủ dự án duyệt gộp PR #200 đến #205 và cho ra bản 1.8.29.
- 31/12/2026: chủ dự án cho sửa tiếp bốn lỗi Trung bình của lần 14. Sửa G-237 và G-239 ở PR #207, G-238 ở #208, G-240 ở #209. Không kiểm thêm màn hình nào.
- 31/12/2026: chủ dự án duyệt gộp PR #207 đến #210 và cho ra bản 1.8.30.
- 31/12/2026, lần 15: mở vòng 5 cùng lúc với kiểm toán database, kiểm 15 màn hình. Sửa G-137, G-185, G-186, G-223, G-258 ở PR #215, #218, #217, #216, #214, G-252 đi kèm G-258. Tìm thêm G-257, G-259, sửa luôn ở PR #224, #223 vì chủ dự án cho chia việc cho nhiều người làm. Ghi G-260 đến G-265, N-43 đến N-50. Các bản sửa qua hai lượt soi độc lập, vá thêm mười lăm chỗ trước khi gộp. Chủ dự án cho gộp cả đợt vào `main`, chưa phát hành.
- 01/01/2027, lần 16: kiểm tiếp vòng 5 cùng lúc với kiểm toán database lần 3: 14 màn hình, trong đó 12 màn hình lần đầu ở vòng này. Sửa G-187, G-69, G-274, G-266, G-267 ở PR #227, #229, #230, #231, #232. G-279 đi kèm G-187, G-100 đi kèm G-267. Ghi G-268 đến G-273, G-275 đến G-278, G-280, G-281, N-51 đến N-56, D-07. Các bản sửa qua hai lượt soi độc lập, vá thêm chín chỗ do chính bản sửa gây ra.
- 01/01/2027: chủ dự án duyệt gộp PR #225 đến #234 và cho ra bản 1.8.31.
- 01/01/2027: chủ dự án cho sửa tiếp các lỗi còn mở. Sửa G-67, G-130, G-131, G-132 ở PR #237, G-78, G-79, G-82 ở #238, G-75, G-268 ở #239. Không kiểm thêm màn hình nào.
- 01/01/2027: chủ dự án duyệt gộp PR #237 đến #241 và cho sửa tiếp nhóm Trung bình. Sửa G-71, G-74, G-83 đến G-86, G-191 ở PR #242, G-64, G-65, G-68 ở #243, G-89, G-90, G-188, G-189 ở #244, G-72, G-73, G-76, G-142, G-143 ở #245, G-88, G-190, G-226 ở #246. Không kiểm thêm màn hình nào.
- 01/01/2027: chủ dự án duyệt gộp PR #242 đến #247 và cho ra bản 1.8.32.
- 01/01/2027: chủ dự án cho rà giao diện theo skill `unslop-dashboard` rồi sửa tiếp. Ghi và sửa G-282 đến G-286 ở PR #249, sửa G-70, G-77, G-81 ở #250, G-87, G-184, G-194 ở #251.
- 01/01/2027: chủ dự án duyệt gộp PR #249 đến #252 và cho sửa tiếp các lỗi Thấp. Sửa 56 lỗi ở PR #253 đến #256. Chủ dự án yêu cầu thêm lọc theo bộ phận ở mọi bộ lọc, kể cả Chấm công, làm ở #257. Gộp thử năm nhánh không xung đột, 703/703 test, lint, bốn bản dựng đạt. Chưa thử trên ứng dụng Windows, Supabase thật.
- 01/01/2027: chủ dự án duyệt gộp PR #253 đến #258, chưa phát hành, và cho sửa tiếp. Sửa 40 lỗi Thấp ở PR #259, #260. Ghi thêm G-35, G-44 là đã sửa từ #253, #256. Hai nhánh ghép không xung đột, 741/741 test, lint, bốn bản dựng đạt, mười trang ở bề rộng 1440 và 390 không tràn ngang. Chưa thử trên ứng dụng Windows, Supabase thật.
- 01/01/2027: PR #259 đến #261 đã gộp. Chủ dự án cho gộp #262 (lưu mã Supabase và khoá Cloudflare để tự cập nhật) và ra bản 1.9.0, rồi sửa tiếp các lỗi còn mở.
- 01/01/2027: ra bản 1.9.0. Sửa tiếp 16 lỗi Thấp ở PR #264, #265, 762/762 test, lint đạt. Chưa thử trên ứng dụng Windows, Supabase thật.
- 01/01/2027: PR #264 đến #267 đã gộp, chưa phát hành. Sửa 14 lỗi Thấp và một phần G-13, G-93 ở PR #268, #269, 771/771 test, lint đạt. G-33 không còn tái hiện: bấm Thử lại là hiện "Đang mở…" ngay, tải hỏng thì ra màn hình mất kết nối, có test ở `store.test.ts`. Ô ngày lễ của G-28 đo lại ở mã trước khi sửa đã không còn bị cắt.
- 01/01/2027: PR #268 đến #270 đã gộp. Chủ dự án cho phát hành 1.9.1.
- 01/01/2027: 1.9.1 đã phát hành. Sửa G-08, G-13, G-93, G-94, một phần G-147, G-193 ở PR #272, #273, 782/782 test, lint đạt. Chưa thử trên ứng dụng Windows, Supabase thật.
- 01/01/2027: PR #272 đến #274 đã gộp, chưa phát hành. Sửa G-273 theo D-07, 783/783 test, lint đạt. Còn mở: G-147, G-193.
- 01/01/2027: PR #275 đã gộp. Chủ dự án duyệt đổi database cho G-193, làm ở PR #276, 784/784 test trên PGlite. Cách gỡ liên kết đơn thuần làm mất liên kết khi khôi phục bản sao lưu hai lần, nên có thêm phần nhớ và nối lại. Còn mở: G-147.
- 01/01/2027: PR #276 đã gộp. Sửa G-147 ở PR #277, 788/788 test, lint đạt, đã thử trên Edge với máy chủ giả. Không còn lỗi nào đã tái hiện mà chưa sửa.
- 01/01/2027: PR #277 đã gộp. Chủ dự án cho phát hành 1.9.2, gồm PR #272 đến #277.
- 01/01/2027, lần 17: kiểm 13 màn hình, sáu màn hình lần đầu ở vòng này. Ghi và sửa G-287 đến G-290 ở PR #288, ghi N-57. Đã gộp, chưa phát hành.
- 01/01/2027, lần 18: kiểm nốt 29 màn hình, xong vòng 5. Sửa G-291 (trước là N-35) ở PR #289, ghi N-58. Chủ dự án cho tự gộp PR khi CI xanh, đã ghi vào lệnh. Chưa phát hành.
- 01/01/2027, lần 19: PR #289 đã gộp. Mở vòng 6, kiểm 11 màn hình, chủ yếu phần chưa thử ở vòng 5. Sửa G-292, G-293 (trước là N-58) ở PR #290. Chưa phát hành.
- 01/01/2027, lần 20: PR #290 đã gộp. Kiểm thêm 9 màn hình của vòng 6. Sửa G-294 (gồm N-36) ở PR #291. Chưa phát hành.
- 01/01/2027, lần 21: PR #291 đã gộp. Kiểm thêm 11 màn hình của vòng 6. Sửa G-295 ở PR #292, sửa lại mô tả G-294. Chưa phát hành.
- 01/01/2027, lần 22: PR #292 đã gộp. Kiểm thêm 7 màn hình của vòng 6. Sửa G-296, G-297 ở PR #293. Chưa phát hành.
- 01/01/2027, lần 23: PR #293 đã gộp. Kiểm nốt 24 màn hình, xong vòng 6. Không có vấn đề mới. Chưa phát hành.
- 01/01/2027: chủ dự án cho phát hành. G-287 đến G-297 ra cùng bản 1.9.5, kèm mục Sửa lỗi riêng trong ghi chú bản mới ở PR #295. Bản 1.9.4 không ra vì một test trùng ngày thứ Bảy 02/01/2027 với dữ liệu mẫu.
- 02/01/2027, lần 24: mở vòng 7, kiểm 8 màn hình, chủ yếu phần chưa thử ở vòng 6. Sửa G-298 đến G-300 ở PR #297. Chưa phát hành.
- 02/01/2027, lần 25: PR #297 đã gộp. Kiểm thêm 9 màn hình của vòng 7. Sửa G-301 đến G-303 ở PR #298, ghi N-59. Chưa phát hành.
- 02/01/2027, lần 26: PR #298 đã gộp. Kiểm 9 màn hình, hết mức A của vòng 7. Sửa G-304 đến G-306 ở PR #299. Chưa phát hành.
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
