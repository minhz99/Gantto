# Theo dõi kiểm toán giao diện

Kiểm cuốn chiếu: mỗi lần chạy kiểm kỹ một số màn hình, sau nhiều lần phủ 100%. **Đọc file này trước mỗi lần chạy**, cập nhật khi xong. Không báo lại mục đã ghi, trừ khi nó xấu đi.

Liên quan: [`AUDIT.md`](../../AUDIT.md) là đợt kiểm giao diện một lần ở `e68a0a3`, mã lỗi U-xx. [`docs/audit/STATE.md`](../audit/STATE.md) theo dõi mã nguồn.

## Vòng 1

Lần chạy gần nhất: 30/12/2026, lần 2, trên commit `cb418a1`, bản 1.8.22. Bốn PR #132 đến #135 đã vào `main` ở `9dcdab8`, giống hệt bản đã chạy lại, nên không tính là code mới đổi. PR #136 cũng vậy: đã kiểm M51 và chân các hộp thoại khác. Bản 1.8.23 thêm ghi chú bản mới vào M48, đã xem lại.

**Đã phủ 63%**: 39 trên 62 màn hình. "Đã kiểm" là đã xem ảnh, thao tác thật và đọc mã. "Một phần" không tính vào phần trăm. Màn hình nào có code đổi sau commit ghi ở đây thì coi như chưa kiểm.

Mức: **A** luồng chính, dùng hằng ngày. **B** dùng thường xuyên hoặc hỏng thì kẹt việc. **C** ít dùng.

### Trước khi vào phần mềm

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M01 | Đăng nhập | `Gate` | A | 30/12/2026, `c1c9197` |
| M02 | Đặt mật khẩu mới lần đầu | `Gate` | A | 30/12/2026, `c1c9197` |
| M03 | Đang mở, mất mạng, Supabase tạm dừng | `Gate`, `Web` | B | 30/12/2026, `c1c9197` |
| M04 | Nối điện thoại: hướng dẫn, số ghép, mã hết hạn | `Pair` | A | 30/12/2026, `c1c9197`. Chưa quét bằng máy ảnh thật |
| M05 | Vào công ty bằng lời mời | `Start` | A | 30/12/2026, `cb418a1`. Mạng giả, chưa thử vào một công ty thật |
| M06 | Dựng công ty mới | `Start`, `NewCompany` | B | **Chưa** |
| M07 | Nâng cấp cơ sở dữ liệu, chờ nâng cấp | `Start` | B | **Chưa** |
| M08 | Chuyển sang Gantto Admin, sai phần mềm, máy khác đang giữ | `ToAdmin`, `Gate` | B | **Chưa** |
| M09 | Quản trị quên mật khẩu | `Recover` | B | **Chưa** |
| M10 | Chọn dữ liệu ban đầu | `Gate` | C | **Chưa** |
| M11 | Đăng nhập cho kết nối MCP | `ClaudeLogin` | B | **Chưa** |
| M12 | Màn hình khoá | `Lock` | B | 30/12/2026, `cb418a1` |

### Các trang

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M13 | Tổng quan, Việc của tôi | `Overview`, `Work`, `Ahead`, `Team` | A | 30/12/2026, `c1c9197` |
| M14 | Dự án: Tiến độ | `Projects`, `Gantt` | A | 30/12/2026, `c1c9197` |
| M15 | Dự án: Từng người | `Board` | B | 30/12/2026, `c1c9197` |
| M16 | Dự án: Bảng | `Projects` | A | 30/12/2026, `c1c9197` |
| M17 | Dự án: Khách hàng | `Customers` | B | 30/12/2026, `c1c9197` |
| M18 | Điều phối: Lịch, cả bản điện thoại | `TripViews`, `TripPhone` | A | 30/12/2026, `c1c9197` |
| M19 | Điều phối: Danh sách chuyến | `TripViews` | B | 30/12/2026, `c1c9197` |
| M20 | Điều phối: Theo người | `ByPerson` | A | 30/12/2026, `c1c9197` |
| M21 | Điều phối: Theo dự án | `ByProject` | B | 30/12/2026, `c1c9197` |
| M22 | Điều phối: Tải công việc | `Load` | B | 30/12/2026, `c1c9197` |
| M23 | Chấm công: Theo người | `Attendance` | A | 30/12/2026, `cb418a1` |
| M24 | Chấm công: Theo nơi | `Attendance` | B | 30/12/2026, `cb418a1` |
| M25 | Chấm công trên điện thoại | `Punch` | A | 30/12/2026, `cb418a1` |
| M26 | Hồ sơ | `Docs` | A | 30/12/2026, `cb418a1`. File và máy lưu hồ sơ đều là giả |
| M27 | Nhân sự | `People` | B | 30/12/2026, `cb418a1` |
| M28 | Tài khoản | `Accounts` | B | 30/12/2026, `cb418a1` |
| M29 | Lưu trữ | `Storage` | B | **Chưa** |
| M30 | Bản web | `WebSite` | B | **Chưa** |
| M31 | Cài đặt công ty, 4 thẻ | `Settings`, `Rows`, `Rights` | B | **Chưa**, mới thử ô ngày và danh sách chọn |
| M32 | Chiếu TV | `Tv` | C | **Chưa** |

### Hộp thoại

| Mã | Màn hình | File trong `src/views` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M33 | Thêm, sửa dự án, 4 thẻ | `ProjectForm`, `LeadUnits`, `DataList` | A | 30/12/2026, `c1c9197` |
| M34 | Xem dự án | `ProjectFacts` | A | 30/12/2026, `c1c9197` |
| M35 | Sửa mốc, Thêm mốc | `StepForm` | A | 30/12/2026, `c1c9197` |
| M36 | Thêm, sửa, xem chuyến | `TripForm` | A | 30/12/2026, `c1c9197` |
| M37 | Phân công | `AssignForm` | A | 30/12/2026, `c1c9197` |
| M38 | Tìm nhanh | `Finder` | A | 30/12/2026, `c1c9197` |
| M39 | Thêm, sửa, xem khách hàng | `Customers` | B | Một phần: mới thêm khách từ biểu mẫu dự án |
| M40 | Sửa người | `People` | B | 30/12/2026, `cb418a1` |
| M41 | Nhóm người xem | `GroupsForm` | C | **Chưa** |
| M42 | Mở quyền xem hàng loạt | `OpenUp` | C | **Chưa** |
| M43 | Thông báo trong phần mềm, thẻ nhắc | `Bell`, `Reminder` | A | 30/12/2026, `cb418a1` |
| M44 | Thông báo đẩy trên điện thoại | `Notify` | B | Một phần: mới thấy lúc bị chặn |
| M45 | Tạo ứng dụng | `AddToHome` | B | **Chưa** |
| M46 | Điện thoại: mã QR, danh sách máy | `Phones` | A | 30/12/2026, `cb418a1`. Chưa quét bằng điện thoại thật |
| M47 | Kết nối MCP | `Claude` | C | **Chưa** |
| M48 | Cài đặt cá nhân | `Personal` | B | 30/12/2026, `cb418a1`. Phần Khởi động và nút Báo thử chỉ chạy trong ứng dụng Windows |
| M49 | Chụp ảnh | `Shot`, `Shots` | C | Một phần: mới sửa màu câu báo lỗi, xem G-16 |
| M50 | Cập nhật phần mềm | `Update` | B | Một phần: đã xem hộp Cập nhật lúc có bản mới và ghi chú hiện sau khi cập nhật, phần Tauri giả lập |
| M51 | Thêm, sửa tài khoản, lời mời, chuyển quyền quản trị | `Accounts` | B | 30/12/2026, `cb418a1` |
| M52 | Sao lưu, khôi phục, khoá khôi phục | `Backup`, `AutoBackup`, `RecoveryKey` | B | **Chưa** |
| M53 | Cài hàm Supabase, MCP, thông báo đẩy | `Functions`, `ClaudeSetup`, `PushSetup` | C | **Chưa** |

### Dùng chung

| Mã | Thành phần | File trong `src` | Mức | Kiểm gần nhất |
|---|---|---|---|---|
| M54 | Khung trang: thanh trên, thẻ, dòng báo, phím tắt | `App`, `views/Web` | A | 30/12/2026, `cb418a1`, thanh trên. Phần còn lại ở `c1c9197` |
| M55 | Hộp thoại, nút xoá hỏi lại | `ui`: `Modal`, `DeleteButton` | A | 30/12/2026, `c1c9197` |
| M56 | Ô ngày và lịch | `ui`: `DateInput` | A | 30/12/2026, `c1c9197` |
| M57 | Danh sách chọn người, khách hàng | `views/PeoplePicker`, `views/CustomerPicker` | A | 30/12/2026, `c1c9197` |
| M58 | Bảng màu | `ui`: `ColorPick` | C | Một phần: chưa thử bằng phím |
| M59 | Menu | `menu` | A | 30/12/2026, `c1c9197` |
| M60 | Thanh thời gian, chọn khoảng thời gian | `views/TimeBar`, `views/PeriodPicker` | B | 30/12/2026, `c1c9197` |
| M61 | Danh sách sửa được, kéo xếp thứ tự | `views/Rows` | B | **Chưa** |
| M62 | Thẻ thông tin khi rê chuột | `views/Peek` | C | **Chưa** |

Hết mức A. Lần sau: màn hình có code vừa đổi, rồi M31 và M61 (Cài đặt công ty), M29, M52 (lưu trữ, sao lưu, khôi phục), M06, M07, M09 (dựng công ty, nâng cấp, quên mật khẩu), M30.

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

G-01 đến G-05 đã gộp, ra cùng bản 1.8.22. G-06, G-12, G-14 đến G-16 ra cùng bản 1.8.23, có cả D-02, D-03. Ảnh trước và sau nằm trong [`anh/`](anh).

## Còn mở, đã tái hiện, chưa sửa

| Mã | Mức | Lỗi | Chỗ | Tái hiện |
|---|---|---|---|---|
| G-07 | Thấp | Tìm người không ra thì danh sách trống trơn, không nói gì | `views/PeoplePicker.tsx`: `Picker` | Sửa dự án, Người hỗ trợ, gõ "zzzz" |
| G-08 | Thấp | Nút vừa bấm biến mất thì con trỏ rơi về đầu trang: "Chấm cả ngày" trên điện thoại, xoá xong một chuyến, tạo xong tài khoản, gỡ điện thoại, "Tải về" và gỡ hồ sơ, "Xoá lọc" ở Nhân sự, "Đổi mật khẩu" và "Về mặc định" trong Cài đặt | `views/Punch`, `TripForm`, `Accounts`, `Phones`, `Docs`, `People`, `Personal` | Bấm nút, xem `document.activeElement` |
| G-09 | Thấp | Biểu đồ Tiến độ vẽ lần đầu theo bề rộng 900 rồi mới giãn ra, thấy nháy một nhịp lúc mở. CLS 0,68 ở cửa sổ 1360 | `views/TimeBar.tsx`: `useWidth` | Mở thẳng trang Dự án, đo `layout-shift` |
| G-10 | Thấp | Thẻ Mốc ở cửa sổ rộng 420: bảng màu của dòng cuối bị hàng nút che. Nên chuyển sang `Drop` như lịch | `ui.tsx`: `ColorPick` | Sửa dự án, thẻ Mốc, bấm ô màu dòng thứ tư |
| G-11 | Thấp | Bấm đúp "Lưu" ở Thêm chuyến: chuyến đã lưu, cú thứ hai rơi xuống lịch bên dưới và mở thêm một biểu mẫu trống | `views/TripForm.tsx` | Thêm chuyến, gõ tên, bấm đúp Lưu |
| G-13 | Thấp | Ô bắt buộc bỏ trống thì câu báo theo ngôn ngữ của Windows, máy tiếng Anh hiện "Please fill out this field.". Ô "Giờ báo hằng ngày" cũng vậy, hiện "08:00 AM" | Mọi ô `required`, `views/Reminder.tsx` | Thêm mốc, bỏ trống tên, bấm Lưu |
| G-17 | Thấp | Thông báo ghi ngày kiểu "10:22 30-12", mọi chỗ khác là "30/12" | `views/Bell.tsx:13` | Mở Thông báo, phần "Thay đổi trong 30 ngày" |
| G-18 | Thấp | Thêm người mà tên chỉ có dấu cách: bấm Lưu không có gì xảy ra, không báo gì | `views/People.tsx:78` | Nhân sự, Thêm người, gõ ba dấu cách, bấm Lưu |
| G-19 | Thấp | Khách có nhiều dự án thì hộp Hồ sơ, dòng "Đang chuyển" và tên đọc được của nút "Nộp hồ sơ" giống hệt nhau, không biết là dự án năm nào. `labelOf` có sẵn cho việc này | `views/Docs.tsx`: `ProjectDocs`, `JobRow`, `Add` | Hồ sơ, mở lần lượt ba dòng "Gạch men Bình Minh" |
| G-20 | Thấp | Tên dài không có dấu cách: ở cửa sổ 768 cột Hồ sơ co còn một chữ mỗi dòng, tên máy đè lên nút Gỡ | `docs.css`, `views/Phones.tsx` | Tên công ty 80 chữ viết liền, mở Hồ sơ |
| G-21 | Thấp | Lẫn hai cách đặt dấu: "khóa" 13 chỗ, "khoá" 177 chỗ. Màn hình khoá ghi "Mở khóa", trang Tài khoản ghi "Đã khoá" | `views/Lock.tsx`, `views/Personal.tsx`, `personal.ts` | Tìm "khóa" trong `src` |
| G-22 | Thấp | Không tải được danh sách tài khoản thì chỉ có câu báo, không có nút Thử lại, phải sang trang khác rồi quay lại | `views/Accounts.tsx`: `load` | Làm hỏng hàm `users`, mở Tài khoản |
| G-23 | Thấp | Ô gõ số nối điện thoại định rộng 6 chữ nhưng kéo hết bề ngang, vì `styles.css` nạp sau đè `width` | `account.css`, `.pair-type input` | Nối điện thoại, tới bước gõ số |

## Nghi ngờ, chưa chứng minh được

- **N-01**: nhân viên thấy số "dự án có mốc trễ" đếm theo việc của mình, còn danh sách mở ra lọc theo dự án của mình. Dự án mình hỗ trợ mà việc trễ thuộc bộ phận khác thì có thể lệch. Dữ liệu mẫu không có trường hợp này (`Overview.tsx`, `behind`).
- **N-02**: Chiếu TV tự cuộn mượt kể cả khi máy đặt giảm chuyển động, và đồng hồ nằm trong vùng `role="status"` nên trình đọc màn hình có thể đọc mỗi phút. Mới đọc mã (`Tv.tsx`).
- **N-03**: mục thông báo của một dự án vừa bị xoá hiện là nút "Dự án", bấm không ra gì. Máy chủ lọc trước nên có thể không bao giờ gặp. Mới đọc mã (`Bell.tsx`, `company`).

## Đề xuất, cần chủ dự án duyệt

- **D-02**, đã duyệt ngày 30/12/2026, làm trong [#136](https://github.com/minhz99/Gantto/pull/136): "Cấp mật khẩu tạm mới" ở Sửa tài khoản chạy ngay khi bấm, không hỏi lại. Người kia bị đăng xuất ở mọi máy và mật khẩu cũ hết dùng, không hoàn tác được. Nút nằm cùng hàng với Lưu nên dễ bấm nhầm. Giờ hỏi lại tại chỗ như nút xoá.
- **D-03**, đã duyệt ngày 30/12/2026, làm trong [#136](https://github.com/minhz99/Gantto/pull/136): nút "Tạo lời mời" và "Huỷ lời mời" nằm bên trái chân hộp thoại, mọi nút chính khác nằm bên phải.
- **D-01**, đã duyệt ngày 30/12/2026, làm trong bản 1.8.22: nút trên điện thoại ghi "Chấm cả ngày: Chấm công", lặp từ. Đổi thành tên loại công rồi tới "cả ngày": "Chấm công cả ngày", "Công tác cả ngày".

## Báo động giả, đừng báo lại

- axe `label-content-name-mismatch` ở lịch và dải 5 tuần, `target-size` trên biểu đồ Tiến độ: đã xét ở `AUDIT.md`, U-15 và phần Rủi ro còn lại.
- axe `region`, `skip-link`: thanh chọn tài khoản của bản xem thử và liên kết giữa các trang.
- Bản Windows ở 360px tràn ngang 14px với cỡ chữ thường: cửa sổ không thu nhỏ hơn 420px. Trường hợp chữ lớn là G-12.
- Chữ trên thanh chuyến ở lịch điện thoại bị cắt không có dấu ba chấm: thanh chỉ để nhận ra, chạm vào ngày thì hiện đủ tên bên dưới.
- axe `label-content-name-mismatch` ở nút Thông báo: axe ghép chữ và số thành "Thông báo9", tên đọc được là "Thông báo, 9 mục mới", vẫn bắt đầu bằng đúng chữ trên nút. `empty-table-header` ở Hồ sơ: cột nút đã có `aria-label`.
- Liên kết và nút xếp thứ tự trong bảng Nhân sự, thẻ nhắc cao 20 đến 21px: khoảng cách giữa các dòng đủ nên không phạm WCAG 2.5.8, axe cũng không báo. Màn cảm ứng đã có cỡ riêng.
- Kịch bản tự động chép chữ từ hai trang chạy song song có thể đọc nhầm của nhau, vì chung bộ nhớ tạm. Phần chép phải thử riêng.
- Kịch bản tự động bấm hai lần rời nhau vẫn xoá được: đó là hai cú bấm riêng (`event.detail` bằng 1), người dùng thật bấm đúp thì cú sau bằng 2. Thử bấm đúp phải dùng chuột thật hoặc gửi `clickCount: 2`.

## Cách kiểm

- Giao diện: React 19, CSS thuần với biến màu trong `src/styles.css`, tiếng Việt, sáng và tối theo máy hoặc chọn tay. Không có thư viện UI.
- Bản xem thử theo vai (`npm run build:vai`) cho phần Windows. Bản web, đăng nhập và lỗi mạng: dựng tạm ngoài repo với `__WEB__`, `__DEMO__` và nơi lưu giả `src/demo.ts`. Không kết nối tới công ty nào.
- Trạng thái đang chờ, lỗi, tên dài, máy lưu tắt: dựng tạm bản theo vai ngoài repo, bọc `demo` trong một Proxy để làm chậm hoặc làm hỏng từng hàm. Màn hình vào công ty: dùng thẳng `dist-app`, `dist-admin`, chặn `supabase.co` rồi trả lời giả.
- Bề rộng 360, 768, 1440, thêm 1360 (cửa sổ mặc định) và 420 (nhỏ nhất) cho bản Windows. Sáng và tối.
- Chưa thử được: ứng dụng Windows thật, iPhone, Android, trình đọc màn hình thật, máy ảnh quét mã QR, thông báo đẩy thật.

## Mốc kiểm tra

Ở `9720e9c`, trước khi sửa: type-check, lint, 6 bản dựng đạt, 449/449 test. Quét 168 lượt trang: không lỗi console, không yêu cầu mạng hỏng, không trang nào tràn ngang ở cỡ dùng thật.

Gộp thử cả bốn nhánh sửa: không xung đột, 454/454 test, các bản dựng đạt, 168 lượt trang như cũ. `npm run test:sim` do CI chạy.

Lần 2, ở `cb418a1`: lint, 6 bản dựng đạt, 456/456 test. Gộp thử bốn nhánh sửa: không xung đột, 462/462 test, các bản dựng đạt, 72 lượt trang trước và sau không có lỗi mới.

## Nhật ký

- 30/12/2026: lần đầu. Lập danh sách 62 màn hình, kiểm 29 màn hình thuộc luồng chính. Sửa G-01 đến G-05, ghi G-06 đến G-13.
- 30/12/2026: gộp PR #126 đến #129. Chủ dự án duyệt D-01 và cho ra bản 1.8.22.
- 30/12/2026, lần 2: kiểm M23 đến M25 vì code vừa đổi, và 10 màn hình mới. Hết mức A. Sửa G-06, G-12, G-14, G-15, G-16, ghi G-17 đến G-23, D-02, D-03.
- 30/12/2026: chủ dự án duyệt D-02, D-03. Gộp PR #132 đến #135, rồi #136, ra bản 1.8.23.
