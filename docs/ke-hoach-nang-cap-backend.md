# Kế hoạch nâng cấp backend

Phạm vi: `supabase/` (SQL, hàm `accounts`), hàm `mcp` và `push`, lớp nối dữ liệu trong `src/`. Mốc khảo sát: `main` tại `2b71afb`, bản 1.8.16, ngày 29/12/2026.

## 1. Kết luận

Nền tảng hiện tại tốt, không cần viết lại hay đổi công nghệ. Đồng bộ phần thay đổi mất vài mili giây, quyền được chặn trong database, việc nâng cấp có chữ ký và tự so dữ liệu.

Phần đáng nâng cấp là ba chỗ:

1. **Tải thừa:** hàm `push` và `mcp` đọc nhiều dữ liệu hơn mức cần, lượng này tăng theo số năm sử dụng.
2. **Hỏng mà không ai biết:** lịch chạy nền (sao lưu đêm, thông báo đẩy) không có nơi báo lỗi.
3. **Giới hạn bộ nhớ trình duyệt:** bản web giữ toàn bộ dữ liệu trong `localStorage`, chung chỗ với hàng chờ chưa gửi.

## 2. Số đo

Đo bằng Postgres nhúng (PGlite), chạy đủ 39 file SQL, công ty giả lập 30 người. Mỗi năm: 240 dự án, 7.830 buổi chấm công, 1.050 lượt phân công, 480 chuyến.

| Phép đo | 1 năm | 3 năm |
|---|---|---|
| Tải toàn bộ, quản lý dự án | 105 ms, 1.045 KB | 324 ms, 3.138 KB |
| Trong đó chấm công (`duties`) | 592 KB (57%) | 1.784 KB (57%) |
| Tải toàn bộ, nhân viên | 40 ms, 162 KB | 92 ms, 481 KB |
| Tải 10 thay đổi, quản lý / nhân viên | 2 ms / 3 ms | 1 ms / 5 ms |
| Lưu 1 thay đổi | 1 ms | 2 ms |
| Lưu 500 dự án một lần | 485 ms | 353 ms |
| `push_work()` khi **không có** điện thoại nào đăng ký | 23 ms, 365 KB | 58 ms, 1.051 KB |
| Một bản sao lưu trong database | 0,18 MB | 0,46 MB |

Giới hạn của số đo: PGlite không phải Supabase thật nên thời gian chỉ dùng để so sánh. Dung lượng là JSON chưa nén. Mã dòng giả lập ngắn hơn mã thật, nên số thật sẽ lớn hơn.

## 3. Các hạng mục

### Đợt 1: Giảm tải thừa, thấy được lỗi

**B1. `push_work()` dừng sớm khi không có ai nhận**

- Hiện trạng: `pg_cron` gọi 15 phút một lần, 96 lần mỗi ngày, lần nào cũng gói gần cả database. Theo số đo, khoảng 34 MB mỗi ngày ở năm thứ nhất và 99 MB ở năm thứ ba, dù không có điện thoại nào.
- Làm: file SQL mới, dọn `push_subs` như cũ. Nếu không còn đăng ký hợp lệ thì trả `subs: []` và `db` gồm các mảng rỗng, giữ nguyên dạng trả về để hàm `push` bản cũ vẫn chạy.
- Nghiệm thu: không có đăng ký thì kết quả dưới 1 KB, có một đăng ký thì kết quả giống hệt trước.

**B2. Theo dõi việc chạy nền**

- Hiện trạng: `src/push/server.ts` bắt lỗi mà không ghi log. Trang Thông báo đẩy chỉ biết hàm đã cài, không biết lần chạy cuối có thành công. Sao lưu đêm hỏng cũng không có cảnh báo. `private.snapshot('auto')` trả về rỗng khi không có thay đổi, nên không thể dựa vào ngày của bản sao lưu cuối để kết luận là hỏng.
- Làm:
  - Bảng `private.beats (name, ok_at, fail_at, note)`. Sao lưu đêm ghi vào sau mỗi lần chạy, kể cả khi không có gì mới. `push_done()` ghi khi xong lượt, trong đó lượt không có người nhận do `push_work()` ghi.
  - Hàm `public.health()` chỉ cho quản trị: các mốc trên, dung lượng database, ước lượng cỡ của một lần tải toàn bộ, số dòng lịch sử chưa chuyển.
  - Hàm `push` ghi `console.error` với tên bước và mã lỗi, không ghi endpoint, khoá hay nội dung thông báo.
  - Gantto Admin cảnh báo khi sao lưu quá 48 giờ hoặc thông báo đẩy quá 1 giờ không chạy. Chưa bật thông báo đẩy thì không cảnh báo.
- Nghiệm thu: thử đủ ba trạng thái chạy tốt, hỏng, chưa bật. Nhân viên và điện thoại gọi `health()` bị từ chối.

**B3. Hàm `mcp` thôi tải chấm công**

- Hiện trạng: gần như mỗi lần Claude hoặc ChatGPT gọi một công cụ là một lần `pull()` toàn bộ. Không thấy công cụ nào đọc trực tiếp `duties`, trong khi phần này chiếm 57%.
- Làm: hàm `public.claude_pull()` chạy bằng quyền người gọi (`security invoker`), trả như `pull()` toàn bộ nhưng `duties` là mảng rỗng. `src/mcp/api.ts` gọi hàm này, database chưa nâng cấp thì quay về `pull()`.
- Trước khi làm: viết test cho mọi công cụ, so kết quả khi có và không có `duties`. Công cụ nào khác kết quả thì giữ `pull()`.
- Nghiệm thu: cùng một tài khoản, mọi bảng khác giống hệt `pull()`, với cả ba vai.
- Phụ thuộc: phiên kiểm toán đang sửa `src/mcp/server.ts` và `src/mcp/tools.ts`, phải chờ phần đó vào `main`.

### Đợt 2: Lưới an toàn khi sửa backend

**B4. Bản chụp schema trong repo**

- Hiện trạng: 39 file SQL, một hàm có thể được định nghĩa lại ở nhiều file. Muốn biết `pull()` hiện hành phải lần theo cả chuỗi.
- Làm: `scripts/schema.mjs` chạy mọi migration trên PGlite, ghi `supabase/schema.sql` gồm bảng, chỉ mục, trigger, policy, hàm và quyền gọi. Test báo đỏ khi bản chụp lệch với migration.
- Lợi ích: pull request nào đổi quyền hay thân hàm đều thấy ngay khác biệt trước và sau.

**B5. Ngưỡng dung lượng trong CI**

- Làm: test dựng dữ liệu một năm như mục 2, chặn khi `pull()` toàn bộ, `pull()` 10 thay đổi, `push_work()` hoặc `claude_pull()` vượt ngưỡng KB. Không chặn theo mili giây vì máy CI lúc nhanh lúc chậm.
- Nghiệm thu: thêm khoảng dưới 30 giây cho CI.

**B6. Diễn tập thay khoá ký**

- Hiện trạng: `private.release_key()` chứa một khoá cố định, cùng khoá với bộ cài. Khoá này đưa được SQL vào database của mọi công ty, nhưng chưa có test cho việc thay khoá.
- Làm: test trong `supabase/upgrade.test.ts` ký bằng khoá cũ một file SQL đổi `release_key()`, sau đó khoá mới dùng được và khoá cũ bị từ chối. Viết quy trình thay khoá và cất bản dự phòng ngoại tuyến vào `docs/supabase.md`.
- Lưu ý: bộ cài kiểm bằng khoá công khai trong `tauri.conf.json`, phải đổi trong một bản phát hành còn ký bằng khoá cũ.

### Đợt 3: Bản web dùng được lâu dài

**B7. Chuyển bản lưu ngoại tuyến sang IndexedDB**

- Hiện trạng: `src/offline.ts` ghi cả dữ liệu vào `localStorage`, nơi trình duyệt thường chỉ cho khoảng 5 MB mỗi trang. Tài khoản quản lý dự án đã cần 3,2 triệu ký tự ở năm thứ ba. Khi đầy, bản lưu ngừng cập nhật mà không báo, đồng thời hàng chờ (`src/outbox.ts`) có thể không còn chỗ ghi.
- Làm: `remember`, `recall`, `forget` dùng IndexedDB, chuyển bản cũ sang rồi xoá khoá cũ. Hàng chờ và phiên đăng nhập giữ ở `localStorage` vì cần ghi ngay trước khi đóng trang.
- Rủi ro: các hàm này thành bất đồng bộ. Đăng xuất phải chờ xoá xong. Một lượt ghi bắt đầu trước khi đăng xuất không được ghi lại dữ liệu sau đó, dùng biến `turn` sẵn có trong `src/store.ts` để chặn.
- Nghiệm thu: mở lại khi mất mạng với dữ liệu 10 MB, đổi tài khoản, đăng xuất lúc đang ghi, chuyển từ bản cũ, trình duyệt chặn IndexedDB. Thử trên iPhone và Android thật.

### Đợt 4: Phần cần dán mã truy cập

Gom vào một bản phát hành, vì quản trị mỗi công ty phải dán mã Supabase một lần.

**B8. Hàm `accounts`**

- Ghim đúng phiên bản `npm:@supabase/supabase-js`, hiện để `@2` nên mỗi lần cài có thể nhận một bản khác nhau.
- Ghi log bước hỏng và mã lỗi, không ghi email hay mật khẩu.
- Kèm file SQL có dòng đầu `-- @can-ma-truy-cap`.

**B9. Độ dài mật khẩu** (cần bạn quyết định)

- Hiện trạng: `MIN_PASSWORD = 6` trong `src/install.ts`.
- Đề xuất: ít nhất 10 ký tự cho mật khẩu đặt mới. Công ty cũ áp dụng cùng lúc với B8 bằng Management API.
- Trước khi làm: thử trên một dự án Supabase riêng, xác nhận người đang dùng mật khẩu ngắn vẫn đăng nhập được.

### Chờ đủ điều kiện mới làm

**B10. Chỉ tải chấm công gần đây.** Máy chỉ giữ 13 tháng, kỳ cũ hơn tải khi mở. Hạng mục này đụng tới đồng bộ, hoàn tác, xuất file và khôi phục, nên rủi ro cao nhất. Chỉ làm khi `health()` cho thấy một công ty thật có lần tải toàn bộ vượt 5 MB.

**B11. Gỡ `public.board()`.** Ứng dụng hiện tại không còn gọi, nhưng bản cũ có thể còn. Hàm vẫn kiểm quyền nên không gấp. Gỡ khi chắc không còn máy nào dùng bản cũ.

## 4. Thứ tự và cách phát hành

| Đợt | Hạng mục | Quản trị phải làm |
|---|---|---|
| 1 | B1, B2, B3 | Database tự nâng cấp. Bấm **Cập nhật** ở Kết nối MCP và Thông báo đẩy để nhận hàm mới |
| 2 | B4, B5, B6 | Không |
| 3 | B7 | Không, bản web tự lên |
| 4 | B8, B9 | Dán mã truy cập một lần |

Nên làm B4 trước B1 để mọi thay đổi SQL sau đó đều dễ đọc. Mỗi hạng mục một pull request.

## 5. Quy tắc chung

- File SQL mới chỉ thêm, tên lớn hơn `20261229020000_mcp_cai_dat`, không sửa file đã phát hành và không đổi dữ liệu đang có.
- Hàm mới phải `revoke` khỏi `public, anon`, rồi chỉ `grant` cho vai cần dùng. Test với quản trị, quản lý dự án, nhân viên, điện thoại, phiên MCP và người chưa đăng nhập.
- Database mới phải chạy được với ứng dụng cũ, ứng dụng mới phải báo đúng khi gặp database cũ.
- Trước khi gộp: `npm test`, `npm run build:app`, `npm run build:admin`, `npm run mcp`, và `npm run test:sim` trên CI vì cần Docker.
- Quay lui: phát hành thêm một file SQL đặt lại định nghĩa hàm cũ. Không xoá file đã phát hành vì chữ ký nối tiếp nhau.

## 6. Những việc không nên làm

- Đổi khỏi Supabase, thêm GraphQL hoặc máy chủ API riêng: tăng chi phí vận hành cho từng công ty mà không giải quyết vấn đề nào đã đo được.
- Thêm chỉ mục, chia bảng hay bộ nhớ đệm: các truy vấn đang ở mức mili giây.
- Bỏ khoá ghi chung trong `save()`: khoá này giữ thứ tự `seq` cho đồng bộ, mỗi lần lưu chỉ mất 1 đến 2 ms.
