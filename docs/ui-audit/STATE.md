# Theo dõi kiểm toán giao diện

Kiểm cuốn chiếu: mỗi lần chạy kiểm kỹ một số màn hình, sau nhiều lần phủ 100%. **Đọc file này trước mỗi lần chạy**, cập nhật khi xong. Không báo lại mục đã ghi, trừ khi nó xấu đi.

Liên quan: [`AUDIT.md`](../../AUDIT.md) là đợt kiểm giao diện một lần ở `e68a0a3`, mã lỗi U-xx. [`docs/audit/STATE.md`](../audit/STATE.md) theo dõi mã nguồn.

## Vòng 2

Lần chạy gần nhất: 30/12/2026, lần 7, trên commit `46087d2`, bản 1.8.24. Năm PR #158 đến #162 của lần này đã được gộp thử và chạy lại trên bản gộp, nên khi chúng vào `main` thì không tính là code mới đổi.

**Vòng 1 xong ở lần 5, phủ 62 trên 62 màn hình. Vòng 2 đã phủ 40%**: 25 trên 62 màn hình, là các dòng ghi `808bda5` hoặc `46087d2`. Vòng 2 thêm phần dò bằng bàn phím cho mọi màn hình. "Đã kiểm" là đã xem ảnh, thao tác thật và đọc mã. "Một phần" không tính vào phần trăm. Màn hình nào có code đổi sau commit ghi ở đây thì coi như chưa kiểm.

Mức: **A** luồng chính, dùng hằng ngày. **B** dùng thường xuyên hoặc hỏng thì kẹt việc. **C** ít dùng.

### Trước khi vào phần mềm

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M01 | Đăng nhập | `Gate` | A | 30/12/2026, `46087d2` |
| M02 | Đặt mật khẩu mới lần đầu | `Gate` | A | 30/12/2026, `46087d2` |
| M03 | Đang mở, mất mạng, Supabase tạm dừng | `Gate`, `Web` | B | 30/12/2026, `c1c9197` |
| M04 | Nối điện thoại: hướng dẫn, số ghép, mã hết hạn | `Pair` | A | 30/12/2026, `46087d2`. Chưa quét bằng máy ảnh thật |
| M05 | Vào công ty bằng lời mời | `Start` | A | 30/12/2026, `46087d2`. Mới xem lại hình và bàn phím, chưa thử vào một công ty thật |
| M06 | Dựng công ty mới | `Start`, `NewCompany` | B | 30/12/2026, `3bcfdc3`. Bản xem thử với Supabase giả, chưa dựng công ty thật |
| M07 | Nâng cấp cơ sở dữ liệu, chờ nâng cấp | `Start` | B | 30/12/2026, `3bcfdc3`. Mạng giả |
| M08 | Chuyển sang Gantto Admin, sai phần mềm, máy khác đang giữ | `ToAdmin`, `Gate` | B | 30/12/2026, `3bcfdc3`. Tải và cài Gantto Admin chỉ chạy trong ứng dụng Windows |
| M09 | Quản trị quên mật khẩu | `Recover` | B | 30/12/2026, `3bcfdc3`. Mạng giả |
| M10 | Chọn dữ liệu ban đầu | `Gate` | C | 30/12/2026, `90292f6` |
| M11 | Đăng nhập cho kết nối MCP | `ClaudeLogin` | B | 30/12/2026, `3bcfdc3`. Mạng giả, chưa nối Claude hay ChatGPT thật |
| M12 | Màn hình khoá | `Lock` | B | 30/12/2026, `cb418a1` |

### Các trang

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M13 | Tổng quan, Việc của tôi | `Overview`, `Work`, `Ahead`, `Team` | A | 30/12/2026, `808bda5` |
| M14 | Dự án: Tiến độ | `Projects`, `Gantt` | A | 30/12/2026, `808bda5` |
| M15 | Dự án: Từng người | `Board` | B | 30/12/2026, `c1c9197` |
| M16 | Dự án: Bảng | `Projects` | A | 30/12/2026, `808bda5` |
| M17 | Dự án: Khách hàng | `Customers` | B | 30/12/2026, `c1c9197` |
| M18 | Điều phối: Lịch, cả bản điện thoại | `TripViews`, `TripPhone` | A | 30/12/2026, `808bda5`. Cả bản web và bản điện thoại |
| M19 | Điều phối: Danh sách chuyến | `TripViews` | B | 30/12/2026, `c1c9197` |
| M20 | Điều phối: Theo người | `ByPerson` | A | 30/12/2026, `808bda5` |
| M21 | Điều phối: Theo dự án | `ByProject` | B | 30/12/2026, `c1c9197` |
| M22 | Điều phối: Tải công việc | `Load` | B | 30/12/2026, `c1c9197` |
| M23 | Chấm công: Theo người | `Attendance` | A | 30/12/2026, `808bda5` |
| M24 | Chấm công: Theo nơi | `Attendance` | B | 30/12/2026, `cb418a1` |
| M25 | Chấm công trên điện thoại | `Punch` | A | 30/12/2026, `808bda5` |
| M26 | Hồ sơ | `Docs` | A | 30/12/2026, `808bda5`. File và máy lưu hồ sơ đều là giả |
| M27 | Nhân sự | `People` | B | 30/12/2026, `cb418a1` |
| M28 | Tài khoản | `Accounts` | B | 30/12/2026, `3a9113a`. Xem lại vì PR #140 sửa phần tải |
| M29 | Lưu trữ | `Storage` | B | 30/12/2026, `3a9113a`. Chuyển lịch sử về máy là giả |
| M30 | Bản web | `WebSite` | B | 30/12/2026, `3a9113a`, phần đưa web lên. Cloudflare là giả. Ba phần còn lại của trang là M53 |
| M31 | Cài đặt công ty, 4 thẻ | `Settings`, `Rows`, `Rights` | B | 30/12/2026, `3a9113a` |
| M32 | Chiếu TV | `Tv` | C | 30/12/2026, `90292f6`. Trình duyệt ở 1280, 1366, 1536, 1920, chưa thử TV thật |

### Hộp thoại

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M33 | Thêm, sửa dự án, 4 thẻ | `ProjectForm`, `LeadUnits`, `DataList` | A | 30/12/2026, `808bda5` |
| M34 | Xem dự án | `ProjectFacts` | A | 30/12/2026, `46087d2` |
| M35 | Sửa mốc, Thêm mốc | `StepForm` | A | 30/12/2026, `46087d2` |
| M36 | Thêm, sửa, xem chuyến | `TripForm` | A | 30/12/2026, `808bda5` |
| M37 | Phân công | `AssignForm` | A | 30/12/2026, `46087d2` |
| M38 | Tìm nhanh | `Finder` | A | 30/12/2026, `808bda5` |
| M39 | Thêm, sửa, xem khách hàng | `Customers` | B | 30/12/2026, `3bcfdc3` |
| M40 | Sửa người | `People` | B | 30/12/2026, `cb418a1` |
| M41 | Nhóm người xem | `GroupsForm` | C | 30/12/2026, `90292f6` |
| M42 | Mở quyền xem hàng loạt | `OpenUp` | C | 30/12/2026, `90292f6` |
| M43 | Thông báo trong phần mềm, thẻ nhắc | `Bell`, `Reminder` | A | 30/12/2026, `808bda5` |
| M44 | Thông báo đẩy trên điện thoại | `Notify` | B | 30/12/2026, `90292f6`. Service worker thật của trình duyệt, máy chủ đẩy là giả |
| M45 | Tạo ứng dụng | `AddToHome` | B | 30/12/2026, `3bcfdc3`. Giả tên trình duyệt, chưa thử điện thoại thật |
| M46 | Điện thoại: mã QR, danh sách máy | `Phones` | A | 30/12/2026, `46087d2`. Chưa quét bằng điện thoại thật |
| M47 | Kết nối MCP | `Claude` | C | 30/12/2026, `3bcfdc3` |
| M48 | Cài đặt cá nhân | `Personal` | B | 30/12/2026, `cb418a1`. Phần Khởi động và nút Báo thử chỉ chạy trong ứng dụng Windows |
| M49 | Chụp ảnh | `Shot`, `Shots` | C | 30/12/2026, `90292f6` |
| M50 | Cập nhật phần mềm | `Update` | B | 30/12/2026, `3a9113a`, phần Tauri giả lập |
| M51 | Thêm, sửa tài khoản, lời mời, chuyển quyền quản trị | `Accounts` | B | 30/12/2026, `cb418a1` |
| M52 | Sao lưu, khôi phục, khoá khôi phục | `Backup`, `AutoBackup`, `RecoveryKey` | B | 30/12/2026, `3a9113a`. Tự lưu vào thư mục chỉ chạy trong ứng dụng Windows |
| M53 | Cài hàm Supabase, MCP, thông báo đẩy | `Functions`, `ClaudeSetup`, `PushSetup` | C | 30/12/2026, `3bcfdc3`. Supabase là giả |

### Dùng chung

| Mã | Thành phần | File trong `src` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M54 | Khung trang: thanh trên, thẻ, dòng báo, phím tắt | `App`, `views/Web` | A | 30/12/2026, `46087d2` |
| M55 | Hộp thoại, nút xoá hỏi lại | `ui`: `Modal`, `DeleteButton` | A | 30/12/2026, `46087d2` |
| M56 | Ô ngày và lịch | `ui`: `DateInput` | A | 30/12/2026, `46087d2` |
| M57 | Danh sách chọn người, khách hàng | `views/PeoplePicker`, `views/CustomerPicker` | A | 30/12/2026, `46087d2` |
| M58 | Bảng màu | `ui`: `ColorPick` | C | 30/12/2026, `3a9113a`. Còn G-10, G-26 |
| M59 | Menu | `menu` | A | 30/12/2026, `46087d2` |
| M60 | Thanh thời gian, chọn khoảng thời gian | `views/TimeBar`, `views/PeriodPicker` | B | 30/12/2026, `c1c9197` |
| M61 | Danh sách sửa được, kéo xếp thứ tự | `views/Rows` | B | 30/12/2026, `3a9113a` |
| M62 | Thẻ thông tin khi rê chuột | `views/Peek` | C | 30/12/2026, `90292f6` |

Hết mức A của vòng 2. Lần sau: mức B, bắt đầu từ M15, M17, M19, M21, M22, M27, M28, M31, M48 (đã dò bàn phím ở lần 6 nhưng chưa xem lại ảnh), rồi M03, M06 đến M09, M11, M12, M24, M29, M30, M39, M40, M44, M45, M50 đến M52, M60, M61. Các lỗi thấp còn mở nên sửa dần theo nhóm.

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

G-01 đến G-05 đã gộp, ra cùng bản 1.8.22. G-06, G-12, G-14 đến G-16 ra cùng bản 1.8.23, có cả D-02, D-03. G-17 đến G-19, G-22, G-24, G-25, G-29 đến G-32, G-37 đến G-41 ra cùng bản 1.8.24. G-11, G-26, G-43, G-47 đến G-49, G-51 đến G-55 đã gộp, chưa ra bản nào. Ảnh trước và sau nằm trong [`anh/`](anh).

## Còn mở, đã tái hiện, chưa sửa

| Mã | Mức | Lỗi | Chỗ | Tái hiện |
|---|---|---|---|---|
| G-07 | Thấp | Tìm người không ra thì danh sách trống trơn, không nói gì | `views/PeoplePicker.tsx`: `Picker` | Sửa dự án, Người hỗ trợ, gõ "zzzz" |
| G-08 | Thấp | Nút vừa bấm biến mất thì `document.activeElement` là `body`, trình đọc màn hình mất chỗ. Ở lần 6 đã thử: nút biến mất tại chỗ thì bấm Tab vẫn đi tiếp từ đó, chỉ khi hộp thoại đóng luôn mới về đầu trang. Các chỗ: "Chấm cả ngày" trên điện thoại, xoá xong một chuyến, tạo xong tài khoản, gỡ điện thoại, "Tải về" và gỡ hồ sơ, "Xoá lọc" ở Nhân sự, "Đổi mật khẩu" và "Về mặc định" trong Cài đặt, "Lưu cài đặt" và "Bỏ thay đổi" ở Cài đặt công ty, các bước ở Bản web, "Cập nhật ngay", các bước dựng công ty và quên mật khẩu, xoá và gộp khách hàng, "Ngắt mọi kết nối MCP", "Lưu file" và "Đóng" sau khi chụp ảnh, "Tắt" thông báo đẩy, mở quyền xem cho mọi dự án, "Thoát chiếu" | `views/Punch`, `TripForm`, `Accounts`, `Phones`, `Docs`, `People`, `Personal`, `NewCompany`, `Recover`, `Customers`, `Claude`, `Shot`, `Notify`, `OpenUp`, `Tv` | Bấm nút, xem `document.activeElement` |
| G-09 | Thấp | Biểu đồ Tiến độ vẽ lần đầu theo bề rộng 900 rồi mới giãn ra, thấy nháy một nhịp lúc mở. CLS 0,68 ở cửa sổ 1360 | `views/TimeBar.tsx`: `useWidth` | Mở thẳng trang Dự án, đo `layout-shift` |
| G-10 | Thấp | Thẻ Mốc ở cửa sổ rộng 420: bảng màu của dòng cuối bị hàng nút che. Nên chuyển sang `Drop` như lịch | `ui.tsx`: `ColorPick` | Sửa dự án, thẻ Mốc, bấm ô màu dòng thứ tư |
| G-13 | Thấp | Ô bắt buộc bỏ trống thì câu báo theo ngôn ngữ của Windows, máy tiếng Anh hiện "Please fill out this field.". Ô "Giờ báo hằng ngày" cũng vậy, hiện "08:00 AM" | Mọi ô `required`, `views/Reminder.tsx` | Thêm mốc, bỏ trống tên, bấm Lưu |
| G-20 | Thấp | Tên dài không có dấu cách: ở cửa sổ 768 cột Hồ sơ co còn một chữ mỗi dòng, tên máy đè lên nút Gỡ | `docs.css`, `views/Phones.tsx` | Tên công ty 80 chữ viết liền, mở Hồ sơ |
| G-21 | Thấp | Lẫn hai cách đặt dấu: "khóa" 13 chỗ, "khoá" 177 chỗ. Màn hình khoá ghi "Mở khóa", trang Tài khoản ghi "Đã khoá" | `views/Lock.tsx`, `views/Personal.tsx`, `personal.ts` | Tìm "khóa" trong `src` |
| G-23 | Thấp | Ô gõ số nối điện thoại định rộng 6 chữ nhưng kéo hết bề ngang, vì `styles.css` nạp sau đè `width` | `account.css`, `.pair-type input` | Nối điện thoại, tới bước gõ số |
| G-27 | Thấp | Cài đặt công ty ở cửa sổ từ 620px trở xuống: ẩn tên cột mà các ô không có tên riêng, chỉ thấy "X", "1", "0,5" | `styles.css`, `.own-steps > li.heads` | Kéo cửa sổ về 420, mở Lịch và chấm công, Loại chấm công |
| G-28 | Thấp | Cửa sổ nhỏ nhất với cỡ chữ Lớn: ô ngày lễ mất chữ số cuối của năm, 14/14 ô. Ở Lưu trữ, chữ của ô "Tự chuyển lịch sử" rơi xuống dưới ô đánh dấu | `styles.css`, `storage.css` | Bề rộng 365 |
| G-33 | Thấp | Chờ quản trị nâng cấp: bấm Thử lại không thấy gì thay đổi trong lúc hỏi lại, nút cũng không khoá | `views/Start.tsx`: `Waiting` | Bản theo vai với `me` trả `upgrade`, làm chậm 700ms, bấm Thử lại |
| G-34 | Thấp | Bật thông báo đẩy: dán mã rồi bấm Huỷ, mở lại thì mã vẫn còn trong ô. Phần Hàm trên Supabase ngay phía trên thì xoá | `views/PushSetup.tsx` | Bản web, Bật thông báo đẩy, dán mã, Huỷ, mở lại |
| G-35 | Thấp | Dự án, Khách hàng: mọi nút "Sửa tên" đọc lên giống hệt nhau, trình đọc màn hình không biết của khách nào. Nút "Xoá" ở Nhóm người xem cũng vậy | `views/Customers.tsx`, `views/GroupsForm.tsx` | Mở danh sách khách hàng, xem tên nút |
| G-36 | Thấp | Nâng cấp cơ sở dữ liệu: lần đầu mất mạng, sau đó dán mã sai thì hiện hai câu báo lỗi cùng lúc, câu mất mạng đã cũ | `views/Start.tsx` | Gantto Admin mất mạng lúc nâng cấp, có mạng lại, dán mã sai |
| G-42 | Thấp | Thông báo đẩy: Gửi thử hỏng rồi bấm Tắt thì câu báo cũ vẫn còn, kể cả khi đã tắt được. Hỏng cả hai thì hiện hai câu giống nhau | `views/Notify.tsx`: `Body` | Bản web với máy chủ giả, làm hỏng Gửi thử rồi Tắt |
| G-44 | Thấp, trước là N-02 | Chiếu TV: vẫn cuộn mượt khi máy đặt giảm chuyển động. Đồng hồ nằm trong vùng `role="status"` nên mỗi phút đổi chữ một lần, trình đọc màn hình có thể đọc lại | `views/Tv.tsx` | Bật giảm chuyển động, đo `scrollTop` khi TV tự cuộn |
| G-45 | Thấp | Chiếu TV: nút "Thoát chiếu" mờ 35% khi chưa rê chuột, không đạt tương phản chữ. Rê chuột hoặc Tab tới thì rõ | `tv.css`: `.tv .actions` | Mở `#tv`, chạy axe |
| G-46 | Thấp | Nhóm người xem: đặt được hai nhóm cùng tên, danh sách chọn hiện hai dòng khó phân biệt | `views/GroupsForm.tsx` | Sửa dự án, Quyền, Sửa nhóm, đặt hai nhóm "Kỹ thuật" và "kỹ thuật" |
| G-50 | Thấp | Dự án, Bảng: bảng đang cuộn ngang mà đi lùi bằng Shift+Tab thì nút xếp thứ tự "Giai đoạn" nằm dưới cột Công ty. `scroll-padding` không ăn với nút nằm trong dòng tiêu đề dính | `track.css`, `.projects` | Cửa sổ 1360, Tab tới cột cuối rồi Shift+Tab về |
| G-56 | Thấp | Cửa sổ rộng khoảng 521 đến 560px: chữ "Thông báo" và "Hoàn tác" trên thanh trên cùng gãy thành hai dòng | `styles.css`, `.actions` | Kéo cửa sổ về 540 |

## Nghi ngờ, chưa chứng minh được

- **N-01**: nhân viên thấy số "dự án có mốc trễ" đếm theo việc của mình, còn danh sách mở ra lọc theo dự án của mình. Dự án mình hỗ trợ mà việc trễ thuộc bộ phận khác thì có thể lệch. Dữ liệu mẫu không có trường hợp này (`Overview.tsx`, `behind`).
- **N-02**: đã tái hiện, thành G-44.
- **N-03**: mục thông báo của một dự án vừa bị xoá hiện là nút "Dự án", bấm không ra gì. Máy chủ lọc trước nên có thể không bao giờ gặp. Mới đọc mã (`Bell.tsx`, `company`).
- **N-04**: đã tái hiện, thành G-29.

## Đề xuất, cần chủ dự án duyệt

- **D-02**, đã duyệt ngày 30/12/2026, làm trong [#136](https://github.com/minhz99/Gantto/pull/136): "Cấp mật khẩu tạm mới" ở Sửa tài khoản chạy ngay khi bấm, không hỏi lại. Người kia bị đăng xuất ở mọi máy và mật khẩu cũ hết dùng, không hoàn tác được. Nút nằm cùng hàng với Lưu nên dễ bấm nhầm. Giờ hỏi lại tại chỗ như nút xoá.
- **D-03**, đã duyệt ngày 30/12/2026, làm trong [#136](https://github.com/minhz99/Gantto/pull/136): nút "Tạo lời mời" và "Huỷ lời mời" nằm bên trái chân hộp thoại, mọi nút chính khác nằm bên phải.
- **D-04**, chủ dự án trả lời ngày 30/12/2026 là chưa cần, không đề xuất lại: thêm nút hiện hoặc ẩn mật khẩu ở Đăng nhập, Đặt mật khẩu mới, Dựng công ty mới. Hiện gõ sai một chữ thì phải gõ lại cả ô mà không biết sai ở đâu.
- **D-05**, đã duyệt ngày 30/12/2026, làm trong [#163](https://github.com/minhz99/Gantto/pull/163): Phân công nhóm, nút "Phân công" bị khoá mà không nói còn thiếu gì, thường là chưa chọn dự án. Đề xuất cho bấm và chỉ ra ô còn thiếu, như ở Thêm chuyến.
- **D-01**, đã duyệt ngày 30/12/2026, làm trong bản 1.8.22: nút trên điện thoại ghi "Chấm cả ngày: Chấm công", lặp từ. Đổi thành tên loại công rồi tới "cả ngày": "Chấm công cả ngày", "Công tác cả ngày".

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

## Cách kiểm

- Giao diện: React 19, CSS thuần với biến màu trong `src/styles.css`, tiếng Việt, sáng và tối theo máy hoặc chọn tay. Không có thư viện UI.
- Bản xem thử theo vai (`npm run build:vai`) cho phần Windows. Bản web, đăng nhập và lỗi mạng: dựng tạm ngoài repo với `__WEB__`, `__DEMO__` và nơi lưu giả `src/demo.ts`. Không kết nối tới công ty nào.
- Trạng thái đang chờ, lỗi, tên dài, máy lưu tắt: dựng tạm bản theo vai ngoài repo, bọc `demo` trong một Proxy để làm chậm hoặc làm hỏng từng hàm. Màn hình vào công ty: dùng thẳng `dist-app`, `dist-admin`, chặn `supabase.co` rồi trả lời giả. Dựng công ty mới: `npm run build:xemthu`, mở `#cai-cong-ty-moi`. Nâng cấp, sai phần mềm, máy khác giữ: bản theo vai dựng với `__EDITION__` là `staff` hoặc `admin`, cho `me` trả về trạng thái cần xem.
- Viền con trỏ: axe không đo. Bấm Tab và Shift+Tab qua từng màn hình, ở mỗi chỗ dừng so màu `outline` với nền ngay dưới, xem viền có bị khung cắt, ô có bị phần dính hay thẻ nhắc che không. Đợi thẻ nhắc hiện ra rồi mới bấm. Sửa quy tắc `:focus-visible` thì kiểm cả bản điện thoại, vì `web.css` có viền riêng.
- Bộ đo `probe.mjs` của [evondevKit](https://github.com/evondev/evondevKit), skill `ui-ux`, giấy phép MIT: kéo bề rộng từ 1440 xuống 375 mỗi bước 25px (`--sweep`), bơm tên dài và số lớn (`--stress`), tự mở menu và hộp thoại ở màn hẹp. Tìm được G-51, G-52 mà ba bề rộng cố định không thấy. Chỉ chạy trên bản xem thử với dữ liệu giả, để ngoài repo. Kết quả phải lọc: mục "Gu" của họ là khẩu vị, không phải lỗi.
- Không theo luật I13 của skill đó. Luật này bỏ viền khi bấm Tab, trái với WCAG 2.4.7.
- Bề rộng 360, 768, 1440, thêm 1360 (cửa sổ mặc định) và 420 (nhỏ nhất) cho bản Windows. Sáng và tối.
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
