# Cài đặt cho một công ty

Mỗi công ty dùng một dự án Supabase riêng. Mọi bước làm trong **Gantto Admin**, không phải chạy SQL. Gantto của nhân viên không có phần quản trị.

## Công ty mới

1. Mở ứng dụng, chọn **Cài đặt cho công ty mới**.
2. Làm theo từng màn hình: tạo tài khoản Supabase, lấy mã truy cập (loại legacy, hạn 24 giờ) rồi dán vào ô, điền tên công ty và tài khoản quản trị, bấm **Cài đặt**. Tổ chức trên Supabase chưa có thì ứng dụng tự tạo.
3. Xong thì xoá mã truy cập theo hướng dẫn ở màn hình cuối.
4. Trên trang Supabase, vào Authentication, Audit Logs, tắt **Write audit logs to the database** rồi bấm **Save changes**, để nhật ký đăng nhập không chiếm dung lượng database.

Hình minh hoạ trong ứng dụng (`src/views/Shots.tsx`) vẽ theo mã nguồn mở của trang Supabase tháng 12/2026. Supabase đổi giao diện thì sửa ở đó.

Ứng dụng tự tạo bảng và phân quyền, hàm `accounts`, hàm `mcp` cho kết nối MCP (xem [mcp.md](mcp.md)), tài khoản quản trị, tắt đăng ký tự do và kênh Realtime công khai. Mã truy cập chỉ nằm trong bộ nhớ lúc cài, không lưu lại. Ứng dụng không đọc và không dùng khoá bí mật `sb_secret_`.

## Máy của nhân viên

Quản trị không có phần dự án, nên việc đầu tiên là bấm **Tạo tài khoản quản lý dự án** ở trang **Tài khoản**, bằng email khác email quản trị. Với nhân viên cũng ở trang đó, thêm tài khoản rồi bấm **Chép lời mời** và gửi. Lời mời có đường dẫn tải, mã công ty, email và mật khẩu tạm. Nhân viên mở Gantto, dán nguyên lời mời rồi đặt mật khẩu mới. Mã chỉ chứa địa chỉ và khoá công khai. Không còn máy nào đăng nhập thì ở màn hình nhập mã, bấm **Quên mã công ty** và dán mã truy cập Supabase.

## Hai ứng dụng

Gantto và Gantto Admin dựng từ cùng mã nguồn, cài cạnh nhau được. Hằng `__EDITION__` quyết định bản nào có phần gì; quyền thì vẫn do database quyết định theo vai. Gantto chạy bình thường khi Gantto Admin tắt, chỉ việc gửi và tải hồ sơ phải chờ máy lưu hồ sơ bật.

Tài khoản quản trị vào Gantto thì Gantto tải, cài Gantto Admin rồi giao lại kết nối, phiên đăng nhập, máy lưu hồ sơ, thư mục sao lưu và quyền vào các thư mục đó. Chưa cài được thì Gantto vẫn làm máy lưu hồ sơ như trước. Mã ở `src/handover.ts` và `src-tauri/src/handover.rs`.

## Tài khoản quản trị

Mỗi công ty có đúng một quản trị, database chặn việc thêm người thứ hai. Đổi người bằng **Chuyển quyền quản trị** ở trang **Tài khoản**: nhập lại mật khẩu, họ tên và một email chưa dùng trong Gantto, rồi gửi lời mời cho người mới. Quyền chỉ chuyển khi người đó đặt xong mật khẩu, lúc ấy tài khoản quản trị trước bị khoá. Trước đó huỷ lời mời được. Quên mật khẩu: bấm **Quản trị quên mật khẩu** ở màn hình đăng nhập và dán mã truy cập Supabase.

Tài khoản quản trị chỉ dùng được trên một máy, database chặn máy thứ hai (`20261228010000_quan_tri_mot_may.sql`). Máy thứ hai đăng nhập thì thấy tên máy đang dùng và nút **Chuyển sang máy này**; chuyển xong máy trước bị đăng xuất, thôi nhận hồ sơ và thôi tự sao lưu. Đăng xuất ở máy trước thì máy khác vào thẳng. Tài khoản quản lý dự án và nhân viên không bị giới hạn này.

## Nâng cấp

Ứng dụng mới cần thêm bảng thì quản trị thấy màn hình **Nâng cấp cơ sở dữ liệu** khi mở: dán mã truy cập rồi bấm **Nâng cấp**. Dữ liệu giữ nguyên. Ứng dụng tự sao lưu trước, chạy các file SQL trong một lượt rồi so từng dòng cũ. Hỏng giữa chừng, mất dòng hoặc đổi giá trị cũ thì cả lượt bị huỷ. File SQL mới vì vậy chỉ được thêm, không sửa dữ liệu đang có.

`20261227110000_bo_phan_phu_trach.sql` là file nền: gộp mọi file của các bản tới 1.8.5, công ty mới chạy nó đầu tiên, database từ 1.8.0 trở lên đã có tên nó trong sổ nên bỏ qua. Đừng đổi tên hay sửa file này, vì chữ ký của file kế tiếp gắn với tên đó. Database cũ hơn thì cài Gantto Admin 1.8.18 để nâng cấp trước, rồi mới lên bản mới hơn.

Có file nền rồi thì Gantto Admin tự nâng cấp khi mở, không phải dán mã. Database chỉ chạy file SQL có chữ ký của nhà phát hành và đúng thứ tự (`public.upgrade()`), vẫn tự sao lưu và so dữ liệu như trên. Hỏng thì hiện lại màn hình dán mã. Quy tắc cho file SQL mới:

- Đặt tên theo ngày giờ, lớn hơn mọi file đã phát hành. Chữ ký gắn với file đứng ngay trước, nên không chen file vào giữa.
- Mọi lệnh `update`, `delete` phải có `where`, viết `where true` nếu muốn mọi dòng.
- Sửa `supabase/functions/accounts` thì tăng `VERSION` trong file đó. Bản cũ của hàm phải chạy được với database mới. Không giữ được như vậy thì mới kèm một file SQL có dòng đầu `-- @can-ma-truy-cap`: bản phát hành đó bắt mọi quản trị dán mã, trừ máy đã lưu mã vĩnh viễn.

Chữ ký tạo lúc phát hành bằng khoá ký bộ cài (`scripts/sign-db.mjs`), bản dựng thử không có. Ai giữ khoá đó vừa phát hành được bộ cài, vừa đưa được SQL vào database của mọi công ty khi máy quản trị cập nhật, nên phải giữ thật kín.

### Hàm trên Supabase

Database không tự cài lại được ba hàm `accounts`, `mcp`, `push`. Bản cũ của chúng vẫn chạy với database mới, nên chưa cập nhật thì không ai bị chặn. Mở **Bản web**, phần **Hàm trên Supabase**, bấm **Dùng mã quyền hẹp** và dán một mã quyền hẹp. Từ đó Gantto Admin lên bản mới thì các hàm tự lên theo (`src/functions.ts`).

Tạo mã ở trang mã truy cập của Supabase: **Resource access** chọn **Project** và đúng dự án của công ty, **Permissions** chỉ mở **Edge Functions** với **Read and write**, hạn tối đa một năm. Hết hạn thì Gantto Admin báo để dán mã mới.

- Mã nằm trên máy quản trị, Windows mã hoá theo tài khoản Windows đang dùng. File bị chép sang máy khác thì không mở được. Phần mềm độc hại chạy trong chính tài khoản đó thì đọc được.
- Mã không đụng được dự án khác hay tài khoản Supabase, nhưng ai có mã thì cài được hàm riêng và qua đó đọc, sửa dữ liệu của công ty. Phải giữ như giữ mật khẩu quản trị.
- Gantto chỉ giữ mã khi đã dùng nó đưa hàm lên được, và Supabase từ chối mã đó ở bốn chỗ: cài đặt đăng nhập, khoá của dự án, biến bí mật và chạy SQL. Mã toàn quyền dán ở đây dùng được một lần, không được giữ.
- Thay máy hoặc nghi lộ thì xoá mã trên trang Supabase. Bấm **Ngừng tự cập nhật** hoặc xoá ở phần **Tự động cập nhật** chỉ xoá khỏi máy.

### Tự động cập nhật toàn bộ

Mở **Bản web**, phần **Tự động cập nhật**, lưu hai mã một lần. Từ đó Gantto Admin lên bản mới thì bản web, các hàm và database tự lên theo.

**Khoá Cloudflare** đưa bản web lên. Khoá dán lúc đưa bản web lên lần đầu cũng được giữ ở đây. Đã có bản web thì chỉ nhận khoá của đúng tài khoản Cloudflare đang đặt trang. Lưu khoá trước khi có bản web thì lúc đưa web lên bấm **Dùng khoá đã lưu**. Gỡ bản web thì khoá cũng bị xoá khỏi máy.

**Mã Supabase** là một mã truy cập loại legacy, **Expires in** chọn **Never**. Gantto Admin thử mã với đúng dự án của công ty rồi mới lưu, thay cho mã quyền hẹp nếu đang có. Từ đó mã được tự dùng khi:

- Cập nhật các hàm trên Supabase.
- Nâng cấp database mà bản mới bắt phải có mã. Database tự nâng cấp bị hỏng thì có nút **Nâng cấp bằng mã đã lưu**.
- Bật hoặc cài lại thông báo đẩy.

Cả hai được mã hoá và giữ trên máy như mã quyền hẹp. Mã Supabase có toàn quyền trên cả tài khoản Supabase và không tự hết hạn, nên chỉ lưu trên máy riêng của quản trị. Supabase báo mã không còn đúng thì Gantto Admin xoá mã khỏi máy và hỏi mã mới. Màn hình quên mật khẩu và quên mã công ty luôn bắt dán mã, để người khác ngồi vào máy không chiếm được tài khoản quản trị.

Chưa lưu mã vĩnh viễn thì vẫn phải dán mã toàn quyền khi bật thông báo đẩy lần đầu hoặc cài lại, và khi database tự nâng cấp bị hỏng. Luôn phải dán khi cài công ty mới, tìm lại mã công ty và khi quản trị quên mật khẩu.

### Xem database hiện hành

`supabase/schema.sql` là database sau khi chạy hết các file nâng cấp: bảng, ràng buộc, chỉ mục, phân quyền, thân hàm và ai gọi được hàm nào. Thêm file SQL mới thì chạy `npm run schema` rồi đọc phần khác đi trong file này. Quên chạy thì `npm test` báo đỏ. File này chỉ để đọc, không chạy lên Supabase.

`supabase/size.test.ts` chặn khi một lượt tải của công ty 30 người sau một năm lớn hơn ngưỡng.

### Thay khoá ký

Database giữ khoá công khai trong `private.release_key()`, bộ cài giữ khoá công khai trong `src-tauri/tauri.conf.json`. Hai nơi dùng chung một khoá. Cất một bản khoá riêng và mật khẩu của nó ở nơi không nối mạng: mất khoá thì không phát hành được bản cập nhật tự động nào nữa.

Cần đổi khoá thì làm khi khoá cũ còn dùng được:

1. Tạo cặp khoá mới bằng `npx --no-install tauri signer generate`, sau khi `npm ci`.
2. Phát hành một bản **ký bằng khoá cũ**, trong đó `pubkey` ở `tauri.conf.json` là khoá mới và có thêm một file SQL cuối cùng chỉ gồm `create or replace function private.release_key()` trả về khoá mới. Bước kiểm khoá lúc phát hành đang đòi hai khoá trùng nhau, nên phải sửa bước đó cho riêng bản này.
3. Từ bản sau, ký bằng khoá mới.

Công ty bỏ qua bản ở bước 2 thì phải cài tay bộ cài mới, và nâng cấp database bằng mã truy cập, vì database của họ chưa biết khoá mới. Khoá cũ đã lộ thì làm ngay các bước này và báo mọi quản trị cập nhật: tới lúc cập nhật xong, database của họ vẫn nhận file ký bằng khoá cũ. `supabase/upgrade.test.ts` thử việc đổi khoá trong database.

### Việc chạy nền

Sao lưu đêm và lượt gửi thông báo đẩy ghi lại lần chạy gần nhất vào `private.beats`. Trang **Lưu trữ** của Gantto Admin cho xem, và báo ở mọi trang khi sao lưu hỏng hoặc quá 48 giờ không chạy, hay thông báo đẩy quá 1 giờ không chạy. Việc dọn dữ liệu tạm sau sao lưu (`private.tidy()`) cũng ghi ở đó, hỏng bước nào thì báo bước đó và các bước khác vẫn chạy. Giờ tính theo database (`public.health()`). Hàm `accounts` và `push` ghi bước hỏng và mã lỗi vào log của Supabase, không ghi email, mật khẩu, địa chỉ đăng ký, khoá hay nội dung thông báo.

### Giới hạn để database không đầy

Mỗi lần sửa ghi hai bản của cả dòng vào lịch sử, nên database từ chối dòng quá lớn: 200 KB cho một dự án, 50 KB cho một chuyến hoặc nhóm, 5 KB cho người, phân công, chấm công và khách hàng, 1 MB cho cài đặt. Dòng đã lớn hơn từ trước vẫn sửa được nếu không lớn thêm. Nhân viên chỉ tự chấm công trước tối đa 400 ngày. Sổ chạy của `pg_cron` giữ 7 ngày, dọn sau mỗi lần sao lưu đêm.

Danh sách hồ sơ, thông báo và mốc khảo sát hỏi lại qua `public.fresh()`: máy gửi dấu của bản đang có, còn đúng thì database chỉ trả lại dấu. Thêm danh sách nào phải hỏi đều đặn thì dùng cách này. Giờ, khoảng cách và số tin mỗi ngày của thông báo đẩy nằm ở cả `src/push/plan.ts` lẫn `public.push_work()`, đổi thì đổi cả hai.

## Sao lưu

- Database tự chụp một bản lúc 1 giờ sáng giờ Việt Nam nếu có thay đổi, giữ 30 bản gần nhất. Trước mỗi lần khôi phục cũng chụp một bản.
- **Khoá khôi phục:** quản trị tạo một lần trong **Sao lưu**, khoá chỉ hiện lúc đó. Mỗi công ty một khoá, không có khoá chung. Mất khoá thì không ai mở được file sao lưu.
- File `.qlda` mã hoá bằng AES-256-GCM. File cũ khoá bằng mật khẩu vẫn mở được.
- **Bản đọc được (.zip):** nút **Tải bản đọc được** trong **Sao lưu** tạo một file .zip gồm `du-lieu.xlsx` (mỗi bảng một trang), thư mục `csv` (mỗi bảng một file CSV UTF-8) và `du-lieu.json` (dữ liệu đầy đủ). Mở bằng Excel hay phần mềm khác mà không cần Gantto hay khoá; Gantto khôi phục được từ chính file đó. File này không mã hoá, nên chỉ tải khi cần và cất ở nơi kín. Màn hình khôi phục từ file `.qlda` cũng có nút chuyển file đó sang bản đọc được. Mã ở `src/sheets.ts` và `src/plainzip.ts`.
- **Lưu tự động ra thư mục:** chọn một thư mục trên máy hoặc OneDrive, ứng dụng tự ghi file mỗi ngày và giữ 30 ngày. Bản trên Supabase nằm cùng dự án nên mất tài khoản Supabase là mất cả bản đó.
- **Dựng lại công ty từ file sao lưu** ở màn hình đầu tiên: cài một dự án Supabase mới, đưa dữ liệu vào và tạo lại tài khoản nhân viên với mật khẩu tạm mới.
- Gói miễn phí của Supabase tạm dừng dự án khi gần như không ai dùng trong 7 ngày, dữ liệu vẫn còn. Máy nào đang mở và đã đăng nhập thì hỏi database mỗi phút và ghi đè một dòng mỗi ngày (`src/awake.ts`), nên chỉ bị dừng khi mọi máy tắt nhiều ngày, ví dụ dịp Tết. Bị dừng thì ứng dụng báo đúng nguyên nhân, Gantto Admin có nút mở trang để bấm **Resume project**. Supabase gửi email cho chủ tài khoản trước khi dừng.

## Dựng và phát hành

- **Ứng dụng .exe:** xem mục "Release process" trong README. Hai bộ cài, Gantto và Gantto Admin, dùng cho mọi công ty.
- **Bản xem thử:** `npm run build:xemthu`, dữ liệu giả, không nối tới đâu, đi thử được luồng cài cho công ty mới.
- **Bản web:** nằm sẵn trong Gantto Admin (`ban-web.json`, do `npm run build:admin` dựng kèm). Quản trị mở **Bản web**, dán khoá Cloudflare một lần, Gantto Admin đưa trang lên tài khoản Cloudflare của công ty và tự cập nhật theo phiên bản.
- **Điện thoại:** nhân viên bấm tên mình ở góc trên Gantto, chọn **Điện thoại**, quét mã QR, gõ số hiện trên điện thoại vào Gantto rồi bấm **Cho vào**. Mã dùng một lần, sống ba phút. Phiên trên điện thoại chỉ đọc được, trừ chấm công hôm nay và hôm qua theo đúng quyền của vai, chặn ở database (`private.no_phone`, `private.phone_days`). Đổi mật khẩu thì mọi máy khác, điện thoại và kết nối MCP phải đăng nhập lại.
- **TV:** tạo một tài khoản **Nhân viên** không gắn với ai trong Nhân sự, đăng nhập trong Gantto trên một máy tính, bấm tên tài khoản, chọn **Điện thoại**, **Chép liên kết** và mở liên kết trên TV, rồi bấm **Chiếu lên TV**.
