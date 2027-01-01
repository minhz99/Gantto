# KẾ HOẠCH: Nâng cấp giao diện Gantto

TRẠNG THÁI: ĐÃ THI CÔNG

## Mục tiêu

Sửa các lỗi nhìn thấy trên máy tính, dành nhiều chỗ hơn cho biểu đồ và bảng, đưa trang Nhân sự lên ngang các trang khác. Giữ nguyên màu thương hiệu, phông Be Vietnam Pro và giao diện web trên điện thoại.

## Hiện trạng đo được

Đo trên dữ liệu mẫu (23 dự án, 20 người), 6 trang của bản máy tính và 4 trang của bản web giả lập điện thoại.

Đã đạt, không cần làm lại:

- Tương phản chữ đạt chuẩn (từ 4,5:1, chữ lớn từ 3:1) trên 6 trang đo, ở cả giao diện sáng và tối.
- Không trang nào tràn ngang ở bề rộng 1440, 1100 và 375 px.
- Mọi nút và ô nhập trên 6 trang đo đều có tên cho trình đọc màn hình, có viền khi chọn bằng bàn phím, có tôn trọng cài đặt giảm chuyển động.
- Bản web trên điện thoại có thanh điều hướng ở đáy, biểu đồ vừa bề ngang.

Cần sửa:

| Mã | Vấn đề | Số đo hoặc bằng chứng | Mức |
|---|---|---|---|
| L1 | Hai thanh cuộn dọc lồng nhau ở Dự án và Nhân sự | Ở 1440 x 900, trang dài thêm 195 px (Dự án) và 76 px (Nhân sự) dù bảng đã tự cuộn | Cao |
| L2 | Biểu đồ dự án bắt đầu quá thấp | Ở 1100 x 768, biểu đồ bắt đầu từ 313 px, tức 41% chiều cao. Nút “Thêm dự án” và chú giải đều rớt thêm một hàng | Cao |
| L3 | Liên kết trong bảng Nhân sự dùng màu mặc định của trình duyệt | Giao diện tối hiện màu tím nhạt `rgb(158, 158, 255)`, khác `--link` | Cao |
| L4 | Trang Nhân sự không tìm, không lọc, không xếp được | Nút chính nằm bên trái trong khi các trang khác nằm bên phải, mỗi hàng cao khoảng 50 px | Cao |
| L5 | Bảng “Trùng lịch” không nói trùng việc nào | Mọi dòng cùng ghi “Có hai việc không làm cùng ngày được” | Cao |
| L6 | Ngày “28/12” tràn ô ở biểu đồ 5 tuần tới | Chữ rộng 40,2 px, ô rộng 37,9 px | Vừa |
| L7 | Vùng bấm quá nhỏ | Liên kết số trong Nhân sự 8 x 18 px, trong bảng Hôm nay 23 x 18 px, tối thiểu nên là 24 x 24 px | Vừa |
| L8 | Bốn trang chỉ có một tiêu đề là tên phần mềm | Dự án, Điều phối, Chấm công, Nhân sự không có `h2`, cũng không có cách nhảy qua thanh trên | Vừa |
| L9 | Giá trị kiểu dáng rời rạc | 16 giá trị bo góc viết cứng, 8 tầng `z-index` cho lớp nổi viết thẳng số | Thấp |

## Phạm vi file (Coder CHỈ được đụng các file này)

| File | Hành động | Lý do |
|---|---|---|
| `src/styles.css` | sửa | L1, L2, L3, L7, L8, L9 |
| `src/schedule.css` | sửa | L1, đang giữ quy tắc `main > .scroll` |
| `src/gantt.css` | sửa | L2, chú giải |
| `src/ahead.css` | sửa | L6 |
| `src/track.css` | sửa | L7, bảng Hôm nay |
| `src/people.css` | tạo | L4 |
| `src/account.css`, `src/project.css`, `src/setup.css`, `src/shot.css`, `src/web.css` | sửa | L9, chỉ thay số bằng biến |
| `src/views/Ahead.tsx` | sửa | L6 |
| `src/views/Projects.tsx` | sửa | L2, tên góc nhìn |
| `src/views/People.tsx` | sửa | L4 |
| `src/people.ts` | tạo | L4, hàm lọc và xếp tách riêng để kiểm thử |
| `src/views/Overview.tsx` | sửa | L5 |
| `src/logic.ts` | sửa | L5, thêm một hàm |
| `src/App.tsx` | sửa | L8 |

## Thiết kế chi tiết

Mỗi đợt là một PR riêng, trộn được độc lập. Làm theo thứ tự từ 1 đến 5.

### Đợt 1: Sửa lỗi nhỏ (L3, L6, L7)

1. Trong `styles.css`, thêm `:where(a) { color: var(--link); text-underline-offset: 3px }`. Dùng `:where` để độ ưu tiên bằng 0, mọi quy tắc màu đang có vẫn thắng.
2. Trong `Ahead.tsx`, khi ô hiện dạng ngày/tháng thì thẻ `b` nhận lớp `full`. Trong `ahead.css`, `.ahead-date b.full { font-size: var(--fs-xs); white-space: nowrap }`. Bề rộng dự kiến khoảng 34,5 px, vừa ô 37,9 px.
3. Liên kết số trong bảng Nhân sự và bảng Hôm nay: `display: inline-block; min-width: 24px; min-height: 24px`, dùng lề âm để hàng không cao thêm. `.load-name` đặt `min-height: 24px`.

### Đợt 2: Một thanh cuộn, biểu đồ cao hơn (L1, L2)

1. Thay `max-height: calc(100dvh - 84px)` trong `schedule.css` bằng khung cao đúng màn hình, giữ nguyên điều kiện `min-width: 900px` và `min-height: 560px`:

```css
#root:has(> main > .scroll:not([hidden])) { height: 100dvh; display: flex; flex-direction: column }
#root:has(> main > .scroll:not([hidden])) > main { flex: 1; min-height: 0; width: 100%; display: flex; flex-direction: column; overflow-y: auto; padding-bottom: 14px }
#root > main > .scroll { flex: 0 1 auto; min-height: 320px }
#root > main > :not(.scroll) { flex: none }
```

   - Bảng ngắn thì khung ôm vừa nội dung, bảng dài thì chỉ bảng cuộn. Màn hình quá thấp thì `main` cuộn thay cho bảng.
   - Bộ chọn `#root > main` không khớp bản web và chế độ TV vì hai nơi đó bọc `main` trong thẻ khác.
   - `shot.ts` tìm `main > .scroll` để chụp trọn bảng, nên phải chụp thử sau khi sửa.
2. Trong `Projects.tsx`, dùng tên góc nhìn ngắn đã có (`SHORT`) ở mọi bề rộng: “Tiến độ”, “Từng người”, “Bảng”, “Khách hàng”. Giữ tên đầy đủ trong `aria-label` và thêm `title`. `VIEWS` không đổi vì `Finder.tsx` đang dùng.
3. Trong `gantt.css`, `.pg-tools .legend` dùng `font-size: var(--fs-sm)` và `gap: 4px 12px`. Giữ đủ mục chú giải và công tắc “Chú giải màu” đang có.
4. Nếu “Thêm dự án” vẫn rớt hàng ở 1100 px, hạ `flex-basis` của `.tools input` xuống 90px trong khoảng 961 đến 1240 px. Không ẩn nút nào.

### Đợt 3: Trang Nhân sự (L4)

1. `src/people.ts` có hàm thuần:

```ts
export interface PersonRow { p: Person; unit: string; open: number; away: number }
export type PersonSort = { by: 'name' | 'unit' | 'open' | 'away'; down: boolean } | null;
export function pickPeople(rows: PersonRow[], q: string, unit: string, sort: PersonSort): PersonRow[];
```

   - Tìm không phân biệt dấu bằng `plain` trong `customers.ts`, trên tên đầy đủ và tên gọi.
   - Không chọn xếp thì giữ thứ tự hiện tại. Người đã nghỉ việc luôn nằm cuối. Xếp tên theo `localeCompare(…, 'vi')`.
2. Thanh công cụ từ trái sang phải: ô tìm, ô chọn bộ phận, nút “Thêm người” nằm bên phải. Nhớ lựa chọn bằng `useKept`. Người không có quyền sửa vẫn thấy ô tìm và ô bộ phận.
3. Tiêu đề cột bấm để xếp, dùng lại nút `.sort` và `aria-sort` của bảng Dự án. Hai cột “Dự án đang phụ trách” và “Ngày đi trong tháng” chỉ hiện và chỉ xếp được khi có `access.projects`.
4. `people.css`: `.people .link { min-height: 0 }` để hàng còn khoảng 38 px, hai cột số căn phải với `tabular-nums`, người đã nghỉ dùng màu `--mute`. Màn cảm ứng giữ vùng bấm từ 42 px.
5. Không ai khớp thì hiện “Không có ai khớp” bằng `.empty-note` kèm nút “Xoá lọc”.

### Đợt 4: Trùng lịch nói rõ việc trùng (L5)

1. `logic.ts` thêm `clashWork(db: Db, person: string, date: string): Assignment[]`, lấy từ `withTrips(db).assignments`, bỏ các dòng trùng dự án và loại việc.
2. `Overview.tsx` hiện dòng phụ dạng “Dệt Sông Xanh, Văn phòng Hướng Dương”, tên rút gọn bằng `briefName`. Việc không gắn dự án thì hiện tên loại việc. Lý do cũ chuyển vào `title`.
3. Không tìm thấy việc nào thì hiện lại câu lý do cũ. Nhân viên chỉ thấy tên trong phạm vi `db` họ đã nhận, không gọi thêm dữ liệu.

### Đợt 5: Tiếp cận và dọn kiểu dáng (L8, L9)

1. `App.tsx`: thêm `<h2 className="sr">` mang tên trang ở đầu `main` cho các trang chưa có `h2`. Thêm lớp `.sr` ẩn khỏi mắt nhưng trình đọc màn hình vẫn đọc.
2. Nút “Tới nội dung” là phần tử đầu tiên khi nhấn Tab, chỉ hiện khi được chọn, bấm thì chuyển tiêu điểm vào `main` (`tabIndex={-1}`). Phải dùng `button`, không dùng `<a href="#main">`, vì phần sau dấu `#` đang là địa chỉ trang.
3. Không đổi `document.title` theo trang, vì `Web.tsx` và `Pair.tsx` dùng nó làm tên công ty.
4. Biến bo góc: `--r-sm: 4px`, `--r-md: 6px`, `--radius: 8px`, `--r-lg: 10px`, `--r-sheet: 16px`, `--r-pill: 999px`. Quy 3 và 5 về 4, 7 về 6, 9 về 8, 13 và 20 về pill. Giữ 0, 1, 2 px và 50%.
5. Biến tầng cho lớp nổi, giữ nguyên giá trị: `--z-peek: 12`, `--z-due: 15`, `--z-toast: 20`, `--z-shot-done: 21`, `--z-tag: 30`, `--z-shade: 49`, `--z-menu: 50`, `--z-shot: 60`. Thanh đáy của bản web dùng `--z-nav: 20`. Các số từ 1 đến 8 trong bảng giữ nguyên.

## Tiêu chí nghiệm thu (Tester sẽ kiểm tra từng dòng)

- [ ] TC1: `npx tsc --noEmit` không lỗi, `npm test` đạt đủ. Mốc hiện tại là 54 tệp, 376 kiểm thử đều đạt.
- [ ] TC2: Ở 1440 x 900 và 1100 x 768, trang Dự án (Tiến độ, Bảng) và Nhân sự có `documentElement.scrollHeight` không vượt `innerHeight`.
- [ ] TC3: Ở 1100 x 768, biểu đồ dự án bắt đầu cách mép trên không quá 265 px, “Thêm dự án” cùng hàng với ô tìm.
- [ ] TC4 (biên): Cửa sổ 1000 x 560 vẫn cuộn tới được dòng cuối của biểu đồ và bảng chấm công.
- [ ] TC5: Liên kết trong bảng Nhân sự có màu đúng bằng `--link` ở giao diện sáng và tối.
- [ ] TC6: Không ô nào trong 5 tuần tới có `scrollWidth` lớn hơn `clientWidth` ở 1440 px, cỡ chữ Vừa.
- [ ] TC7: Tìm “dang” ra “Dương Hải Đăng”. Tìm chuỗi không có thật thì hiện “Không có ai khớp”.
- [ ] TC8 (biên): Người đã nghỉ việc nằm cuối dù xếp tăng hay giảm.
- [ ] TC9: Mỗi dòng Trùng lịch nêu các việc bị trùng, hoặc câu lý do cũ khi không tìm thấy việc.
- [ ] TC10 (từ chối): Tài khoản nhân viên không thấy nút “Thêm người” và không thấy tên dự án ngoài quyền xem.
- [ ] TC11: Nhấn Tab lần đầu gặp “Tới nội dung”, bấm Enter thì tiêu điểm vào `main` và địa chỉ trang không đổi.
- [ ] TC12: Chụp ảnh trang Dự án và Chấm công ra trọn bảng như trước khi sửa.
- [ ] TC13: Bản web ở 375 px và chế độ TV không đổi bố cục. So ảnh trước và sau.
- [ ] TC14: Đo lại tương phản trên 6 trang, cả sáng và tối, không có chữ nào dưới chuẩn.

## Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Đợt 2 ảnh hưởng mọi trang có bảng lớn, gồm Chấm công, Điều phối, Khách hàng | Tách PR riêng, kiểm từng trang theo TC2, TC4, TC12 |
| Trên cửa sổ thấp, bảng không còn chiếm được cả màn hình bằng cách cuộn thanh công cụ đi | Đợt 2 gồm cả phần thu gọn thanh công cụ. Xem câu hỏi 1 |
| Quy các cỡ bo góc làm lệch 1 đến 2 px ở vài nơi | Để ở đợt cuối, so ảnh trước và sau |

## Ngoài phạm vi

- Đổi bảng màu hoặc phông. Bộ gợi ý của ui-ux-pro-max đề xuất nền tím và Fira Sans, không hợp vì màu đỏ, xanh, cam trong Gantto đang mang nghĩa trạng thái và màu tím đã dùng cho mốc.
- Bố cục bản web trên điện thoại và chế độ TV.
- Thêm thư viện giao diện, gộp các mốc bề rộng màn hình, đổi dữ liệu hay quyền.

## Câu hỏi bỏ ngỏ

1. Đợt 2 có đổi sang một thanh cuộn duy nhất không? Đề xuất: có. Đổi lại, thanh công cụ luôn nằm trên màn hình.
2. Có rút tên góc nhìn trên máy tính thành “Tiến độ” và “Từng người” không? Đề xuất: có.
