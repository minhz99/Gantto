# Kết nối Claude

Claude đọc và sửa được dữ liệu Gantto qua một connector riêng (máy chủ MCP). Mỗi người đăng nhập bằng tài khoản Gantto của mình, nên Claude chỉ thấy và sửa được đúng những gì người đó thấy và sửa được trong Gantto.

## Claude làm được gì

Đọc:

- **tong_quan**: số dự án theo giai đoạn, dự án quá hạn, sắp đến hạn, có mốc trễ, đang chờ.
- **danh_sach_du_an**: lọc theo giai đoạn, người, hạn, tên khách hàng.
- **chi_tiet_du_an**: thông tin, mốc, sản phẩm, chuyến công tác, số liệu còn thiếu của một dự án.
- **viec_cua_toi**: dự án mình phụ trách hoặc hỗ trợ, mốc cần lo, chuyến đi và lịch những ngày tới.
- **lich_cong_tac**: chuyến công tác trong một khoảng ngày, kể cả chuyến chưa chốt ngày.
- **danh_muc**: nhân sự, loại hình, loại mốc, giai đoạn, loại việc, lý do chờ của công ty.

Sửa:

- **tao_du_an**: thêm dự án, mốc lấy theo mẫu của công ty cho loại hình đã chọn.
- **cap_nhat_du_an**: giai đoạn, hạn, người phụ trách, ghi chú, đang chờ ai...
- **cap_nhat_moc**: ngày dự kiến, ngày bắt đầu, đánh dấu xong.
- **luu_chuyen_cong_tac**: thêm hoặc sửa chuyến công tác.

Claude chưa xoá được dự án hay chuyến đi, chưa đụng tới chấm công, lịch xếp theo ngày, cài đặt và tài khoản.

Ví dụ hỏi Claude: "Dự án nào quá hạn tuần này?", "Đánh dấu xong mốc Gửi BC của Thép Đại Thành", "Xếp chuyến khảo sát Nhà máy Bia Mùa Vàng ngày 5 đến 6/1 cho Phúc và Nam".

## Quyền

| Tài khoản | Đọc | Sửa |
|---|---|---|
| Quản lý dự án | Mọi dự án | Tạo, sửa dự án, mốc, chuyến công tác |
| Nhân viên | Dự án được chia sẻ, dự án của mình | Mốc và thông tin của dự án mình phụ trách, trừ tên khách hàng, người phụ trách, ngày ký và hạn đã đặt |
| Quản trị, tài khoản bị khoá, còn mật khẩu tạm | Không kết nối được | |

- Mọi thay đổi đi qua đúng hàm `save` mà Gantto dùng, nên database kiểm lại bằng RLS, lịch sử ghi đúng tên người, và hai người sửa cùng lúc không đè nhau.
- Các công cụ sửa được đánh dấu là có thay đổi dữ liệu, nên Claude hỏi trước khi gọi, trừ khi người dùng đã cho phép luôn trong Claude.
- Quản trị khoá tài khoản hoặc cấp lại mật khẩu tạm thì Claude của người đó mất quyền ngay ở lần gọi sau.
- Mỗi người tự ngắt được mọi kết nối Claude của mình trong Gantto, nút **Claude** trên thanh trên cùng, bấm **Ngắt mọi kết nối Claude**. Claude mất quyền ngay ở lần gọi sau.

## Cài cho công ty

Gantto Admin tự cài hàm `mcp` lên Supabase, không phải chạy lệnh nào:

- **Công ty mới, hoặc nâng cấp có dán mã truy cập:** hàm được cài cùng lúc với hàm `accounts`.
- **Database tự nâng cấp, không dán mã:** database không tự cài được hàm. Mở **Gantto Admin**, mục **Bản web**, phần **Kết nối Claude** cho biết hàm đang chạy bản nào. Chưa cài hoặc còn bản cũ thì bấm **Cài kết nối Claude** (hoặc **Cập nhật**), dán mã truy cập Supabase như lúc nâng cấp, bấm **Cài**.

Cũng ở phần đó có địa chỉ connector, dạng `https://<mã dự án>.supabase.co/functions/v1/mcp`. Nhân viên không cần chờ quản trị gửi: trong Gantto có nút **Claude** ở thanh trên cùng, hiện địa chỉ này và cách thêm vào Claude.

Trang đăng nhập cho Claude nằm ở bản web của công ty, vì Supabase không cho hàm trả về trang web. Nên phải đưa bản web lên trước, ở cùng mục **Bản web**. Hàm tự đọc địa chỉ bản web mà Gantto Admin đã ghi, đổi tên miền thì vài phút sau trang đăng nhập đổi theo. Gantto Admin cập nhật thì bản web cũng tự cập nhật theo.

Cài không cần chạy SQL bằng tay và không đụng tới dữ liệu. Hàm tự kiểm token của mình, nên bước kiểm JWT của Supabase được tắt cho riêng hàm này.

Cài bằng dòng lệnh, khi không mở được Gantto Admin: trong thư mục mã nguồn Gantto, có Node.js 22, chạy

```bash
npm ci
SUPABASE_ACCESS_TOKEN=sbp_... npm run mcp -- --ref <mã dự án>
```

Trên Windows PowerShell thay dòng thứ hai bằng `$env:SUPABASE_ACCESS_TOKEN = "sbp_..."` rồi `npm run mcp -- --ref <mã dự án>`. Mã dự án là phần đứng trước `.supabase.co` trong địa chỉ của công ty. Xong thì xoá mã truy cập vừa tạo.

## Thêm vào Claude

Mỗi người tự làm trên tài khoản Claude của mình. Trong Gantto, bấm nút **Claude** ở thanh trên cùng để chép địa chỉ connector.

1. Mở Claude, vào **Settings**, mục **Connectors** (có nơi gọi là **Plugins**), bấm **Add custom connector**.
2. Tên: `Gantto`. URL: địa chỉ connector chép ở phần **Kết nối Claude** trong Gantto Admin, đúng nguyên văn, không thêm dấu `/` ở cuối. Để trống phần OAuth Client ID và Client Secret.
3. Bấm **Connect**. Trang Gantto của công ty mở ra: nhập email và mật khẩu Gantto, bấm **Đăng nhập và kết nối**. Trang tự quay về Claude.

Gói Team hoặc Enterprise của Claude: chủ tài khoản tổ chức thêm connector một lần, rồi mỗi người bấm **Connect** để đăng nhập.

Claude Code:

```bash
claude mcp add --transport http gantto https://<mã dự án>.supabase.co/functions/v1/mcp
```

Rồi gõ `/mcp` trong Claude Code để đăng nhập.

Ngắt kết nối: trong Gantto, nút **Claude**, bấm **Ngắt mọi kết nối Claude**. Phiên đăng nhập của Claude đóng ngay. Rồi vào **Connectors** trong Claude, chọn Gantto, bấm **Disconnect** để Claude thôi hỏi. Chỉ bấm **Disconnect** trong Claude thì phiên phía Gantto vẫn mở, tới khi không dùng 90 ngày.

## Khi có lỗi

- **Claude báo không kết nối được máy chủ:** xem phần **Kết nối Claude** trong Gantto Admin. Đang chạy thì kiểm lại địa chỉ đã dán vào Claude, đúng nguyên văn, không có dấu `/` ở cuối. Chưa cài thì bấm **Cài kết nối Claude**.
- **Trang báo công ty chưa đưa bản web lên:** đưa bản web lên ở mục **Bản web** của Gantto Admin.
- **Trang mở ra là màn hình quét mã QR:** bản web còn là bản cũ. Mở Gantto Admin, mục **Bản web**, để đưa bản mới lên.
- **"Yêu cầu kết nối đã hết hạn":** trang đăng nhập chỉ dùng được 10 phút. Quay lại Claude và bấm **Connect** lại.
- **Tài khoản bị từ chối:** tài khoản quản trị không có phần dự án, hãy dùng tài khoản quản lý dự án hoặc nhân viên. Tài khoản còn mật khẩu tạm thì đăng nhập Gantto, đặt mật khẩu mới trước.
- **Đổi khoá bí mật của dự án Supabase:** mọi người phải kết nối lại, vì token của Claude được mã hoá bằng khoá suy ra từ khoá đó.

## Cách làm việc

Mã ở `src/mcp/`, trang đăng nhập ở `src/views/ClaudeLogin.tsx`, phần cài trong Gantto Admin ở `src/views/ClaudeSetup.tsx` và `deployMcp` trong `src/install.ts`. `scripts/mcp-build.mjs` gói hàm thành một file; bản dựng Gantto Admin mang theo file đó (`virtual:gantto-mcp` trong `vite.config.ts`).

- Hàm `mcp` vừa là máy chủ MCP, vừa là máy chủ OAuth mà Claude cần: khai báo (`/.well-known/...`), đăng ký ứng dụng (`/register`), đăng nhập (`/authorize`, `/approve`), cấp token (`/token`).
- Địa chỉ bản web đọc bằng `public.claude_web()`, chỉ khoá bí mật gọi được, hoặc lấy từ biến `GANTTO_WEB` nếu có đặt.
- `/authorize` chỉ nhận địa chỉ trả về của Claude (`https://claude.ai/api/mcp/auth_callback`, `https://claude.com/...`) và của Claude Code trên chính máy người dùng (`http://localhost/callback`, `http://127.0.0.1/callback`), bắt buộc PKCE S256. Rồi chuyển sang trang đăng nhập trên bản web.
- Trang đăng nhập tự đăng nhập thẳng với Supabase của chính công ty từ trình duyệt, như Gantto, rồi đưa phiên vừa mở cho `/approve`. Mật khẩu không đi qua hàm `mcp` hay Claude, và giới hạn nhập sai của Supabase tính theo từng máy, không chung cả công ty. Phiên mở bằng mật khẩu nên có đủ quyền như Gantto trên máy tính, không bị coi là điện thoại.
- `/approve` đổi ngay sang token mới, nên trang không giữ được token dùng tiếp, rồi ghi phiên đó là của Claude (`public.claude_begin()`, bảng `private.claude_sessions`). Mỗi lần gọi công cụ, `public.claude_me()` chỉ trả về người dùng khi phiên còn và còn được ghi là của Claude; `public.drop_claude()` xoá các phiên đó.
- Hàm không lưu gì. Yêu cầu đăng nhập, mã một lần và token đều được mã hoá AES-256-GCM, bên trong là phiên Supabase của người dùng. Khoá mã hoá suy ra từ khoá bí mật của dự án, khoá bí mật không dùng để gọi database.
- Token đưa cho Claude chỉ dùng được với hàm `mcp`, không dùng thẳng được với Supabase. Mã một lần dùng được một lần, vì đổi mã là đổi luôn sang phiên mới.
- Đọc bằng `pull()`, ghi bằng `save()` với token của người dùng. Giai đoạn, mốc trễ, hạn và chuyến đi tính bằng chính `src/logic.ts`, `src/trips.ts` của Gantto, nên Claude thấy đúng như trên màn hình.
- Phép thử: `src/mcp/server.test.ts` cho đường đăng nhập, `supabase/mcp.test.ts` chạy công cụ trên file SQL thật với từng vai.
