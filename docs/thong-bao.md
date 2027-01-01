# Thông báo đẩy và chấm công trên điện thoại

Bản web trên điện thoại (nối bằng mã QR trong Gantto) xem được dự án và lịch, chấm công hôm nay và hôm qua, và nhận thông báo đẩy.

## Chấm công trên điện thoại

- Mục **Chấm công** ở bản web: hôm nay và hôm qua, mỗi buổi sáng, chiều một lần bấm. Ngày chưa chấm có nút chấm cả ngày theo lịch, ví dụ **Chấm công cả ngày** (chuyến đi, việc xếp theo ngày, mốc), giống nút **Điền ngày trống theo lịch** trên máy tính. Dưới cùng là tháng của mình.
- Nhân viên chỉ chấm công của chính mình. Quản lý dự án chọn được người để chấm. Quản trị không nối được điện thoại.
- Mỗi nhân viên chỉ xem được chấm công của mình. Quản trị bật **Xem chấm công của nhau** trong Cài đặt công ty, phần **Nhân sự và quyền**, thì trang Chấm công trên máy tính hiện cả công ty, người khác chỉ để xem. Điện thoại vẫn chỉ tải công của mình. Database chặn đúng như vậy (`20261227090000_xem_cham_cong.sql`).
- Database chặn: phiên điện thoại chỉ ghi được bảng chấm công, chỉ cho hôm nay và hôm qua theo giờ Việt Nam (`private.phone_days`). Trên máy tính chấm ngày nào cũng được như trước.
- Mất mạng vẫn chấm được: trang mở bằng bản đã giữ trên máy (service worker, `src/sw.js`), công vừa chấm nằm trong hàng chờ trên máy, có mạng thì tự gửi. Buổi đang chờ gửi có nhãn **Đang chờ gửi**.
- Một người, một ngày, một buổi chỉ một dòng. Hai máy cùng chấm một buổi thì máy gửi sau bị báo "Người khác vừa sửa mục này" và thấy công đã có. Dòng trùng có từ trước vẫn giữ, sửa lại buổi đó là gộp thành một.

## Thông báo đẩy

Gửi gì, mỗi ngày nhiều nhất ba thông báo, chỉ từ 6 giờ 30 đến 21 giờ 30, trừ thông báo buổi sáng khi người dùng chọn sớm hơn:

- Buổi sáng, vào giờ người đó chọn (5 đến 10 giờ): mốc đã trễ và sắp tới trong 7 ngày của dự án mình phụ trách hoặc hỗ trợ, kèm thay đổi mới.
- Trong ngày: thay đổi người khác vừa làm ở dự án của mình (như mục Thông báo trên máy tính) và chuyến công tác mình vừa được thêm vào. Gom lại, cách nhau ít nhất ba giờ.
- 18 giờ: chuyến công tác chính thức bắt đầu ngày mai.
- Tuỳ chọn, 17 giờ 30: hôm nay là ngày làm việc mà chưa chấm công.

Nội dung chỉ có tên dự án, tên mốc, ngày. Thông báo đi qua máy chủ của Google hoặc Apple, được mã hoá trên đường đi (RFC 8291), chỉ điện thoại đã đăng ký mở được.

### Trên điện thoại

Bấm nút chuông (**Thông báo**) ở đầu trang, chọn giờ, bấm **Bật thông báo**, rồi **Gửi thử** để xem có tới không.

- Android: Chrome nhận ngay, không cần thêm ra màn hình chính.
- iPhone: iOS 16.4 trở lên, phải **Thêm vào MH chính**, mở ứng dụng vừa tạo, quét mã QR lần nữa rồi bật ở đó.
- Mở trong Zalo, Facebook thì không nhận được, phải mở bằng trình duyệt.
- Tài khoản không gắn với ai trong Nhân sự (như tài khoản cho TV) không nhận thông báo.

### Gantto Admin bật

Cài mới công ty, hoặc nâng cấp bằng mã truy cập Supabase, là đã bật. Chưa bật thì mở **Bản web**, phần **Thông báo đẩy**, bấm **Bật thông báo đẩy**, dán mã truy cập Supabase, bấm **Bật**. Đã lưu mã vĩnh viễn thì không phải dán. Từ đó hàm lên bản mới ở phần **Hàm trên Supabase**, xem [supabase.md](supabase.md). Trang **Lưu trữ** báo thông báo đẩy ngừng chạy thì bấm **Cài lại**. Gantto Admin làm:

1. Đưa hàm `push` lên Supabase (`src/push`, gói thành một file bằng `scripts/mcp-build.mjs`).
2. Lần đầu: tạo cặp khoá VAPID. Khoá riêng chỉ nằm trong biến bí mật `GANTTO_PUSH_KEY` của Supabase, khoá công khai nằm ở `private.push_key` để điện thoại đăng ký. Chạy lại thì giữ khoá, điện thoại không phải bật lại.
3. Đặt lịch `gantto-push` mỗi 15 phút bằng `pg_cron` và `pg_net`, gọi `/functions/v1/push/run` kèm một mã riêng. Mã này tạo mới mỗi lần bật, nằm trong biến bí mật `GANTTO_PUSH_CRON`.

### An toàn

- Chỉ phiên điện thoại đã nối bằng mã QR mới đăng ký được, mỗi điện thoại một đăng ký, gắn với điện thoại đó. Gỡ điện thoại, hoặc phiên của nó bị đóng (đổi mật khẩu, khoá tài khoản), là mất đăng ký.
- Không ai đọc được bảng đăng ký. Hàm `push` đọc dữ liệu qua `public.push_work()` và ghi lại qua `public.push_done()`, chỉ khoá bí mật gọi được.
- `/run` chỉ chạy khi có đúng mã của lịch. `/test` dùng phiên của chính điện thoại nên chỉ gửi được về điện thoại đó, 20 giây một lần.
- Hàm chỉ gửi tới máy chủ thông báo của các trình duyệt lớn (Google, Apple, Mozilla, Microsoft), không gọi đi nơi khác. Database cũng chỉ nhận đăng ký ở các máy chủ này, trình duyệt khác thì báo ngay lúc bật.
