# Kết nối MCP

Claude và ChatGPT đọc và sửa được dữ liệu Gantto qua một connector riêng (máy chủ MCP). Mỗi người đăng nhập bằng tài khoản Gantto của mình, nên ứng dụng AI chỉ thấy và sửa được đúng những gì người đó thấy và sửa được trong Gantto.

## Làm được gì

Đọc:

- **tong_quan**: số dự án theo giai đoạn, dự án quá hạn, sắp đến hạn, có mốc trễ, đang chờ.
- **danh_sach_du_an**: lọc theo giai đoạn, người, hạn, tên khách hàng.
- **chi_tiet_du_an**: thông tin, mốc, sản phẩm, chuyến công tác, số liệu còn thiếu của một dự án.
- **viec_cua_toi**: dự án mình phụ trách hoặc hỗ trợ, mốc cần lo, chuyến đi và lịch những ngày tới.
- **lich_cong_tac**: chuyến công tác trong một khoảng ngày, kể cả chuyến chưa chốt ngày.
- **danh_muc**: nhân sự, loại hình, loại mốc, giai đoạn, loại việc, lý do chờ của công ty.
- **cai_dat**: mọi cài đặt đang áp dụng của công ty, theo đúng các mục trong **Cài đặt công ty**: chung, dự án, mốc, lịch, chấm công.

Sửa:

- **tao_du_an**: thêm dự án, mốc lấy theo mẫu của công ty cho loại hình đã chọn.
- **cap_nhat_du_an**: giai đoạn, hạn, người phụ trách, ghi chú, đang chờ ai...
- **cap_nhat_moc**: ngày dự kiến, ngày bắt đầu, đánh dấu xong.
- **luu_chuyen_cong_tac**: thêm hoặc sửa chuyến công tác.
- **sua_cai_dat**: thêm, sửa, xoá mọi mục trong **Cài đặt công ty**, chỉ tài khoản Quản trị. Xem trước được những gì sẽ đổi mà chưa lưu.

Kết nối MCP chưa xoá được dự án hay chuyến đi, chưa đụng tới chấm công, lịch xếp theo ngày và tài khoản.

Ví dụ hỏi: "Dự án nào quá hạn tuần này?", "Đánh dấu xong mốc Gửi BC của Thép Đại Thành", "Xếp chuyến khảo sát Nhà máy Bia Mùa Vàng ngày 5 đến 6/1 cho Phúc và Nam".

## Quyền

| Tài khoản | Đọc | Sửa |
|---|---|---|
| Quản lý dự án | Mọi dự án | Tạo, sửa dự án, mốc, chuyến công tác |
| Nhân viên | Dự án được chia sẻ, dự án của mình | Mốc và thông tin của dự án mình phụ trách, trừ tên khách hàng, người phụ trách, ngày ký và hạn đã đặt |
| Quản trị | Cài đặt công ty | Cài đặt công ty |
| Tài khoản bị khoá, còn mật khẩu tạm | Không kết nối được | |

- Mọi thay đổi đi qua đúng hàm `save` mà Gantto dùng, nên database kiểm lại bằng RLS, lịch sử ghi đúng tên người, và hai người sửa cùng lúc không đè nhau.
- Các công cụ sửa được đánh dấu là có thay đổi dữ liệu, nên Claude và ChatGPT hỏi trước khi gọi, trừ khi người dùng đã cho phép luôn trong ứng dụng đó.
- Kết nối của Quản trị không có quyền quản trị trong database: chỉ gọi được `claude_company` và `claude_settings`, không đọc được dự án, tài khoản hay bản sao lưu. Quy tắc một máy vì vậy vẫn giữ nguyên, Gantto Admin đang mở ở máy khác cũng không bị ảnh hưởng.
- Quản trị đăng nhập lại Gantto Admin hoặc chuyển sang máy khác thì kết nối MCP của Quản trị bị ngắt, phải kết nối lại.
- Cài đặt sửa qua MCP áp dụng ngay cho cả công ty, gồm cả quyền của nhân viên và cách tính công. Ứng dụng AI được dặn cho xem trước và chờ đồng ý, nhưng ai cho phép sẵn mọi công cụ trong ứng dụng đó thì bỏ qua bước này.
- Quản trị khoá tài khoản hoặc cấp lại mật khẩu tạm thì kết nối MCP của người đó mất quyền ngay ở lần gọi sau.
- Mỗi người tự ngắt được mọi kết nối MCP của mình trong Gantto, bấm tên mình ở góc trên, chọn **MCP**, bấm **Ngắt mọi kết nối MCP**. Claude và ChatGPT mất quyền ngay ở lần gọi sau.

## Cài cho công ty

Gantto Admin tự cài hàm `mcp` lên Supabase, không phải chạy lệnh nào:

- **Công ty mới, hoặc nâng cấp có dán mã truy cập:** hàm được cài cùng lúc với hàm `accounts`.
- **Database tự nâng cấp, không dán mã:** database không tự cài được hàm. Mở **Gantto Admin**, mục **Bản web**, phần **Kết nối MCP** cho biết hàm đang chạy bản nào. Chưa cài hoặc còn bản cũ thì bấm **Cài kết nối MCP** (hoặc **Cập nhật**), dán mã truy cập Supabase như lúc nâng cấp, bấm **Cài**.

Cũng ở phần đó có địa chỉ connector, dạng `https://<mã dự án>.supabase.co/functions/v1/mcp`. Nhân viên không cần chờ quản trị gửi: trong Gantto, bấm tên mình ở góc trên, chọn **MCP** để xem địa chỉ này và cách thêm vào Claude, ChatGPT.

Trang đăng nhập cho MCP nằm ở bản web của công ty, vì Supabase không cho hàm trả về trang web. Nên phải đưa bản web lên trước, ở cùng mục **Bản web**. Hàm tự đọc địa chỉ bản web mà Gantto Admin đã ghi, đổi tên miền thì vài phút sau trang đăng nhập đổi theo. Gantto Admin cập nhật thì bản web cũng tự cập nhật theo.

Cài không cần chạy SQL bằng tay và không đụng tới dữ liệu. Hàm tự kiểm token của mình, nên bước kiểm JWT của Supabase được tắt cho riêng hàm này.

Cài bằng dòng lệnh, khi không mở được Gantto Admin: trong thư mục mã nguồn Gantto, có Node.js 22, chạy

```bash
npm ci
SUPABASE_ACCESS_TOKEN=sbp_... npm run mcp -- --ref <mã dự án>
```

Trên Windows PowerShell thay dòng thứ hai bằng `$env:SUPABASE_ACCESS_TOKEN = "sbp_..."` rồi `npm run mcp -- --ref <mã dự án>`. Mã dự án là phần đứng trước `.supabase.co` trong địa chỉ của công ty. Xong thì xoá mã truy cập vừa tạo.

## Thêm vào Claude

Mỗi người tự làm trên tài khoản Claude của mình. Trong Gantto, bấm tên mình ở góc trên, chọn **MCP** để chép địa chỉ connector.

1. Mở Claude, vào **Settings**, mục **Connectors** (có nơi gọi là **Plugins**), bấm **Add custom connector**.
2. Tên: `Gantto`. URL: địa chỉ connector chép ở phần **Kết nối MCP** trong Gantto Admin, đúng nguyên văn, không thêm dấu `/` ở cuối. Để trống phần OAuth Client ID và Client Secret.
3. Bấm **Connect**. Trang Gantto của công ty mở ra: nhập email và mật khẩu Gantto, bấm **Đăng nhập và kết nối**. Trang tự quay về Claude.

Gói Team hoặc Enterprise của Claude: chủ tài khoản tổ chức thêm connector một lần, rồi mỗi người bấm **Connect** để đăng nhập.

Claude Code:

```bash
claude mcp add --transport http gantto https://<mã dự án>.supabase.co/functions/v1/mcp
```

Rồi gõ `/mcp` trong Claude Code để đăng nhập.

## Thêm vào ChatGPT

Gói Business, Enterprise, Edu thêm được máy chủ MCP riêng, và chỉ chủ hoặc quản trị workspace (Enterprise, Edu thì cả người được cấp quyền) mới thêm được. Gói khác tuỳ OpenAI, có thể không thấy mục này. Thêm trên trình duyệt, không thêm được trong ứng dụng điện thoại.

1. Mở <https://chatgpt.com/plugins>, bấm dấu **+**, chọn **Add custom MCP server**.
2. Tên: `Gantto`. Phần Connection: địa chỉ connector, đúng nguyên văn. Authentication: **OAuth**, để trống các ô khác.
3. Đánh dấu ô đồng ý, bấm **Create as a plugin**, rồi cài plugin. Trang Gantto của công ty mở ra: nhập email và mật khẩu Gantto, bấm **Đăng nhập và kết nối**.
4. Gói của tổ chức: quản trị đưa plugin cho cả workspace, rồi mỗi người tự cài và đăng nhập bằng tài khoản Gantto của mình.
5. Trong cuộc trò chuyện, gõ `@` rồi chọn **Gantto**.

Hàm `mcp` bản 1.8.12 trở về trước chỉ nhận Claude. Cập nhật ở Gantto Admin, mục **Bản web**, phần **Kết nối MCP**.

## Ngắt kết nối

Trong Gantto, bấm tên mình, chọn **MCP**, bấm **Ngắt mọi kết nối MCP**. Phiên đăng nhập của Claude và ChatGPT đóng ngay. Rồi gỡ Gantto trong ứng dụng đó (Claude: **Connectors**, chọn Gantto, **Disconnect**) để nó thôi hỏi. Chỉ gỡ trong ứng dụng thì phiên phía Gantto vẫn mở, tới khi không dùng 90 ngày.

## Khi có lỗi

- **Claude hoặc ChatGPT báo không kết nối được máy chủ:** xem phần **Kết nối MCP** trong Gantto Admin. Đang chạy thì kiểm lại địa chỉ đã dán, đúng nguyên văn, không có dấu `/` ở cuối. Chưa cài thì bấm **Cài kết nối MCP**.
- **Trang báo công ty chưa đưa bản web lên:** đưa bản web lên ở mục **Bản web** của Gantto Admin.
- **Trang mở ra là màn hình quét mã QR:** bản web còn là bản cũ. Mở Gantto Admin, mục **Bản web**, để đưa bản mới lên.
- **"Yêu cầu kết nối đã hết hạn":** trang đăng nhập chỉ dùng được 10 phút. Quay lại Claude hoặc ChatGPT và bấm kết nối lại.
- **"Gantto chỉ nhận kết nối từ Claude" khi thêm vào ChatGPT:** hàm `mcp` còn bản cũ, bấm **Cập nhật** ở phần **Kết nối MCP** trong Gantto Admin.
- **Tài khoản bị từ chối:** tài khoản bị khoá, hoặc là tài khoản Quản trị mà database chưa nâng cấp lên bản nhận Quản trị (mở Gantto Admin bản mới để nâng cấp). Quản trị chỉ dùng được phần cài đặt, việc của dự án thì kết nối bằng tài khoản quản lý dự án hoặc nhân viên. Tài khoản còn mật khẩu tạm thì đăng nhập Gantto, đặt mật khẩu mới trước.
- **Đổi khoá bí mật của dự án Supabase:** mọi người phải kết nối lại, vì token được mã hoá bằng khoá suy ra từ khoá đó.

## Cách làm việc

Mã ở `src/mcp/`, trang đăng nhập ở `src/views/ClaudeLogin.tsx`, phần cài trong Gantto Admin ở `src/views/ClaudeSetup.tsx` và `deployMcp` trong `src/install.ts`. `scripts/mcp-build.mjs` gói hàm thành một file; bản dựng Gantto Admin mang theo file đó (`virtual:gantto-mcp` trong `vite.config.ts`).

- Hàm `mcp` vừa là máy chủ MCP, vừa là máy chủ OAuth mà Claude và ChatGPT cần: khai báo (`/.well-known/...`), đăng ký ứng dụng (`/register`), đăng nhập (`/authorize`, `/approve`), cấp token (`/token`).
- Địa chỉ bản web đọc bằng `public.claude_web()`, chỉ khoá bí mật gọi được, hoặc lấy từ biến `GANTTO_WEB` nếu có đặt.
- `/authorize` chỉ nhận địa chỉ trả về của Claude (`https://claude.ai/api/mcp/auth_callback`, `https://claude.com/...`), của Claude Code trên chính máy người dùng (`http://localhost/callback`, `http://127.0.0.1/callback`) và của ChatGPT (`https://chatgpt.com/connector_platform_oauth_redirect`, `https://chatgpt.com/connector/oauth/<mã>`), bắt buộc PKCE S256. Rồi chuyển sang trang đăng nhập trên bản web.
- Trang đăng nhập tự đăng nhập thẳng với Supabase của chính công ty từ trình duyệt, như Gantto, rồi đưa phiên vừa mở cho `/approve`. Mật khẩu không đi qua hàm `mcp` hay ứng dụng AI, và giới hạn nhập sai của Supabase tính theo từng máy, không chung cả công ty. Phiên mở bằng mật khẩu nên có đủ quyền như Gantto trên máy tính, không bị coi là điện thoại.
- `/approve` đổi ngay sang token mới, nên trang không giữ được token dùng tiếp, rồi ghi phiên đó là phiên MCP (`public.claude_begin()`, bảng `private.claude_sessions`). Mỗi lần gọi công cụ, `public.claude_me()` chỉ trả về người dùng khi phiên còn và còn được ghi là phiên MCP; `public.drop_claude()` xoá các phiên đó.
- Hàm không lưu gì. Yêu cầu đăng nhập, mã một lần và token đều được mã hoá AES-256-GCM, bên trong là phiên Supabase của người dùng. Khoá mã hoá suy ra từ khoá bí mật của dự án, khoá bí mật không dùng để gọi database.
- Tên hàm và bảng trong database, và `#claude=` trên địa chỉ trang đăng nhập, giữ chữ `claude` để kết nối đang dùng và bản web cũ vẫn chạy. Phiên của ChatGPT cũng nằm ở đó.
- Token đưa cho ứng dụng AI chỉ dùng được với hàm `mcp`, không dùng thẳng được với Supabase. Mã một lần dùng được một lần, vì đổi mã là đổi luôn sang phiên mới.
- Đọc bằng `claude_pull()` (như `pull()` nhưng không có chấm công, vì không công cụ nào dùng), ghi bằng `save()` với token của người dùng. Giai đoạn, mốc trễ, hạn và chuyến đi tính bằng chính `src/logic.ts`, `src/trips.ts` của Gantto, nên AI thấy đúng như trên màn hình.
- Phép thử: `src/mcp/server.test.ts` cho đường đăng nhập, `supabase/mcp.test.ts` chạy công cụ trên file SQL thật với từng vai.
