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
- Các công cụ sửa được đánh dấu là có thay đổi dữ liệu, Claude hỏi trước khi gọi.
- Quản trị khoá tài khoản hoặc cấp lại mật khẩu tạm thì Claude của người đó mất quyền ngay ở lần gọi sau.

## Cài cho công ty

Người quản trị làm một lần. Cần:

- Bản web của công ty đã đưa lên trong **Gantto Admin**, mục **Bản web**. Trang đăng nhập cho Claude nằm ở đó, vì Supabase không cho hàm trả về trang web. Gantto Admin cập nhật thì bản web cũng tự cập nhật theo.
- Máy có Node.js 22 và mã nguồn Gantto.
- Mã truy cập Supabase, tạo ở [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens).

Các bước:

1. Lấy **mã dự án Supabase**: phần đứng trước `.supabase.co` trong địa chỉ của công ty, 20 chữ và số.
2. Lấy **địa chỉ bản web** trong Gantto Admin, mục **Bản web**, ví dụ `https://gantto.ten.workers.dev/`.
3. Trong thư mục Gantto, chạy:

   Windows (PowerShell):

   ```powershell
   npm ci
   $env:SUPABASE_ACCESS_TOKEN = "sbp_..."
   npm run mcp -- --ref <mã dự án> --web <địa chỉ bản web>
   ```

   macOS, Linux:

   ```bash
   npm ci
   SUPABASE_ACCESS_TOKEN=sbp_... npm run mcp -- --ref <mã dự án> --web <địa chỉ bản web>
   ```

4. Lệnh in ra địa chỉ connector, dạng `https://<mã dự án>.supabase.co/functions/v1/mcp`. Gửi địa chỉ này cho mọi người.
5. Xoá mã truy cập Supabase vừa tạo.

Có bản Gantto mới thì chạy lại lệnh ở bước 3 để cập nhật hàm. Không đổi bản web thì bỏ `--web` được.

Lệnh này tạo hàm `mcp` trên Supabase, đặt biến `GANTTO_WEB` là địa chỉ bản web, và tắt bước kiểm JWT của Supabase cho hàm này vì hàm tự kiểm token của mình. Không cần chạy SQL, không đụng tới dữ liệu.

## Thêm vào Claude

Mỗi người tự làm trên tài khoản Claude của mình:

1. Mở Claude, vào **Settings**, mục **Connectors** (có nơi gọi là **Plugins**), bấm **Add custom connector**.
2. Tên: `Gantto`. URL: địa chỉ connector ở bước 4 phía trên, đúng nguyên văn, không thêm dấu `/` ở cuối. Để trống phần OAuth Client ID và Client Secret.
3. Bấm **Connect**. Trang Gantto của công ty mở ra: nhập email và mật khẩu Gantto, bấm **Đăng nhập và kết nối**. Trang tự quay về Claude.

Gói Team hoặc Enterprise của Claude: chủ tài khoản tổ chức thêm connector một lần, rồi mỗi người bấm **Connect** để đăng nhập.

Claude Code:

```bash
claude mcp add --transport http gantto https://<mã dự án>.supabase.co/functions/v1/mcp
```

Rồi gõ `/mcp` trong Claude Code để đăng nhập.

Ngắt kết nối: vào lại **Connectors**, chọn Gantto, bấm **Disconnect**. Kết nối không dùng trong 90 ngày thì phải đăng nhập lại.

## Khi có lỗi

- **Claude báo không kết nối được máy chủ:** mở `<địa chỉ connector>/.well-known/oauth-protected-resource` trên trình duyệt. Thấy một đoạn JSON là hàm đang chạy, khi đó kiểm lại URL đã dán vào Claude. Không thấy thì chạy lại lệnh cài.
- **Trang báo "chưa có địa chỉ bản web":** chạy lại lệnh cài kèm `--web`.
- **Trang mở ra là màn hình quét mã QR:** bản web còn là bản cũ. Mở Gantto Admin, mục **Bản web**, để đưa bản mới lên.
- **"Yêu cầu kết nối đã hết hạn":** trang đăng nhập chỉ dùng được 10 phút. Quay lại Claude và bấm **Connect** lại.
- **Tài khoản bị từ chối:** tài khoản quản trị không có phần dự án, hãy dùng tài khoản quản lý dự án hoặc nhân viên. Tài khoản còn mật khẩu tạm thì đăng nhập Gantto, đặt mật khẩu mới trước.
- **Đổi khoá bí mật của dự án Supabase:** mọi người phải kết nối lại, vì token của Claude được mã hoá bằng khoá suy ra từ khoá đó.

## Cách làm việc

Mã ở `src/mcp/`, trang đăng nhập ở `src/views/ClaudeLogin.tsx`, lệnh dựng và cài ở `scripts/mcp.mjs`.

- Hàm `mcp` vừa là máy chủ MCP, vừa là máy chủ OAuth mà Claude cần: khai báo (`/.well-known/...`), đăng ký ứng dụng (`/register`), đăng nhập (`/authorize`, `/approve`), cấp token (`/token`).
- `/authorize` chỉ nhận địa chỉ trả về của Claude (`https://claude.ai/api/mcp/auth_callback`, `https://claude.com/...`) và của Claude Code trên chính máy người dùng (`http://localhost/callback`, `http://127.0.0.1/callback`), bắt buộc PKCE S256. Rồi chuyển sang trang đăng nhập trên bản web.
- Trang đăng nhập gửi email, mật khẩu tới hàm `mcp` trên Supabase của chính công ty, không gửi tới Claude. Hàm mở một phiên Supabase mới bằng mật khẩu, nên phiên này có đủ quyền như Gantto trên máy tính, không bị coi là điện thoại.
- Hàm không lưu gì. Yêu cầu đăng nhập, mã một lần và token đều được mã hoá AES-256-GCM, bên trong là phiên Supabase của người dùng. Khoá mã hoá suy ra từ khoá bí mật của dự án, khoá bí mật không dùng để gọi database.
- Token đưa cho Claude chỉ dùng được với hàm `mcp`, không dùng thẳng được với Supabase. Mã một lần dùng được một lần, vì đổi mã là đổi luôn sang phiên mới.
- Đọc bằng `pull()`, ghi bằng `save()` với token của người dùng. Giai đoạn, mốc trễ, hạn và chuyến đi tính bằng chính `src/logic.ts`, `src/trips.ts` của Gantto, nên Claude thấy đúng như trên màn hình.
- Phép thử: `src/mcp/server.test.ts` cho đường đăng nhập, `supabase/mcp.test.ts` chạy công cụ trên file SQL thật với từng vai.
