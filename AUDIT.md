# Kiểm toán UI/UX và mã nguồn Gantto

Bắt đầu 30/12/2026 (giờ Việt Nam) trên commit `e68a0a3`, bản 1.8.18. Số dòng trong bảng là số dòng ở commit đó.

## Cách làm

- Đọc mã trong `src/`, hàm `supabase/functions/accounts`, cấu hình và phần Rust của `src-tauri/`, bộ thử `sim/`, CI. Các file SQL trong `supabase/migrations` **không** đọc từng dòng, chỉ dựa vào bộ test phân quyền có sẵn.
- Mở thật bằng Chromium: bản xem thử theo ba vai trò (`build:vai`), bản dùng dữ liệu trình duyệt (`build`), và một bản web giả lập điện thoại dựng tạm ngoài repo. Cỡ 1360, 420, 390 và 320 px, nền sáng và tối.
- Chạy axe-core (WCAG 2.0 đến 2.2, mức A và AA), ESLint kèm luật React Hooks và jsx-a11y, jscpd. Các công cụ này nằm ngoài repo.
- Mỗi vấn đề dưới đây đều đã tái hiện trong trình duyệt hoặc chỉ ra được đúng dòng mã. Cột bằng chứng ghi rõ là loại nào.

**Mức độ.** P0: mất hoặc lộ dữ liệu hàng loạt, không dùng được. P1: thao tác hằng ngày ghi sai hoặc làm mất dữ liệu mà không báo, hoặc vi phạm WCAG mức A ở hầu hết các luồng. P2: gây hiểu nhầm, vi phạm AA hoặc A ở một chỗ, thiếu lưới an toàn. P3: nhỏ.

## Mốc ban đầu

| Kiểm tra | Kết quả |
|---|---|
| Type-check (`tsc --noEmit`) | Đạt |
| Dựng `build`, `build:app`, `build:admin`, `build:web`, `build:vai`, `build:xemthu` | Đạt cả 6, có cảnh báo gói lớn hơn 500 kB |
| `npm run mcp`, `deno check` hàm accounts | Đạt |
| `npm test` | 414/414 test, 60/60 file |
| `npm run test:sim` (Docker) | 37/37 test, 5/5 file |
| `npm audit` | 0 lỗ hổng |
| Lint | **Không có**: dự án không cấu hình công cụ lint nào (xem T-02) |
| axe-core, 108 lượt trang | 0 lỗi tương phản chữ, 0 lỗi console. Các lỗi khác đã đưa vào bảng |

## Vấn đề

Không tìm thấy vấn đề P0.

### P1

| Mã | Vấn đề | Chỗ | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| L-01 | Để phần mềm mở qua đêm thì màn hình vẫn coi hôm qua là "hôm nay", vì không có gì vẽ lại khi sang ngày mới. Trên điện thoại, chấm ở ô "Hôm nay" là **ghi công cho ngày hôm qua** | `src/views/Punch.tsx:22,32`, `src/views/Web.tsx:51`, `src/App.tsx:55` | Trình duyệt, đồng hồ giả: mở lúc 23:50 ngày 30/12, quay lại lúc 07:50 ngày 31/12 vẫn thấy "Hôm nay T4 30/12". Bấm "Chấm cả ngày" xong mới hiện "Hôm nay T5 31/12, Chưa chấm", còn công đã vào ngày 30 | **Đã sửa**, vòng 1 |
| U-01 | Đóng hộp thoại nào cũng mất vị trí con trỏ: focus rơi về `body`, người dùng bàn phím và trình đọc màn hình phải đi lại từ đầu trang (WCAG 2.4.3, mức A) | `src/ui.tsx:21-27`, `src/views/Finder.tsx:44`, `src/views/Lock.tsx:29` | Trình duyệt: Enter ở tên dự án, Esc, `document.activeElement` là `body`. Giống hệt với Cài đặt, tìm nhanh, và trên bản web | **Đã sửa**, vòng 2 |
| U-02 | Đổi ngày bằng lịch hoặc đổi màu rồi bấm Esc thì **mất thay đổi mà không hỏi**, dù hộp thoại có khai `guard`. Biểu mẫu nhóm người xem, tài khoản và chuyển quyền thì không khai `guard` nên gõ dở cũng mất | `src/views/StepForm.tsx:85,125`, `src/views/AssignForm.tsx:49`, `src/views/GroupsForm.tsx:23`, `src/views/Accounts.tsx:92,126` | Trình duyệt: mốc 30/12 đổi thành 10/12 bằng lịch, Esc, hộp thoại đóng, không có câu hỏi. Lặp lại được với màu mốc, phân công nhóm, nhóm người xem, thêm tài khoản. Nguyên nhân: `Modal` chỉ nhận biết sửa đổi qua sự kiện `input`, còn lịch và bảng màu là nút bấm nên phải truyền `dirty` | **Đã sửa**, vòng 3 |

### P2

| Mã | Vấn đề | Chỗ | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| U-03 | Đang mở lịch chọn ngày mà bấm Esc thì đóng luôn cả biểu mẫu, không phải chỉ đóng lịch | `src/ui.tsx:104` | Trình duyệt: mở lịch trong hộp Mốc, Esc, không còn hộp thoại nào. Chỉ `.cal` nghe Esc, còn focus đang ở nút mở lịch | **Đã sửa**, vòng 3 |
| U-04 | Nút vừa bấm biến mất thì focus rơi về `body`: "Sửa tiếp", "Giữ lại", chọn khách hàng, đánh dấu xong ở Việc cần theo dõi, xoá một dòng mốc | `src/ui.tsx:45,66`, `src/views/CustomerPicker.tsx:14`, `src/views/Work.tsx:34`, `src/views/ProjectForm.tsx:135` | Trình duyệt, cả năm trường hợp | **Đã sửa**, vòng 2. Phần xoá một dòng trong danh sách tách ra U-20 |
| U-05 | Mất mạng bị báo thành chưa cài: "Người quản trị chưa bật thông báo đẩy", "Công ty chưa cài kết nối MCP". Người dùng đi báo quản trị nhầm | `src/views/Notify.tsx:41`, `src/views/Claude.tsx:14` | Đọc mã: mọi lỗi của `pushKey()` thành khoá rỗng, `fetch` hỏng thành danh sách rỗng, và rỗng nghĩa là chưa cài | **Đã sửa**, vòng 1 |
| U-06 | Trạng thái rỗng nói sai hoặc không nói gì: công ty chưa có dự án thì báo "không khớp bộ lọc", tìm không ra chuyến thì báo "Chưa có chuyến nào", trang Hồ sơ và Lịch tìm không ra thì để trống | `src/views/Projects.tsx:168`, `src/views/People.tsx:62`, `src/views/Customers.tsx:25`, `src/views/TripViews.tsx:67,124`, `src/views/Docs.tsx:51`, `src/views/Attendance.tsx:159` | Trình duyệt, với dữ liệu trống và với chữ tìm `zzzzqq` | **Đã sửa**, vòng 5. Sửa luôn câu tương tự ở Theo người và Tải công việc |
| U-07 | Lúc đang tải không có dấu hiệu gì. Riêng trang Hồ sơ hiện mọi dự án như thể chưa có hồ sơ nào | `src/views/Accounts.tsx:43`, `src/views/Docs.tsx:51`, `src/views/Storage.tsx:32,91`, `src/views/Backup.tsx:41` | Đọc mã: `users`, `use`, `list` là `null` thì không vẽ gì, `d` rỗng thì danh sách là `[]` | **Đã sửa**, vòng 5 |
| U-08 | Hai ô ngày của ngày lễ không có tên, trình đọc màn hình đọc cả hai là "dd/mm/yyyy" (WCAG 4.1.2, 3.3.2) | `src/views/Settings.tsx:145-146` | Trình duyệt: `labels.length = 0`, không có `aria-label`. Tên cột nằm trong phần `aria-hidden` | **Đã sửa**, vòng 3 |
| U-09 | Viền ô nhập nhạt hơn mức cần: 1,37:1 ở nền sáng, 1,53:1 ở nền tối, chuẩn là 3:1 (WCAG 1.4.11, mức AA) | `src/styles.css:10,52` | Tính từ mã màu `--line` trên `--card` | **Đã sửa**, vòng 6, chủ dự án đã xem ảnh trước sau và đồng ý |
| L-02 | Ghi được ngày xong ở tương lai trên giao diện, trong khi công cụ MCP từ chối | `src/views/StepForm.tsx:92`, `src/mcp/tools.ts:375` | Trình duyệt: ghi xong ngày 01/01/2030, lưu được. Mốc thành "Đã xong" và kéo tới năm 2030 | **Đã sửa**, vòng 5 |
| T-01 | Không có test nào cho giao diện: 0 file test trong `src/views`, `ui.tsx`, `menu.tsx` (phần hiển thị), `App.tsx`. Các lỗi P1 ở trên vì vậy không bị phát hiện | `src/views/` | Liệt kê file. Dự án chưa có thư viện giả lập DOM | **Đã sửa**, vòng 4. Mới phủ phần dùng chung và ba biểu mẫu |
| T-02 | Không có lint, nhưng mã có 14 dòng `eslint-disable`. Chạy thử ngoài repo ra 5 cảnh báo `exhaustive-deps`, chưa cái nào gây lỗi thật | `package.json` | `grep eslint-disable src`, ESLint chạy ngoài repo | **Đã sửa**, vòng 4, dùng oxlint |

### P3

| Mã | Vấn đề | Chỗ | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| U-10 | Số ở cột Dự án của bảng Hôm nay khác với danh sách nó mở ra (12 trên 14 người), vì cột đếm dự án đang phụ trách còn danh sách gồm cả nơi chỉ tham gia | `src/views/Team.tsx:31,37` | Trình duyệt, ví dụ Lê Hữu Phúc 3 và 9 | **Đã sửa**, vòng 7 |
| U-11 | Chữ trên nút "Chọn khách hàng" không có trong tên đọc được "Khách hàng: chưa chọn" (WCAG 2.5.3) | `src/views/CustomerPicker.tsx:18` | axe | **Đã sửa**, vòng 7 |
| U-12 | Tìm nhanh không ra kết quả thì `listbox` rỗng và câu "Không tìm thấy" không được đọc lên | `src/views/Finder.tsx:81,88` | axe | **Đã sửa**, vòng 7 |
| U-13 | Bản web thiếu tiêu đề trang ẩn mà bản máy tính có, nên trang Dự án và Lịch nhảy từ h1 sang h3 | `src/views/Web.tsx:78`, đối chiếu `src/App.tsx:163` | axe, trình duyệt | **Đã sửa**, vòng 7 |
| U-14 | Cửa sổ hẹp dưới 520 px: dải chú giải cuộn ngang nhưng không khai là nhận bàn phím | `src/styles.css:568` | axe | **Đã sửa**, vòng 7 |
| U-15 | Ô trên biểu đồ thời gian hẹp hơn 24 px khi thu nhỏ (WCAG 2.5.8). Co giãn được và có đường khác tới cùng chức năng nên thuộc trường hợp ngoại lệ | `src/views/Gantt.tsx:185`, `src/views/ByProject.tsx:55` | axe | **Giữ nguyên**, vòng 7. Đo lại: chọn "Tháng" thì ô rộng 33,5 px, và nút Phân công nhóm trên cùng trang mở cùng biểu mẫu |
| U-16 | Thẻ trong Cài đặt cá nhân khai `tablist` nhưng không đi bằng phím mũi tên như thẻ trong biểu mẫu dự án | `src/views/Personal.tsx:27`, `src/views/ProjectForm.tsx:149` | Đọc mã | **Đã sửa**, vòng 7 |
| U-17 | Tên của mọi ô ngày bị lẫn chữ của nút lịch: "Từ ngày Chọn trên lịch", mở lịch thì thêm "Chọn ngày" | `src/ui.tsx:95,186` | Cây trợ năng của trình duyệt | **Đã sửa**, vòng 7 |
| U-18 | Chép không được thì không báo gì | `src/ui.tsx:204`, `src/actions.tsx:25` | Đọc mã | **Đã sửa**, vòng 7 |
| U-19 | Xoá việc trong hộp Phân công không hỏi lại như nơi khác, "Điền ngày trống theo lịch" không báo đã điền bao nhiêu. Cả hai còn Hoàn tác được | `src/views/AssignForm.tsx:52`, `src/views/Attendance.tsx:140` | Đọc mã | **Đã sửa**, vòng 7 |
| U-20 | Xoá một dòng trong danh sách sửa được (mốc, thiết bị, số liệu, các dòng trong Cài đặt) thì focus rơi về đầu hộp thoại hoặc đầu trang | `src/views/ProjectForm.tsx:135`, `src/views/DataList.tsx:16`, `src/views/TripForm.tsx:104`, `src/views/Rows.tsx:51` | Trình duyệt với dòng mốc, đọc mã với các chỗ còn lại | **Đã sửa**, vòng 7 |
| U-21 | Mốc và hạn trên biểu đồ Tiến độ có tên đọc được khác chữ hiện cạnh nó: thấy "In BC 25/12", tên là "In BC, trễ, dự kiến 25/12/2026". Ra lệnh bằng giọng nói theo chữ trên màn hình thì không trúng (WCAG 2.5.3). Tìm ra ở vòng 7, lần kiểm đầu đã bỏ sót | `src/views/Gantt.tsx:179,187` | Trình duyệt: so chữ hiện với tên đọc được của mọi nút | **Đã sửa**, vòng 7 |
| C-01 | Hai hàm chép y nguyên: `initials`, `cleanStep`. Ngoài ra mã gần như không trùng (jscpd 0,17% số dòng) | `src/views/ByPerson.tsx:18` và `src/settings.ts:89`, `src/views/StepForm.tsx:12` và `src/mcp/tools.ts:101` | jscpd, đọc mã | **Đã sửa**, vòng 7 |
| C-02 | Mọi trang nằm trong một gói: bản web 496 kB (162 kB nén) phải tải trước khi thấy gì | `vite.config.ts` | Kết quả dựng | **Giảm được 4,5%**, vòng 7. Phần tách trang không làm, lý do ở nhật ký |
| S-01 | CI chạy `deno@2` không ghim phiên bản đủ. Bước này không có secret nào | `.github/workflows/test.yml:20` | Đọc cấu hình | **Đã sửa**, vòng 7 |

### Đã kiểm và không thấy vấn đề

- **Bảo mật**: CSP chặt ở cả ứng dụng và bản web, quyền file của Tauri giới hạn theo thư mục, hàm `accounts`, `mcp`, `push` kiểm quyền trước khi làm, tên file từ máy khác được làm sạch, thông báo đẩy chỉ gửi tới máy chủ đã biết. Quét mã nguồn không thấy secret thật, chỉ có khoá mẫu trong bộ thử và khoá công khai.
- **Hiệu năng**: với 600 dự án, 60 người, 4.000 lượt lịch, 12.000 buổi công, mở trang chậm nhất 257 ms (đo một lần, lúc trang mở lần đầu), gõ tìm 62 ms, co giãn biểu đồ 83 ms.
- **Responsive**: 320, 390 và 420 px không trang nào cuộn ngang. Tên khách hàng dài hơn 190 chữ không khoảng trắng không làm vỡ trang.
- **Số liệu**: sáu con số đầu trang Tổng quan khớp với danh sách mở ra, ở cả hai vai trò.

## Nhật ký các vòng

### Vòng 1: L-01, U-05

- `src/day.ts` (mới): `useToday()` xem ngày mỗi phút và ngay khi trang hiện lại, vì máy ngủ thì hẹn giờ đứng yên. `App` và `Web` gọi hàm này nên cả trang vẽ lại khi sang ngày mới. Có test trong `src/day.test.ts`.
- `src/views/Notify.tsx`, `src/views/Claude.tsx`: hỏi không được thì báo lỗi kết nối, chỉ khi máy chủ trả lời rõ ràng mới nói là chưa cài.
- Trình duyệt: mở lại lúc 07:50 ngày 31/12 thấy "Hôm nay T5 31/12", bấm chấm thì công vào đúng ngày 31. Biểu mẫu đang gõ dở qua nửa đêm vẫn còn nguyên chữ. Mất mạng thì thấy "Không kết nối được Supabase", có nút Thử lại ở phần Thông báo.
- Kiểm tra: type-check, 6 bản dựng, `mcp`, `deno check` đạt. 416/416 test (thêm 2).

### Vòng 2: U-01, U-04

- `src/ui.tsx`: hook `useReturn()` nhớ chỗ đứng trước khi mở và đưa con trỏ về đó. Dùng cho mọi hộp thoại qua `Modal`, và cho tìm nhanh, màn hình khoá, khung chụp ảnh.
- "Sửa tiếp" về đúng ô đang gõ, "Giữ lại" về nút xoá, chọn khách hàng xong về ô khách hàng.
- `src/views/Work.tsx`: đánh dấu xong thì con trỏ sang việc kế tiếp. Giữ phím Enter không đánh dấu hàng loạt.
- Trình duyệt: 16 kịch bản bằng bàn phím và cảm ứng đều đạt, gồm hộp thoại lồng nhau, mở từ menu, mở khoá màn hình. Các kịch bản vòng 1 vẫn đạt, axe không có lỗi mới.
- Kiểm tra: type-check, 6 bản dựng, `mcp`, `deno check` đạt. 416/416 test.
- Bộ mô phỏng nhiều người dùng: lần đầu hỏng 1/37 test vì quá 60 giây, đúng lúc máy đang chạy cùng lúc bộ kiểm tra và ba trình duyệt. Chạy lại một mình trên mã của vòng 1 và 2 thì 37/37, test đó mất 33 giây.

### Vòng 3: U-02, U-03, U-08

- Các biểu mẫu Mốc, Thêm mốc, Phân công, Nhóm người xem truyền `dirty` như biểu mẫu dự án vẫn làm. Biểu mẫu nhóm, tài khoản, chuyển quyền khai thêm `guard`. Chưa sửa gì thì vẫn đóng luôn, không hỏi thừa.
- `src/ui.tsx`: Esc khi lịch đang mở chỉ đóng lịch, con trỏ về ô ngày. Bấm Esc lần nữa mới đóng hộp thoại.
- `DateInput` nhận `label`, dùng cho hai ô ngày của ngày lễ trong Cài đặt.
- Trình duyệt: 23 kịch bản đều đạt, gồm cả trường hợp ngược (chưa sửa thì không hỏi, lưu xong không hỏi). Kịch bản của vòng 1 và 2 vẫn đạt.
- Kiểm tra: type-check, 6 bản dựng, `mcp`, `deno check` đạt. 416/416 test.

### Vòng 4: T-01, T-02

Chủ dự án đã đồng ý thêm công cụ. Trước đó đã gộp `main` (PR #112) vào nhánh, không xung đột.

- **Test giao diện**: thêm `happy-dom` làm trang giả, `src/testui.ts` là vài hàm bấm, gõ, tìm nút. 12 test trong `src/ui.test.tsx` và `src/forms.test.tsx` phủ phần đã sửa ở vòng 1 đến 3: trả con trỏ, hỏi lại khi chưa lưu, "Sửa tiếp", Esc trên lịch, nút xoá, sang ngày mới, và ba biểu mẫu thật.
- Đã thử làm hỏng từng bản sửa (6 kiểu): kiểu nào test cũng báo.
- **Lint**: `npm run lint`, chạy trong CI. Dùng oxlint vì `typescript-eslint` chưa cài được cùng TypeScript 7 (npm báo xung đột). Luật nào bật là phải sạch, luật nào tắt có ghi lý do trong `.oxlintrc.json`.
- Dọn phần lint chỉ ra: ba hàm tên `use...` mà không phải hook được đổi tên, bốn danh sách phụ thuộc của `useEffect` viết lại cho rõ, không đổi hành vi. Bốn chỗ giữ nguyên có ghi lý do tại dòng. Đã thử bằng trình duyệt chỗ dễ nghi nhất: 36/36 chuyến trên bảng Theo người mở được bằng phím Menu và Shift+F10.
- Kiểm tra: type-check, lint, 6 bản dựng, `mcp`, `deno check` đạt, `npm ci` sạch, `npm audit` 0. 423/423 test. PR #112 bỏ 5 test cùng các file SQL cũ, vòng này thêm 12.

### Vòng 5: U-06, U-07, L-02

- **Trạng thái rỗng**: chưa có dữ liệu thì nói "Chưa có...", tìm hay lọc không ra thì nói "Không có... khớp". Lịch công tác tìm không ra thì báo ngay trên lịch, kể cả khi chuyến khớp nằm ngoài những tuần đang xem. Dùng kiểu `empty-note` có sẵn.
- **Đang tải**: Tài khoản, Sao lưu, Hồ sơ hiện "Đang mở...", các khung trong Lưu trữ hiện thẻ "Đang kiểm tra" như Bản web vẫn làm. Trang Hồ sơ không còn bày dự án ra như chưa có hồ sơ khi chưa tải xong hoặc mất mạng.
- **Ngày xong**: `DateInput` nhận `max`. Ngày xong của mốc không được sau hôm nay, cùng luật với công cụ MCP. Mốc đã lỡ ghi ngày tương lai từ trước thì vẫn mở ra sửa phần khác được.
- Tự xem lại thấy câu "Chưa có ai" của Chấm công nằm giữa bảng rộng nên trôi khỏi màn hình hẹp, đã chuyển xuống dưới bảng.
- Trình duyệt: 20 mục kiểm mới đều đạt (công ty trống, tìm không ra ở máy tính và điện thoại, mạng chậm, mất mạng, gõ và chọn ngày tương lai). Kịch bản của vòng 1 đến 3 vẫn đạt, axe không đổi.
- Kiểm tra: type-check, lint, 6 bản dựng, `mcp`, `deno check` đạt. 428/428 test (thêm 5).

### Vòng 6: U-09

- `src/styles.css`: màu mới `--field` cho viền ô nhập, ô chọn, ô chữ dài, và nút chọn khách hàng, chọn người vì chúng trông như ô nhập và nằm cùng hàng. Nút bấm, khung và đường kẻ bảng giữ `--line`.
- Ô bị khoá giữ viền nhạt để thấy ngay là không sửa được. Ô nhập sai vẫn viền đỏ. Ô của tìm nhanh không có khung nên không đổi.
- Trình duyệt: đo 236 ô sửa được ở nền sáng và tối, trên máy tính và điện thoại, thấp nhất 3,25:1 (trước là 1,37:1 và 1,53:1). Đã xem ảnh biểu mẫu dự án, biểu mẫu của nhân viên có ô bị khoá, Cài đặt công ty và lịch trên điện thoại.
- `src/styles.test.ts` tính độ tương phản từ mã màu, nên sau này đổi màu nền hay màu viền mà không đủ 3:1 thì test báo.
- Kiểm tra: type-check, lint, 6 bản dựng, `mcp`, `deno check` đạt. 429/429 test. Kịch bản của các vòng trước vẫn đạt, axe không đổi.

### Vòng 7: các vấn đề P3

- **U-10**: có hai cách đếm khác nhau. Nhân sự đếm mọi dự án đang phụ trách, bảng Hôm nay đếm dự án còn phải làm báo cáo để so với mức tối đa. Mỗi con số giờ mở đúng danh sách đã đếm, bằng mục lọc riêng chỉ hiện khi mở từ con số đó. Lần sửa đầu dùng chung một mục nên sai ở trang Nhân sự, kịch bản trình duyệt bắt được và đã sửa.
- **U-11, U-12, U-13, U-17**: tên nút chọn khách hàng, dòng "Không tìm thấy" của tìm nhanh, tiêu đề ẩn của hai trang trên bản web, tên ô ngày.
- **U-14**: dải chú giải ở cửa sổ hẹp xuống dòng như bản điện thoại vẫn làm, thay cho cuộn ngang không có thanh cuộn.
- **U-16**: `tabKeys` dùng chung cho Cài đặt cá nhân và biểu mẫu dự án, thay cho đoạn mã riêng của biểu mẫu dự án.
- **U-18**: chép không được thì nút đổi thành "Máy không cho chép", chép từ menu thì báo ở góc dưới.
- **U-19**: xoá việc trong hộp Phân công hỏi lại bằng nút có sẵn. "Điền ngày trống theo lịch" báo số ngày đã điền kèm nút Hoàn tác, không còn gì để điền thì nói vậy.
- **U-20**: `dropRow` đưa con trỏ sang dòng kế, hết dòng thì về nút thêm. Dùng cho mốc, thiết bị, số liệu, vai trò, nhóm người xem, việc trong ngày và mọi danh sách trong Cài đặt.
- **U-21**: tìm ra khi rà lại các lỗi axe còn báo. Tên của mốc và hạn giờ bắt đầu bằng đúng chữ hiện trên biểu đồ, thêm năm và tình trạng.
- **C-01**: `initials` và `cleanStep` còn một bản.
- **C-02**: bản web không còn tải thư viện vẽ mã QR mà nó không dùng, 162,0 xuống 154,7 kB nén. Không tách theo trang: đo thử chỉ bớt thêm khoảng 1 kB vì các trang dùng chung gần hết mã, trong khi thứ tự CSS thay đổi nên dễ lệch giao diện. Bản web giữ sẵn các file trên máy nên chỉ tải lại khi có bản mới.
- **S-01**: CI ghim `deno@2.9.10`. Từ nay muốn lên bản mới phải tự đổi số này.
- Trình duyệt: 37 mục kiểm mới đều đạt, chạy riêng ba lượt. Có một lượt chạy chung với bộ test bị hết giờ chờ ở 4 mục vì máy quá tải. Kịch bản của các vòng trước vẫn đạt. Mã QR nối điện thoại vẫn vẽ được. Đã thử làm hỏng 7 bản sửa, kiểu nào test cũng báo.
- Kiểm tra: type-check, lint, 6 bản dựng, `mcp`, `deno check` đạt. 437/437 test (thêm 8).

## Kết quả

Hết P0 và P1 sau vòng 3. Chủ dự án đồng ý làm tiếp nên thêm vòng 4 đến 6 cho các vấn đề P2 và vòng 7 cho P3. Không vòng nào phải hoàn tác.

| | Mốc ban đầu | Sau vòng 7 |
|---|---|---|
| Vấn đề P0 / P1 còn lại | 0 / 3 | 0 / 0 |
| Vấn đề P2 còn lại | 10 | 0 |
| Vấn đề P3 | 15, kể cả U-21 tìm ra sau | 13 đã sửa, 1 sửa một phần (C-02), 1 giữ nguyên có lý do (U-15) |
| Type-check, 6 bản dựng, `mcp`, `deno check` | Đạt | Đạt |
| `npm test` | 414/414 | 437/437. Kiểm toán thêm 28 test (2 ở vòng 1, 12 ở vòng 4, 5 ở vòng 5, 1 ở vòng 6, 8 ở vòng 7), không sửa hay bỏ test có sẵn. PR #112 trên `main` bớt 5 |
| Lint | Không có | Sạch, chạy trong CI |
| `npm run test:sim` | 37/37 | 37/37 trên mã của vòng 3. Từ vòng 4 do CI của PR chạy, mã của vòng 5 và 6 đã đạt |
| axe-core, 108 lượt trang | Mốc | Không có loại lỗi mới. Hết hai loại: vùng cuộn không nhận bàn phím (9 chỗ), nhảy cấp tiêu đề (4 chỗ) |
| Gói chính của bản web, đã nén | 162,0 kB | 154,7 kB |
| Mở trang với 600 dự án (trung vị 4 lần, chạy xen kẽ hai bản) | 74 đến 134 ms | 75 đến 138 ms ở vòng 3, trong khoảng dao động đo. Từ vòng 4 không đo lại |

### Rủi ro còn lại

- **Test giao diện mới phủ một phần**: phần dùng chung trong `ui.tsx`, ba biểu mẫu, và các trạng thái rỗng, đang tải. Trang giả không có bố cục và không tự đưa con trỏ vào hộp thoại như trình duyệt, nên cỡ chữ, tràn khung, thứ tự Tab vẫn phải xem bằng trình duyệt. Kịch bản trình duyệt nằm ngoài repo.
- **Chưa thử trên ứng dụng Windows thật, iPhone, Android và trình đọc màn hình thật.** Mọi kiểm tra giao diện chạy bằng Chromium với dữ liệu mẫu.
- **Các file SQL chưa được đọc từng dòng**, chỉ dựa vào bộ test phân quyền.
- axe vẫn báo 5 loại. Ô hẹp trên biểu đồ là U-15. Ba loại không phải lỗi: thanh chọn tài khoản của bản xem thử, liên kết giữa các trang bị nhầm là liên kết bỏ qua, cột nút chỉ có tên cho trình đọc màn hình. Loại còn lại là tên nút khác chữ hiện trên nút: đã sửa ở biểu đồ Tiến độ, còn giữ ở những ô chỉ đủ chỗ cho số hoặc chữ viết tắt, như "3/5" ở Tải công việc, "TĂC" ở Theo người và dải 5 tuần. Tên ở đó đọc đủ nghĩa, nhưng gọi bằng giọng nói theo chữ viết tắt thì không trúng.
- Bản Gantto cũ và người đã ghi ngày xong ở tương lai từ trước: dữ liệu đó không bị đụng tới, L-02 chỉ chặn lần ghi mới trên giao diện.
