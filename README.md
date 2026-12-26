# Gantto

Phần mềm quản lý dự án, điều phối nhân lực và chấm công cho doanh nghiệp. Mỗi công ty dùng một dự án Supabase riêng.

- **Ứng dụng Windows (.exe, Tauri):** mọi người đăng nhập và làm việc ở đây. Tải ở [trang phát hành](https://github.com/minhz99/Gantto/releases/latest).
- **Trang web chung:** chỉ xem, chiếu được lên TV.
- **Bản xem thử:** chạy trong trình duyệt với dữ liệu giả, không nối tới đâu.

Cài cho công ty mới, thêm máy nhân viên, nâng cấp và sao lưu: [docs/supabase.md](docs/supabase.md).

## Chức năng

- **Tổng quan:** việc trễ, hôm nay, 7 ngày tới và 8 đến 14 ngày, đánh dấu xong ngay trong danh sách; hôm nay ai làm gì, ai đang trống; dự án đang chờ, trùng lịch và các biểu đồ.
- **Dự án:** ngày ký, thời hạn, mốc có sẵn và mốc thêm tay, sản phẩm bàn giao có hạn riêng, số liệu cần xin, người phụ trách và hỗ trợ, khách hàng, thông tin thêm do công ty tự đặt. Xem theo Tiến độ dự án (dòng thời gian kéo không giới hạn), theo việc của từng người hoặc dạng bảng.
- **Điều phối:** lịch công tác theo chuyến đi, xem dạng lịch 6 tuần, theo người hoặc danh sách; kéo để dời ngày, đổi người; báo trùng lịch. Chuyến có thể là dự kiến, chính thức hoặc chưa có ngày. Mốc khảo sát của dự án tự thành chuyến. Vẫn có phân công theo ngày, xem theo dự án và tải công việc.
- **Chấm công:** bảng cả tháng, ghi theo ngày hoặc nửa ngày, điền nhanh từ lịch điều phối, lọc theo ngày trong tuần.
- **Hồ sơ:** người phụ trách nộp thư mục hoặc file của dự án, phần mềm tự nén và gửi thẳng sang máy lưu hồ sơ của quản trị. Quản trị gắn tài liệu cũ có sẵn trên máy đó vào dự án để nhân viên tải.
- **Thông báo:** người phụ trách và người hỗ trợ được báo khi có thay đổi, khi một mốc trễ hoặc còn 7 ngày.
- **Nhân sự, Tài khoản, Cài đặt công ty, Sao lưu:** quản trị làm hết trong ứng dụng.
- **Tùy biến theo công ty:** quản trị tự đặt loại chấm công (tên, ký hiệu, nhóm, số công), loại mốc và loại việc (tên, màu), rồi gán mốc và việc với loại chấm công. Mốc được gán thì ngày của mốc tự lên Điều phối.
- **Cài đặt:** mỗi người tự chỉnh trên máy mình: màn hình, khởi động cùng Windows, thông báo, đăng nhập và tự khóa, cập nhật, chép thông tin lỗi.
- **Menu chuột phải** ở dự án, mốc, lịch, bảng chấm công và nhân sự.

## Quyền

| Vai | Được làm |
| --- | --- |
| Quản trị | Tài khoản, danh sách nhân sự, cài đặt công ty, nâng cấp database, sao lưu và khôi phục. Không có phần dự án |
| Quản lý dự án | Tạo và sửa mọi dự án, lịch, chấm công, nhân sự. Xoá dự án trong Cài đặt nguy hiểm |
| Nhân viên | Sửa dự án mình phụ trách, kể cả giai đoạn và người hỗ trợ. Không xoá, đổi tên, đổi người phụ trách hay quyền xem |

Nhân viên thấy dự án mình phụ trách, đang hỗ trợ, có tên trong lịch, được quản lý cho xem, hoặc dự án công khai. Dự án mới mặc định công khai, dự án đặc biệt thì chọn người xem. Lịch công tác ai cũng xem; chuyến của dự án không được xem chỉ hiện tên dự án, người đi, ngày. Người hỗ trợ thấy mọi thông tin của dự án nhưng không sửa được. Quyền của nhân viên và người quản lý dự án được chặn trong database bằng RLS. Riêng quản trị vẫn ghi được dự án ở tầng database, vì khôi phục bản sao lưu và nhập Excel cần quyền này.

## Phát triển

Cần Node.js 22 trở lên.

```sh
npm install
npm run dev      # giao diện với dữ liệu giả, lưu trong trình duyệt
npm test         # toàn bộ kiểm thử
```

| Lệnh | Kết quả |
| --- | --- |
| `npm run build:app` | `dist-app/`, giao diện của .exe |
| `npm run build:web` | `dist-web/`, trang web chung (`#tv` để chiếu lên TV) |
| `npm run build:xemthu` | `dist-xemthu/`, bản xem thử |
| `npm run build:vai` | `dist-vai/`, bản xem thử theo tài khoản quản trị, quản lý dự án, nhân viên |

### Mã nguồn

TypeScript toàn bộ, giao diện dùng React và Vite.

- `src/logic.ts`: quy tắc nghiệp vụ. `src/settings.ts`: những gì mỗi công ty đặt khác nhau và giá trị mặc định.
- `src/store.ts`: nơi duy nhất giao diện đọc và ghi dữ liệu. `src/changes.ts` ghép thay đổi của nhiều người, `src/access.ts` là quyền phía giao diện.
- `src/trips.ts`: lịch công tác, gộp chuyến đã nhập, mốc khảo sát của dự án và lịch xếp theo ngày.
- `src/backend.ts`: những gì giao diện cần từ nơi lưu, `src/cloud.ts` nối với Supabase.
- `src/install.ts`: cài cho công ty mới và nâng cấp database từ trong ứng dụng.
- `supabase/migrations`: bảng, quyền, hàm. File mới đặt tên theo ngày giờ, ứng dụng tự nhận và mời quản trị nâng cấp. Quyền kiểm thử ở `supabase/policies.test.ts` trên Postgres nhúng.
- `src/transfer.ts`: nộp và tải hồ sơ, hàng chờ, phần chạy trên máy lưu hồ sơ. `src/peer.ts` nối thẳng hai máy, `src/zipper.ts` nén, `src/disk.ts` đọc ghi file.
- `src-tauri`: vỏ Windows, giữ ở mức tối thiểu.

Giao diện không có câu giải thích hay gợi ý cách dùng, trừ phần hướng dẫn tạo công ty mới. Chỉ giữ nhãn, chú giải màu, trạng thái lỗi và cảnh báo.

### Phát hành

1. Chạy `node scripts/version.mjs <phiên bản>` để tăng phiên bản, gộp vào `main`. GitHub Actions kiểm thử, dựng, ký, cài thử rồi tạo Release `v<phiên bản>` ở repo này. Gộp là phát hành, không còn bước xem lại. Ghi chú của Release lấy từ `docs/bo-cai.md`.
2. Riêng bản đầu tiên sau 0.21.0: chạy thêm `scripts/publish.sh <phiên bản> <thư mục kho setup-qlda>`, vì máy từ 0.21.0 trở về trước còn hỏi bản mới ở [kho cũ](https://github.com/minhz99/setup-qlda). Lên bản đó rồi thì ứng dụng hỏi thẳng repo này. Không xoá kho cũ.
3. Máy nào mở ứng dụng sau đó thì tự cài bản mới (tắt được trong **Cài đặt**), máy đang mở thì thấy nút **Cập nhật** trong vòng một giờ. Bản đã tự cài hỏng một lần thì không tự cài lại. Bản cần nâng cấp database thì quản trị thấy trước và tự bấm, nhân viên nhận sau khi quản trị nâng cấp xong.

#### Dựng tại máy

Không muốn chờ GitHub thì thay bước 1 bằng máy Windows có Node, Rust và Visual Studio Build Tools (C++ và Windows SDK):

1. Tăng phiên bản, gộp vào `main`, rồi trên máy đó chuyển sang `main` mới nhất.
2. Chạy `node scripts/local-release.mjs --push`. Script làm cùng các bước với GitHub: kiểm thử, dựng, ký, kiểm chữ ký, rồi đưa bộ cài và `latest.json` lên nhánh `phat-hanh`. Bỏ `--push` thì chỉ dựng thử, kết quả ở `src-tauri/target/phat-hanh`.
3. Lần dựng trên GitHub thấy nhánh `phat-hanh` đã có phiên bản này thì tạo Release từ đúng bộ cài đó.

Khoá ký nằm ở `~/.quan-ly-du-an/cap-nhat.key`, hoặc nơi khác do biến `QLDA_SIGNING_KEY` chỉ ra. Máy tắt thì để GitHub dựng, kết quả dùng thay nhau được. Phiên bản đã phát hành thì không bị ghi đè.

Script không cài thử, vì `scripts/try-installer.ps1` gỡ ứng dụng đang có trên máy. Bước đó chỉ chạy trên GitHub. Bản nào đổi phần vỏ Windows (`src-tauri/src`, `src-tauri/nsis`) thì chờ GitHub xong rồi mới phát hành.

Ứng dụng tải từ Release, hỏng thì lấy ở nhánh `phat-hanh` qua `raw.githubusercontent.com`. Cả hai nơi đều phải qua kiểm chữ ký: ứng dụng từ chối bộ cài không đúng chữ ký. Khoá ký nằm trong secret `TAURI_SIGNING_PRIVATE_KEY`, khoá công khai nằm trong `src-tauri/tauri.conf.json`. Mất khoá bí mật thì mọi máy phải cài tay một bản mang khoá mới. `scripts/release.mjs` dừng lại nếu bộ cài mang theo địa chỉ hoặc khoá của một công ty.

## Quy tắc nghiệp vụ

- Có thể đặt số dự án tối đa mỗi người phụ trách. Vượt mức thì cảnh báo, không chặn.
- Mốc là một ngày hoặc một khoảng ngày, có ngày dự kiến và ngày xong. Quá ngày dự kiến mà chưa xong là trễ. Ngày khảo sát để trống thì lấy từ lịch điều phối.
- Giai đoạn tự suy ra: chưa khảo sát là sắp làm, đã khảo sát là đang làm, hết lịch hiện trường hoặc đã gửi báo cáo là đang viết báo cáo, xong mọi mốc là hoàn thành. Có thể chọn tay để thay thế.
- Trùng lịch: hai dự án phải đi trong cùng ngày, có việc trong ngày nghỉ, chấm công không khớp lịch, hoặc một buổi chấm hai lần. Viết báo cáo làm kèm việc khác được.
- Công tính theo mức của từng loại chấm công trong Cài đặt công ty, nửa ngày tính một nửa, thứ 7 có mức riêng cho từng buổi. Quy tắc tính theo nhóm (làm việc, đi công tác, nghỉ), không theo tên. Ngày nghỉ đếm riêng. Chủ nhật tính như ngày thường.

## Hồ sơ gửi giữa hai máy

- File đi thẳng giữa hai máy qua WebRTC, luôn được mã hoá, không nằm trên Supabase. Database chỉ giữ danh sách file, xét quyền và chuyển địa chỉ để hai máy tìm thấy nhau.
- Mỗi công ty có một máy lưu hồ sơ, là máy đang đăng nhập tài khoản quản trị. Máy phải bật và Gantto phải đang chạy, kể cả ở khay. Máy đó tắt thì việc nộp và tải tự chờ, bật lại thì tự làm tiếp từ chỗ dở.
- Hai máy khác mạng thì hỏi địa chỉ của mình ở máy chủ STUN của Cloudflare và Google. Các máy chủ này không nhận nội dung nào. Không có máy chủ trung chuyển, nên có mạng (một số 4G, khách sạn) không nối được. Khi đó file chờ tới lúc đổi mạng.
- Ai xem được dự án thì tải được hồ sơ của dự án. Người phụ trách và người quản lý dự án nộp được. Gỡ khỏi dự án không xoá file trên máy.
- File sao lưu của phần mềm không gồm hồ sơ và danh sách hồ sơ. Thư mục hồ sơ cần được sao lưu riêng.

## Ký số Windows (SignPath Foundation)

Ứng dụng phân phối mã nguồn mở phi thương mại theo giấy phép MIT. Để tránh cảnh báo SmartScreen và báo nhầm từ phần mềm diệt virus, workflow [`.github/workflows/exe.yml`](.github/workflows/exe.yml) hỗ trợ ký số Windows Authenticode qua **SignPath Foundation** (tự động ký lại chữ ký minisign của Tauri sau khi ký Authenticode để giữ tương thích tự cập nhật).

Bước này mặc định tắt cho tới khi bạn hoàn tất đăng ký tại [signpath.org](https://signpath.org/), cài SignPath GitHub App và đặt các cấu hình sau trong GitHub repository:

- **Variables:** `SIGNPATH_ENABLED=true`, `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG`, `SIGNPATH_ARTIFACT_CONFIG_SLUG`
- **Secrets:** `SIGNPATH_API_TOKEN`

Mỗi bản phát hành phải được duyệt tay trên SignPath. Lần dựng chờ tối đa 60 phút, quá hạn thì chạy lại. Bản dựng bằng `scripts/local-release.mjs` không có chữ ký này.

Khi được duyệt, hãy bổ sung dòng ghi nhận sau vào phần này: *Free code signing provided by SignPath.io, certificate by SignPath Foundation.*

## Giấy phép

Phát hành theo giấy phép [MIT](LICENSE).
