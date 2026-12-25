# Quản lý dự án

Web quản lý dự án và điều phối nhân lực cho công ty khoảng 20 người, thay cho hai file Excel quản lý dự án và lịch trực thứ 7.

Kiến trúc: ứng dụng Windows (.exe, đóng gói bằng Tauri) để sửa và trang web chung chỉ để xem, cả hai nối về một dự án Supabase. Cách cài nằm trong [docs/supabase.md](docs/supabase.md).

Bản chạy bằng `START.cmd` với máy chủ tại chỗ vẫn dùng được cho đến khi chuyển hẳn sang Supabase.

## Chức năng

- **Tổng quan:** dự án quá hạn và sắp đến hạn, số dự án mỗi kỹ thuật phụ trách, dự án đang chờ khách hàng hoặc bên khác, trùng lịch, ai đi đâu hôm nay.
- **Dự án:** hợp đồng, ba mốc có sẵn (khảo sát, gửi BC, in BC) và mốc thêm tay, một hoặc nhiều sản phẩm bàn giao có hạn riêng, đặt ngày theo số ngày, ngày làm việc hoặc tháng sau ngày ký, danh sách số liệu cần xin, người phụ trách, thông tin khách hàng. Xem theo Tiến độ dự án (lăn chuột trên thanh ngang để co giãn, kéo mốc để đổi ngày dự kiến, dự án đứng yên cho tới khi bấm Làm mới), việc của từng người hoặc dạng bảng.
- **Thông báo:** người phụ trách và người hỗ trợ được báo khi có người khác đưa mình vào dự án, đổi mốc, thời hạn hoặc sản phẩm, và khi một mốc trễ hoặc còn 7 ngày.
- **Điều phối:** lịch người theo ngày, phân công cả nhóm, cảnh báo trùng trước khi lưu. Ba góc nhìn trên cùng dữ liệu: theo người, theo dự án (thanh thời gian) và tải công việc theo tuần.
- **Chấm công:** bảng cả tháng cho mọi ngày trong tuần, ghi theo ngày hoặc nửa ngày, điền nhanh từ lịch điều phối. Bộ lọc Thứ 7 xếp ca trực theo nơi trực và tính công trực.
- **Nhân sự:** danh sách người của hai khối.
- **Tài khoản:** quản trị tạo tài khoản, cấp mật khẩu tạm, khoá tài khoản.

## Chạy trên Windows bằng nhấp đúp

Nhấp đúp `START.cmd`. File này tự chuẩn bị Node.js, thư viện và bản build, chỉ làm lại phần đã thay đổi, rồi mở <http://localhost:5173/>. Đóng cửa sổ để dừng.

- Máy chưa có Node.js phù hợp thì tải bản riêng vào `.start/node`, không cài vào Windows.
- Nhật ký 5 lần chạy gần nhất nằm trong `.start/logs`. Xóa thư mục `.start` không ảnh hưởng dữ liệu.
- Khi cổng 5173 bận, file báo lỗi chứ không tự đổi cổng, vì dữ liệu của bản cũ trong trình duyệt gắn với địa chỉ này.

## Các bản dựng

| Lệnh | Kết quả | Lưu ở đâu |
| --- | --- | --- |
| `npm run build:app` | `dist-app/`, phần giao diện của .exe | Supabase |
| `npm run build:web` | `dist-web/`, trang chỉ xem và chiếu lên TV (`#tv`) | Supabase |
| `npm run build` | `dist/`, `dist-server/` | Máy chủ tại chỗ, hoặc trình duyệt khi chạy thử |

Bộ cài .exe dựng bằng GitHub Actions, workflow "Dựng ứng dụng Windows". Lần chạy cần secret `TAURI_SIGNING_PRIVATE_KEY`; khoá công khai tương ứng nằm trong `src-tauri/tauri.conf.json`.

### Phát hành bản mới

1. Tăng phiên bản ở `package.json`, `src-tauri/Cargo.toml` và `src-tauri/tauri.conf.json`, gộp vào `main`. GitHub Actions dựng, ký rồi để kết quả ở nhánh `phat-hanh` của repo này.
2. Xem lại rồi đưa nội dung nhánh đó sang kho công khai `quan-ly-du-an-cai-dat`. Kho này chỉ có bộ cài, `latest.json` và README, không có mã nguồn.
3. Mọi máy thấy số phiên bản mới trên nút **Cập nhật** trong vòng một giờ hoặc khi mở lại ứng dụng, bấm **Cập nhật ngay** là xong. Bản cần nâng cấp database thì quản trị thấy trước, nhân viên thấy sau khi quản trị nâng cấp xong.

`scripts/release.mjs` dừng lại nếu bộ cài mang theo địa chỉ hoặc khoá của một công ty. Bản dựng từ pull request thì có địa chỉ trong `supabase/project.json`, chỉ để dùng nội bộ. Ứng dụng từ chối file không có đúng chữ ký. Mất khoá bí mật thì phải cài tay một bản mang khoá mới.

## Tài khoản và quyền

Phần này nói về máy chủ tại chỗ. Trên Supabase, nhân viên thấy dự án mình phụ trách, đang hỗ trợ, có tên trong lịch, được quản lý cho xem, hoặc dự án công khai. Người hỗ trợ thấy mọi thông tin nhưng không sửa được. TV đăng nhập bằng một tài khoản nhân viên không gắn với ai.

Lần chạy đầu, mở phần mềm ngay trên máy chạy nó để tạo tài khoản quản trị, rồi chọn dữ liệu ban đầu. Nếu trình duyệt còn dữ liệu nhập ở bản trước, phần mềm hỏi có đưa vào không. Dữ liệu trong trình duyệt không bị xoá.

- **Quản trị:** sửa mọi thứ, tạo tài khoản, khôi phục dữ liệu.
- **Điều phối:** sửa dự án, lịch, chấm công và nhân sự.
- **Nhân viên:** xem mọi thứ, sửa dự án mình phụ trách, trừ người phụ trách và quyền xem.

## Nhập hai file Excel cũ

Quản trị chọn ở lần chạy đầu, hoặc vào Sao lưu, "Nhập từ file Excel cũ". Tệp được đọc trong trình duyệt, có bản xem trước và bảng ghép tên viết tắt.

- Chỉ thêm những gì chưa có, không sửa và không xoá dữ liệu đang có. Nhập lại không nhân đôi.
- Không lấy số giấy tờ, ngày sinh, điện thoại nhân viên.
- Thời hạn ghi "75 ngày" được tính từ ngày ký theo ngày lịch, chữ gốc nằm trong ghi chú.
- "Lịch CT" không ghi dự án. Phần mềm lấy dự án từ ngày đi hiện trường, chỗ không suy ra được thì để trống.

## Dữ liệu và sao lưu

Mọi dữ liệu nằm trong `data/qlda.db`, không đưa lên Git. Mỗi ngày phần mềm tự sao một bản vào `data/backups`, giữ 14 bản. Để khôi phục: dừng phần mềm, xoá `qlda.db-wal` và `qlda.db-shm` nếu có, rồi chép bản sao đè lên `data/qlda.db`. Các bản này nằm cùng máy, nên cần chép thêm ra nơi khác.

## Chạy bằng lệnh

Cần Node.js 22 trở lên.

```sh
npm install
npm run dev      # bản thử giao diện, dữ liệu giả lưu trong trình duyệt
npm test         # kiểm thử quy tắc nghiệp vụ
npm run build    # kiểm tra kiểu, dựng dist/ và dist-server/
npm run server   # build rồi chạy máy chủ
```

Máy chủ đọc biến môi trường `PORT` (5173), `HOST` (localhost), `DATA_DIR` (data) và `TRUST_PROXY=1` khi đứng sau proxy HTTPS. Muốn máy khác truy cập thì phải đi qua HTTPS, vì mật khẩu gửi qua HTTP có thể bị đọc trộm trong mạng.

## Quy tắc nghiệp vụ

Nằm trong `src/logic.ts`. Những gì mỗi công ty đặt khác nhau (tên khối, mức dự án, mốc có sẵn, số công, thông tin thêm) do quản trị chỉnh ở trang **Cài đặt**, giá trị mặc định nằm trong `src/settings.ts`:

- Có thể đặt số dự án tối đa mỗi người phụ trách. Vượt mức thì cảnh báo, không chặn.
- Mốc là một ngày hoặc một khoảng ngày, có ngày dự kiến và ngày xong. Quá ngày dự kiến mà chưa xong là trễ. Ngày khảo sát để trống thì lấy từ lịch điều phối.
- Giai đoạn tự suy ra: chưa khảo sát là sắp làm, đã khảo sát là đang làm, hết lịch hiện trường hoặc đã gửi báo cáo là đang viết báo cáo, xong mọi mốc là hoàn thành. Có thể chọn tay để thay thế.
- Trùng lịch: hai dự án phải đi trong cùng ngày, có việc trong ngày nghỉ, trực văn phòng khi đang đi công tác, hoặc trực hai nơi trong một ca. Viết báo cáo làm kèm việc khác được.
- Công ngày thường tính theo mức trong Cài đặt, nửa ngày tính một nửa. Nghỉ phép đếm riêng, không cộng vào công. Chủ nhật tính như ngày thường.
- Công trực thứ 7: mỗi ca công tác 1 công, mỗi ca văn phòng 0,5 công. Đủ công khi đạt ít nhất một nửa số thứ 7 trong tháng.

## Mã nguồn

Giao diện không có câu giải thích hay gợi ý cách dùng (yêu cầu ngày 25/12/2026). Chỉ giữ nhãn, chú giải màu, trạng thái lỗi và cảnh báo.

TypeScript toàn bộ. Giao diện dùng React và Vite, máy chủ trong `server/` chỉ dùng thư viện có sẵn của Node.js và SQLite. `src/store.ts` là nơi duy nhất giao diện đọc và ghi dữ liệu. `src/access.ts` (quyền) và `src/changes.ts` (ghép thay đổi của nhiều người) dùng chung cho cả hai bên. `src/backend.ts` là phần nối với nơi lưu, có hai bản: `src/http.ts` (máy chủ tại chỗ) và `src/cloud.ts` (Supabase). Quyền trên Supabase nằm trong `supabase/migrations`, kiểm thử ở `supabase/policies.test.ts` trên Postgres nhúng.

## Dữ liệu thật

Không đưa file Excel, số giấy tờ, điện thoại hay liên hệ khách hàng lên repo này. `.gitignore` đã chặn các tệp Excel và CSV.
