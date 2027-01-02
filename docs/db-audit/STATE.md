# Theo dõi độ tin cậy database

Mỗi lần rà soát đọc file này trước, không báo lại mục đã ghi trừ khi nó xấu đi. Số đo dưới đây lấy từ Postgres 17.6, GoTrue 2.183 và PostgREST 14.1 chạy bằng Docker (`sim/stack.ts`) với dữ liệu giả, **không phải production**. Supabase thật có thể nhanh hoặc chậm hơn.

Quy mô thử: 30 người sau một năm, 240 dự án, 15.660 buổi công, 2.000 hồ sơ.

## Lần chạy gần nhất: lần 7, 8, 9, ngày 02/01/2027, commit `5f84d48`, sau bản 1.9.6

Chạy liền ba lần. Lần 7 đo lại sau DB-26 và DB-27. Lần 8 tìm ra DB-28, DB-29 và lý do phải sửa DB-04. Lần 9 áp cả ba bản sửa vào một database rồi đo lại mọi hàm hay gọi: không có vấn đề mới.

Đừng đo thời gian gọi hàm bằng PGlite: nó là Postgres 19, còn Supabase chạy 17. DB-26 không hiện ra trên PGlite.

| Quota | Đang dùng |
|---|---|
| Dung lượng, kết nối, egress, compute của production | Chưa đo được: mỗi công ty một Supabase riêng, phiên rà soát không có đường vào. Chạy `do-luong.sql` trong SQL Editor, egress xem ở trang Usage |
| Số ngày tới khi chạm quota | Chưa tính được, cần hai lần đo cách nhau ít nhất một tuần |

Dự báo từ dữ liệu giả, gói 500 MB, chưa bật chuyển lịch sử, nền 9 MB của PGlite (Supabase thật có nền lớn hơn nên sẽ sớm hơn):

| Khoản | Mỗi năm |
|---|---|
| `private.log` | 35,9 MB, trong đó dự án 26,8 MB, chấm công 3,6 MB |
| `private.snapshots`, 50 bản | khoảng 22 MB |
| Dữ liệu công việc | khoảng 4 MB, chủ yếu là `duties` |
| Cộng phần Gantto | khoảng 62 MB: chạm 70% sau khoảng 5,5 năm, đầy sau khoảng 8 năm |
| Thêm DB-02, 66 đến 219 MB | chạm 70% sau 1,2 đến 2,7 năm, đầy sau 1,8 đến 3,8 năm |

Mốc để so các lần sau (Docker, gọi qua PostgREST, trung vị, 1 năm rồi 5 năm, chưa nén):

| Hàm | Quản lý | Nhân viên |
|---|---|---|
| `pull()` toàn bộ | 190 ms, 2.328 KB rồi 911 ms, 11.624 KB | 56 ms, 255 KB rồi 200 ms, 1.257 KB |
| `pull()` 10 thay đổi, tuỳ đổi gì | 4 đến 6 ms, cả hai mức | 9 đến 14 rồi 15 đến 23 ms |
| `fresh('notices')` | 42 ms, 143 KB, cả hai mức | 41 ms, cả hai mức |
| `fresh('files')`, 2.000 rồi 10.000 hồ sơ | 31 ms, 448 KB rồi 144 ms, 2.245 KB | 9 rồi 28 ms |
| `save()` một buổi công | 10 ms, cả hai mức | |
| `save()` 500 buổi công | 2,8 giây, cả hai mức | |
| `health()` | 66 rồi 399 ms, 6 giờ một lần | |

`private.log` chiếm 34 MB ở 1 năm, 168 MB ở 5 năm.

Bảng trên là của lần 6. Lần 9, dữ liệu 5 năm khác bộ của lần 6 nên đừng so thẳng hai bảng: 1.200 dự án, 39.150 buổi công, 2.400 chuyến, 10.000 hồ sơ, 1.500 lượt sửa dự án trong tháng, đã áp DB-04, DB-28, DB-29:

| Hàm | Quản lý | Nhân viên |
|---|---|---|
| `pull()` toàn bộ | 295 đến 387 ms, 7,2 MB | 123 đến 132 ms, 1,1 MB |
| `pull()` 10, 300, 1.900 thay đổi | 4, 16, 54 ms | 12, 50, 202 ms |
| `claude_pull()` | 111 ms, 2,8 MB | 87 ms, 1 MB |
| `notices()` | 2,7 ms | 12 đến 21 ms |
| `surveys()` | | 20 đến 33 ms, 215 KB |
| `files()`, 10.000 hồ sơ | 105 ms, 2,2 MB | 19 ms, 300 KB |
| `save()` 500 buổi công, 200 dự án | 278, 566 ms | |
| `health()`, `take_snapshot()`, `snapshots()` 51 bản | 129, 292 đến 363, 232 ms | |
| `version()`, `my_role()`, `schema_version()` | 2 đến 4 ms | 2 đến 4 ms |

## Vấn đề đang mở

| Mã | Mức | Vấn đề | Số đo | Trạng thái |
|---|---|---|---|---|
| DB-02 | Cao, cần đo production | `auth.audit_log_entries` thêm 2 dòng mỗi lần một phiên làm mới token (mỗi giờ một lần), không có hạn lưu. Trang Lưu trữ gộp nó vào "Hệ thống" nên không thấy | 833 byte mỗi lần làm mới, đo trên 600 lần. Ước tính 30 máy: 66 MB mỗi năm nếu mở 10 giờ mỗi ngày làm việc, 219 MB nếu chạy nền suốt | Chủ dự án duyệt tắt ghi vào database ngày 01/01/2027, phải bật tay trên trang Supabase của từng công ty, xem dưới |
| DB-04 | Vừa khi gần đầy | `vacuum full private.log` chạy hằng tuần kể cả khi chưa bật chuyển lịch sử, tức không có gì để dọn. Lệnh này chép cả bảng nên cần thêm chỗ trống bằng đúng bảng lớn nhất database, lúc gần đầy có thể đẩy qua mức của gói | 31 MB WAL cho bảng 33 MB, 15 MB cho bảng 15 MB, bảng không nhỏ đi | Đã làm, chờ gộp, PR [#313](https://github.com/minhz99/Gantto/pull/313): việc dọn hằng đêm chỉ đặt lịch khi trong 15 ngày qua có lịch sử chuyển đi |
| DB-05 | Thấp | `duties_person_idx` trùng phần đầu của `duties_slot` | 160 kB, 496 kB ở 5 năm. Thử bỏ rồi chèn 20.000 buổi công: không nhanh hơn rõ ràng | Để nguyên, không đáng sửa |
| DB-06 | Thấp | `private.files`: file nộp dở và file của dự án đã xoá không có hạn lưu | 2.000 dòng chiếm 360 kB | Để theo dõi |
| DB-07 | Vừa | Nhân viên được đổi thành quản lý lúc đang mở phần mềm thì chỉ thấy phần dữ liệu cũ của nhân viên, không báo gì, tới khi mở lại. `connect()` trong `src/store.ts` không so quyền nên `pull()` vẫn xin từ số thứ tự cũ | Còn 32 trên 240 dự án, 522 trên 15.660 buổi công | Đã sửa và gộp, PR [#219](https://github.com/minhz99/Gantto/pull/219), bản 1.8.31. Còn sót: đổi quyền ba lần trong khoảng một giây thì có vài khoảng rất hẹp vẫn thiếu dữ liệu |
| DB-08 | Vừa | Mỗi file nộp phát hai tin `ho-so`, máy nào nghe cũng tải lại nguyên danh sách hồ sơ dù không trang nào hiện hồ sơ. `fresh('files')` chỉ tiết kiệm khi danh sách không đổi | 30 máy, một file: 1,9 MB khi có 2.000 hồ sơ, 9,7 MB khi có 10.000, chưa nén. Khoảng 97% là của máy quản trị và quản lý | Đã sửa và gộp phần ứng dụng, PR [#220](https://github.com/minhz99/Gantto/pull/220), bản 1.8.31. Muốn `fresh()` chỉ trả dòng đổi thì cần migration, chưa đề xuất. Phần sót là lượt hỏi mỗi phút của máy không ai xem hồ sơ: đã sửa, đã gộp, PR [#281](https://github.com/minhz99/Gantto/pull/281). Máy để không 8 giờ từ 481 lượt hỏi còn 1. Lượt tải lúc mở phần mềm vẫn còn |
| DB-09 | Vừa | Bản web giữ sẵn dữ liệu trên điện thoại nhưng chỉ dùng khi mất mạng. Mở lúc có mạng thì tải lại từ đầu | Mỗi lần mở: quản lý 2.150 KB, nhân viên 238 KB, trong khi phần đổi là 2,7 và 1,0 KB | Đã sửa và gộp, PR [#226](https://github.com/minhz99/Gantto/pull/226), bản 1.8.31 |
| DB-10 | Thấp | Sau mỗi lần lưu, 30 máy cùng hỏi một lúc | 73 lời gọi, khoảng 440 KB cho một thay đổi dự án | Để theo dõi |
| DB-11 | Thấp | Nộp hồ sơ mà mất câu trả lời của `offer_file` rồi bấm Thử lại thì có hai dòng, một dòng mãi chưa xong | 1 dòng mỗi lần, cộng vào DB-06 | Đã sửa, đã gộp, PR [#279](https://github.com/minhz99/Gantto/pull/279), gồm cả gắn file có sẵn. Còn sót: mất câu trả lời rồi bấm Huỷ thay vì Thử lại thì dòng đó vẫn nằm lại |
| DB-12 | Thấp | Phục hồi database từ bản sao lưu của Supabase thì số thứ tự lùi lại, máy đang mở bỏ qua bản mới và giữ dữ liệu cũ tới khi mở lại | PGlite, 2 trên 2 lần: máy chủ còn 5 dự án, máy vẫn hiện 29, sửa gì cũng báo chưa lưu dù máy chủ đã ghi | Đã sửa và gộp, PR [#225](https://github.com/minhz99/Gantto/pull/225), bản 1.8.31. Còn sót: số trên máy chủ đã vượt lại số cũ trước khi máy hỏi thì không nhận ra được, muốn chắc phải có dấu phiên bản trong database. Từ DB-09, điện thoại đang đóng lúc phục hồi cũng gặp ca này, tối đa một ngày rồi tự tải đủ. Sau khi phục hồi nên đưa lên một phiên bản web mới để mọi điện thoại tải đủ ngay. Hai lượt tải gửi liền nhau mà nằm hai phía của lúc phục hồi thì màn hình cũ thêm tối đa 60 giây rồi tự đúng |
| DB-13 | Thấp | Đổi một chuyến thì `pull(since)` của từng nhân viên dựng lại mọi chuyến bị ẩn của mọi năm để lấy một dòng | 5 năm: 73 đến 86 ms mỗi lượt, bỏ được khoảng hai phần ba | Đã duyệt, đã sửa, đã gộp, PR [#283](https://github.com/minhz99/Gantto/pull/283) |
| DB-14 | Thấp | `public.board()` không còn nơi nào gọi nhưng tài khoản nào cũng gọi được, và hỏi lại quyền cho từng dòng phân công | 5 năm: 414 đến 475 ms một lượt của nhân viên | Đã duyệt, đã sửa, đã gộp, PR [#283](https://github.com/minhz99/Gantto/pull/283) |
| DB-15 | Thấp | `private.tidy()`: một bước dọn hỏng thì cả ba bước bị huỷ, và trang Lưu trữ vẫn báo bình thường | Ép hỏng trên PGlite: 0 dòng được dọn, `health()` không báo. Chưa thấy hỏng thật | Đã duyệt, đã sửa, đã gộp, PR [#283](https://github.com/minhz99/Gantto/pull/283) |
| DB-16 | Vừa | Hạ quyền một tài khoản, hoặc gắn tài khoản sang người khác, mà máy đó lưu một việc trước khi biết thì dữ liệu theo quyền cũ nằm lại tới khi mở lại phần mềm. Sót của DB-07: máy vừa lưu thì số thứ tự vượt qua lúc đổi quyền nên `pull()` chỉ trả phần đổi | PGlite, 2 trên 2 lần: vẫn hiện 29 dự án và 117 buổi công, đúng ra 10 và 11 | Đã sửa và gộp, PR [#228](https://github.com/minhz99/Gantto/pull/228), bản 1.8.31. Còn sót: máy quản lý vắng quá 2.000 thay đổi mà lời hỏi tài khoản cứ hỏng trong khi tải vẫn chạy, thì mỗi thay đổi mới kéo theo một lượt tải đủ, màn hình đứng và báo mất mạng tới khi hỏi được |
| DB-17 | Vừa, sát Thấp | Hỏi được tài khoản mà tải dữ liệu hỏng thì máy thử lại đều đều, không thưa dần, vì `connect()` đặt lại nhịp ngay sau khi biết là ai. Database quá tải thì chính việc thử lại giữ nó quá tải | 10 phút: 198 lượt nếu hỏng ngay, 55 lượt nếu dừng sau 8 giây, đúng ra khoảng 22. Mô hình 30 máy, dữ liệu 5 năm, database chỉ còn một phần tư nhân: 15 phút không máy nào vào được, giãn dần thì vào đủ sau 255 giây. Từ nửa nhân trở lên hai cách gần như nhau | Đã sửa và gộp, PR [#240](https://github.com/minhz99/Gantto/pull/240), bản 1.8.32: chỉ đặt lại nhịp sau khi `pull()` xong. Test 10 phút hỏng liên tục: 201 lượt còn dưới 26. Chưa thấy trên Supabase thật |
| DB-18 | Thấp | Hàm `accounts` bỏ qua lỗi database ở bốn chỗ đọc rồi báo sang chuyện khác, không ghi log. Lúc dựng lại công ty thì người đó bị tính là hỏng ngay, không được tự thử lại | 2 trên 2 lần với lỗi quá giờ: quản trị thật bị báo "Chỉ quản trị mới quản lý được tài khoản." | Đã sửa, đã gộp, PR [#280](https://github.com/minhz99/Gantto/pull/280): có lỗi thì ghi log và trả 503. Hàm lên `VERSION` 3, chỉ có tác dụng ở công ty đã được đưa hàm mới lên |
| DB-19 | Thấp | Tạo tài khoản mà mất câu trả lời của bước tạo phần đăng nhập, hoặc bước ghi và bước gỡ cùng hỏng, thì email đó kẹt: danh sách không có, thêm lại báo "Email này đã có tài khoản." Gantto Admin không gỡ được | 2 trên 2 lần ở mỗi ca | Đã sửa, đã gộp, cùng PR [#280](https://github.com/minhz99/Gantto/pull/280): dùng lại phần đăng nhập đó với mật khẩu tạm mới và đóng phiên cũ. Mới thử với Supabase giả lập |
| DB-20 | Thấp | Quản lý bị hạ quyền rồi được trả lại mà `pull()` không biết, vì nhánh của quản lý không xét lần đổi quyền gần nhất. Phần sót của DB-07 và DB-16 | PGlite, 2 trên 2 lần: hạ quyền lúc kênh báo thay đổi đang đứt, tự chấm một buổi, trả lại quyền thì thiếu lần sửa của người khác. Hạ rồi trả quyền cách nhau dưới 0,25 giây thì có lúc chỉ còn phần của nhân viên | Đã duyệt, đã sửa, đã gộp, PR [#283](https://github.com/minhz99/Gantto/pull/283) |
| DB-21 | Thấp | Bản web mở hai thẻ cùng lúc: đăng xuất ở một thẻ thì bản giữ trên máy có lúc chưa được xoá ngay | Test với ổ đĩa giả, 2 trên 2 lần. Chưa thấy trên trình duyệt thật | Đã sửa, đã gộp, PR [#282](https://github.com/minhz99/Gantto/pull/282): trước và sau khi ghi, thẻ xem phiên dùng chung còn đúng người không |
| DB-22 | Thấp | Xoá dự án thì chuyến của nó được giữ, có chủ ý. Nhưng `view_moved()` bỏ qua lúc dự án bị xoá hoặc được thêm lại, nên `pull(since)` không nhắc tới chuyến đó: nhân viên vẫn thấy chuyến đã hết hiện, hoặc thiếu chuyến vừa hiện lại, tới lần tải đủ kế tiếp. Dữ liệu trên máy chủ không mất | PGlite, cả hai chiều: xoá thì máy còn 1 chuyến, tải đủ có 0; thêm lại thì ngược lại. Giống lỗi lệch `trips` ở lượt bão `179877336202` của CI, chưa chạy lại được đúng lượt đó | Đã sửa trong `20270101010000_chuyen_theo_du_an.sql`, ra cùng bản 1.9.1. Có từ trước 1.9.0 |
| DB-23 | Thấp | Mỗi máy ghi một lượt vào database mỗi ngày và đánh dấu bằng `localStorage`. Bộ nhớ đầy hoặc bị chặn thì lượt hỏi nào cũng ghi | 600 lượt ghi trên 600 lượt hỏi, đúng ra 1 | Đã sửa, đã gộp, PR [#284](https://github.com/minhz99/Gantto/pull/284): nhớ thêm trong phần mềm đang mở |
| DB-24 | Thấp | O-05 trong `docs/audit/STATE.md`: điện thoại bị máy chủ thông báo từ chối hẳn thì hàm `push` đọc cả dữ liệu ở mọi lượt | 58 lượt, 23,2 MB một ngày, bình thường 3 lượt | Đã sửa, đã gộp, PR [#285](https://github.com/minhz99/Gantto/pull/285): mã 4xx trừ 408, 425, 429 thì coi như đã báo |
| DB-25 | Vừa | Lời gọi tới Supabase không có giờ chờ. Kết nối treo mà không báo lỗi thì hàng chờ lưu đứng mãi, hàm `mcp` và `push` chạy tới khi bị Supabase ngắt | Máy chủ giả nhận kết nối mà không trả lời: lời gọi không bao giờ xong. Chưa thấy trên Supabase thật | Đã sửa, đã gộp, PR [#286](https://github.com/minhz99/Gantto/pull/286): ứng dụng chờ 2 phút, hai hàm 30 giây, rồi coi như mất mạng. Nâng cấp database và tải file bộ cài không bị giới hạn |
| DB-26 | Vừa | Hỏi "người này là ai" chậm: bảy hàm như `private.role()`, `private.let_in()` viết bằng `language sql`, mà Postgres 17 lập lại kế hoạch chạy cho hàm SQL ở mỗi câu lệnh. `save()` chạy nhiều câu lệnh cho mỗi dòng nên hỏi lại 11 lần mỗi dòng, trong lúc giữ khoá ghi của cả công ty | 500 buổi công: gọi 5.501 lần, khoảng 83% của 2,8 giây. Khôi phục 6.000 thay đổi, database 1 nhân: 43,7 giây, lượt lưu của người khác phải chờ từng nhóm 3,5 giây | Đã duyệt ngày 02/01/2027, đã làm, PR [#311](https://github.com/minhz99/Gantto/pull/311), xem dưới |
| DB-27 | Cao khi dữ liệu lớn dần | `pull()` toàn bộ dựng cả bộ dữ liệu thành `jsonb` trong bộ nhớ rồi mới đổi ra chữ. Nhiều máy mở cùng lúc thì Postgres hết bộ nhớ, tự khởi động lại và mọi máy mất kết nối | Quản lý, 5 năm: 251 MB bộ nhớ riêng để trả về 11,4 MB. 30 máy mở cùng lúc: 3 năm dữ liệu với 512 MB RAM thì sập, 5 năm với 1 GB cũng sập, 1 năm với 512 MB thì chịu được nhưng đã dùng 443 MB. Chưa thấy trên Supabase thật | Đã duyệt ngày 02/01/2027, đã làm, PR [#311](https://github.com/minhz99/Gantto/pull/311), xem dưới |
| DB-28 | Vừa | Ai sửa một dự án thì mọi máy gọi lại `notices()`, mỗi lượt mở lịch sử mọi dự án của công ty trong 30 ngày rồi mới lọc theo người hỏi | 5 năm, 2.700 dòng lịch sử: nhân viên 26,8 còn 8,5 ms, quản lý không gắn với ai 22,7 còn 2,7 ms. Giống hệt trên 62 tổ hợp người và quyền | Đã làm, chờ gộp, PR [#312](https://github.com/minhz99/Gantto/pull/312) |
| DB-29 | Thấp | `claude_pull()`, chạy ở mỗi lần dùng công cụ MCP, còn dựng cả bộ dữ liệu thành `jsonb` như `pull()` trước DB-27 | 5 năm, quản lý: 247 còn 111 ms, bộ nhớ cao nhất 92 còn 65 MB. Dữ liệu giống hệt | Đã làm, chờ gộp, PR [#314](https://github.com/minhz99/Gantto/pull/314) |

### DB-02: đề xuất

Đã duyệt. Làm ở từng công ty, cả công ty mới tạo:

1. Trên trang Supabase của công ty: Authentication, Audit Logs, tắt **Write audit logs to the database**, bấm **Save changes**. Muốn trở lại thì bật lên. Nhật ký vẫn xem được trên trang của Supabase, chỉ không còn tra bằng SQL.
2. Dòng đã có thì để nguyên, chưa duyệt xoá. Chạy câu 2 trong `do-luong.sql` để biết chúng chiếm bao nhiêu.

Gantto Admin không tự tắt được: trường `AUDIT_LOG_DISABLE_POSTGRES` chỉ có trong API nội bộ của trang Supabase, API công khai `config/auth` không có, xem ngày 01/01/2027.

Đo thêm ngày 31/12/2026 bằng thư viện Supabase thật và đồng hồ giả: một máy để mở làm mới token 24 lần mỗi ngày, đúng mức thấp nhất, không có lời gọi thừa. Cửa sổ ẩn vẫn 24 lần, vì lượt hỏi mỗi phút kéo theo làm mới. Cách giảm không đụng cấu hình Supabase: máy nằm ở khay, không lưu hồ sơ và không có việc đang gửi thì thôi hỏi, hiện lại thì nối ngay. Đổi lại máy đó báo việc mới chậm hơn, nên cần chủ dự án chọn.

### DB-13, DB-14, DB-15, DB-20: số đo

Nằm trong `20270101030000_tai_nhe_don_rieng.sql`. Không đụng dòng dữ liệu nào của công ty. Muốn quay lại thì thêm một file nâng cấp đưa các hàm về định nghĩa cũ.

PGlite, 1.200 dự án, 5.000 chuyến, 15.000 phân công, tài khoản nhân viên:

| Mã | Cũ | Mới |
|---|---|---|
| DB-13, `pull()` sau khi đổi hai chuyến | 124 ms | 9 ms, câu trả lời giống hệt |
| DB-14, `board()` | 887 ms | 146 ms, câu trả lời giống hệt |
| DB-15, ép bước dọn sổ chạy nền hỏng | Mã nối quá hạn không được dọn, không báo | Vẫn dọn, `health()` nói bước nào hỏng |
| DB-20, hạ quyền quản lý rồi trả lại | Chỉ trả phần đổi | Tải đủ |

### DB-26, DB-27: số đo

| | DB-26 | DB-27 |
|---|---|---|
| File SQL | [`20270102010000_hoi_quyen_nhanh.sql`](../../supabase/migrations/20270102010000_hoi_quyen_nhanh.sql) | [`20270102020000_tai_du_nhe.sql`](../../supabase/migrations/20270102020000_tai_du_nhe.sql) |
| Việc làm | Đổi bảy hàm sang `plpgsql`, điều kiện bên trong giữ nguyên | `pull()` ghép thẳng thành chữ, trả về `json` thay cho `jsonb` |
| Dòng dữ liệu bị đụng | 0 | 0 |
| Khoá | Chỉ thay định nghĩa hàm, không khoá bảng nào | Như bên, nhưng phải xoá rồi tạo lại hàm: lời gọi đúng lúc đó có thể hỏng một lần, máy tự gọi lại |
| Sao lưu | `public.upgrade()` tự sao lưu trước khi chạy | Như bên |
| Quay lại | Thêm một file nâng cấp đưa các hàm về định nghĩa cũ | Như bên |

Đo trên Postgres 17.6:

| | Cũ | Mới |
|---|---|---|
| DB-26, `save()` 500 buổi công | 2.782 ms | 642 ms |
| DB-26, `save()` một buổi công | 9,6 ms | 4,3 ms |
| DB-26, `pull()` 10 thay đổi, nhân viên, 5 năm | 23 ms | 12 ms |
| DB-27, `pull()` toàn bộ của quản lý, 5 năm | 251 MB, 936 ms | 122 MB, 461 ms |
| DB-27, 30 máy mở cùng lúc, 1 năm, 512 MB, 10 kết nối | 443 MB | 293 MB |
| DB-27, như trên, 3 năm, 5 kết nối | Sập | Chịu được, 348 MB |
| DB-27, như trên, 3 năm, 10 kết nối | Sập | Vẫn sập một lần |
| DB-27, như trên, 5 năm, 1 GB, 10 kết nối | Sập | Chịu được, 673 MB |
| Cả hai, khôi phục 6.000 thay đổi, 1 nhân, 30 máy đang mở | 43,7 giây | 13,6 giây |

Đã thử: bảy hàm của DB-26 cho kết quả giống hệt trên 12.964 tổ hợp tài khoản, phiên, cách đăng nhập và máy quản trị, quyền gọi hàm giữ nguyên. `pull()` của DB-27 trả về giống hệt từng dòng, từng khoá trên 15 câu hỏi của quản lý và nhân viên. Chạy cả hai file trong một bản sao repo: 835/835 test, mô phỏng 37/37.

Giới hạn của số đo: bộ nhớ bị chặn cứng, không có bộ nhớ tráo đổi, và chỉ có Postgres trong đó. Trên Supabase các dịch vụ khác cùng chia RAM. Gói Nano có tối đa 0,5 GB, Micro 1 GB ([tài liệu](https://supabase.com/docs/guides/platform/compute-and-disk), đọc qua kết quả tìm kiếm). Số kết nối của PostgREST do Supabase đặt theo cỡ máy, chưa biết chính xác, nên thử cả 5 và 10.

Chưa sửa: sao lưu đêm dùng tới 425 MB ở 5 năm, tính cả phần bộ nhớ chung, mỗi lần chỉ một lượt. Gói miễn phí giữ 3 năm dữ liệu trở lên thì vẫn nên nâng lên gói có 1 GB RAM.

## Đã xong

- **DB-01**, PR #115 và #116, ra từ bản 1.8.20: 2.000 hồ sơ, `files()` của quản lý từ 478 còn 27 đến 47 ms, nhân viên từ 146 còn 4 đến 6 ms (cùng PGlite, bản cũ và bản mới).
- **DB-03**, PR #117, ra từ bản 1.8.20: điện thoại đã đủ 3 tin thì mỗi lượt từ 464 KB còn 0,3 KB.

## Đã biết từ trước, không báo lại

- `private.log` lớn dần tới khi bật chuyển lịch sử, xem `docs/hub.md`. Gantto Admin đã báo từ 75% và 85%.
- Mỗi lần gọi công cụ MCP tải lại toàn bộ dữ liệu, tối đa 700 kB theo `supabase/size.test.ts`.
- Hàm `accounts` nhận mã nối điện thoại khi chưa đăng nhập, không giới hạn số lần gọi. Mỗi lần chỉ tra một dòng theo chỉ mục, mã sống 3 phút.

## Đã kiểm, không thấy vấn đề

- Chính sách phân quyền đều bọc hàm trong `(select ...)` nên chỉ tính một lần. `hidden_trips()` cũng vậy.
- Gửi lại khi mất mạng có giãn dần và ngẫu nhiên, kênh Realtime được gỡ khi đăng xuất.
- `private.tidy()` có đủ quyền xoá `cron.job_run_details` trên ảnh Postgres của Supabase.
- Bản sao lưu trong database có giới hạn: 30 bản tự động, 20 bản tay.
- Quyền: 63 hàm `public`, `anon` không gọi được hàm nào. 31 bảng đều bật RLS. Phiên đã đóng mà token còn hạn thì mọi hàm đọc ghi đều chặn. Thử trên PGlite.
- Nghe lại kênh Realtime 5 lần vẫn còn đúng một kênh, gỡ rồi thì không còn lượt hỏi nào.
- Chuyển lịch sử công ty 1 năm: 31.626 dòng thành 15 gói, mỗi gói dưới 0,4 giây. Bảng còn 3,5 MB sau khi dọn.
- `health()`, `history_cut()`, `snapshots()`, `upgrade()` ở quy mô 5 năm đều dưới giới hạn 8 giây (`upgrade()` có giới hạn riêng 120 giây).
- 30 máy trong một ngày làm việc 10 giờ, chạy `store.ts`, `cloud.ts`, `transfer.ts` thật: 50.552 lời gọi ở `cd4f2e4`, 51.184 ở `1800b13`. Mỗi lần kênh nối lại chỉ thêm một lượt hỏi tài khoản. Cuối ngày cả 30 máy khớp dữ liệu.
- `push_work()` quét cả bảng `duties` ở trường hợp xấu nhất (cấm mọi chỉ mục, 5 năm): chỉ thêm khoảng 9 ms mỗi lượt.
- Sao lưu đêm giữ khoá ghi 0,06 đến 0,07 giây ở 1 năm, 0,4 đến 0,6 giây ở 5 năm. Lượt lưu nào trùng lúc đó chỉ chờ chừng ấy.
- Hàm `mcp`: một yêu cầu gộp 500 lời gọi công cụ chỉ tốn 2 lời gọi database. Hàm `push`: gửi thông báo có giờ chờ và gửi theo nhóm 10.
- Egress sau khi nén gzip, dữ liệu giả lặp nhiều nên dữ liệu thật sẽ nén kém hơn: quản lý tải toàn bộ 2.150 còn 114 KB ở 1 năm, 10.732 còn 538 KB ở 5 năm. Danh sách 2.000 hồ sơ 463 còn 67 KB.
- `view_moved()` từ bản 1.9.1, PGlite, 1.200 dự án và 5.000 chuyến: 200 dự án mới thêm thì từ 0,4 lên 1,5 ms. Xoá một dự án còn chuyến thì mỗi nhân viên tải lại đủ một lần, đúng như DB-22 cần.
- `part_person()` từ bản 1.9.2: 20 lượt xoá rồi thêm lại một người, tài khoản nối lại đúng, `private.parted` không còn dòng nào.

- Deadlock khi quản trị sửa tài khoản đúng lúc nơi khác xoá người gắn với nó: có thật, 4 trên 4 lượt khi ép đúng thứ tự, nhưng PostgREST tự chạy lại nên cả hai việc đều xong, chỉ chậm thêm 1 giây.
- Việc dọn hằng đêm chạy qua `pg_cron` thật: mã nối quá hạn và sổ `cron.job_run_details` quá 7 ngày được xoá, `private.beats` ghi đúng. `net._http_response` tự xoá sau 6 giờ.
- 20 người lưu trong 2 giây, 30 máy chạy mã thật của ứng dụng: khoảng nửa số `pull()` là trùng nhưng mỗi lần lưu chỉ tốn 0,2 giây CPU, mọi máy khớp dữ liệu. Khôi phục 6.000 thay đổi thì không lượt nào trùng. Gộp lượt hỏi không đáng làm.
- `notices()` lọc `private.log` theo ngày mà không có chỉ mục: vẫn 42 ms ở 5 năm.
- Đổi tên khách hàng của một dự án thì 25 trên 29 máy tải đủ cùng lúc, đúng như `view_moved()` cần. 512 MB RAM, 3 năm, 10 kết nối: chịu được, lâu nhất 1,2 giây.

- Nâng cấp từ 1.9.6 lên hai file của DB-26, DB-27 bằng `public.upgrade()` thật, dữ liệu 5 năm, 50 bản sao lưu, bốn máy đang gọi liên tục: 2,2 đến 2,7 giây, không lời gọi nào hỏng, chậm nhất 1 giây, `pull()` trước và sau giống hệt từng bảng.
- `surveys()` xét mỗi loại đơn vị một lần thay vì từng đơn vị: 19,9 còn 14,9 ms, không đáng đổi.
- `save()` hỏi quyền khoảng ba lần mỗi dòng, chiếm gần nửa thời gian, còn 0,5 ms mỗi buổi công. Muốn bỏ thì phải nhớ quyền trong phiên, đổi lấy rủi ro phân quyền, không đáng.
- `private.log` giữ cả bản trước và bản sau của mỗi lần sửa, bản trước chiếm khoảng một nửa. Chỉ giữ phần đổi thì bớt được chừng ấy nhưng phải sửa mọi hàm đọc lịch sử và dạng gói của Hub. Bật chuyển lịch sử đã giải quyết được, nên để nguyên.
- `push_work()`: điện thoại không có gì để báo vẫn được xét lại mỗi sáng, nên số thứ tự cũ không lùi quá một ngày.

## Chưa kiểm được

- `auth.refresh_tokens`: mỗi lần làm mới thêm một dòng, 483 byte. GoTrue chỉ dọn dòng cũ khi bật `GOTRUE_DB_CLEANUP_ENABLED`, chưa biết Supabase có bật không. Không bật thì 30 máy thêm 38 đến 127 MB mỗi năm. `realtime.messages`: bộ thử không có máy chủ Realtime. Câu 2 trong `do-luong.sql` cho biết bảng nào lớn.
- Ba chỉ mục có thể thừa ngoài DB-05: `projects_tech_idx`, `projects_sales_idx`, `files_project`, tổng 256 KB ở 5 năm, không lần nào được dùng trong bộ lời gọi thử. `trips_project` thì có dùng, đừng bỏ. Cần `idx_scan` của production.
- Egress thật mỗi tháng. Ước tính ở 5 năm: tải lại lúc mở phần mềm khoảng 2,2 GB, bật Xem chấm công của nhau thì khoảng 9,8 GB, đều chưa nén. Chưa biết Supabase tính trước hay sau khi nén.
- RAM và số kết nối PostgREST thật của từng công ty, để biết DB-27 còn cách bao xa: xem trang Reports, mục Database, trên Supabase.

## Nhật ký

- 30/12/2026: lần đầu, rà toàn bộ. Tìm ra DB-01 đến DB-06. Chủ dự án duyệt sửa DB-01 và DB-03, mở PR #115, #116, #117. DB-02 còn chờ duyệt.
- 31/12/2026, lần 2: đo lại trên PGlite vì không có Docker. DB-01, DB-03 xong. Tìm ra DB-07 đến DB-15, sửa DB-07 ở PR #219, DB-08 ở PR #220. O-05 trong `docs/audit/STATE.md` đo được: máy chủ thông báo trả 403 thì một ngày đọc cả dữ liệu 58 lượt, 23,2 MB, bình thường 3 lượt.
- 01/01/2027, lần 3: đo trên PGlite. Tìm ra DB-16 đến DB-21, sửa DB-12, DB-09, DB-16 ở PR #225, #226, #228. Các bản sửa qua hai lượt soi độc lập, tìm ra chín chỗ do chính bản sửa gây ra: đã vá sáu trong cùng PR, ba chỗ nhẹ còn lại ghi ở DB-12 và DB-16.
- 01/01/2027: chủ dự án duyệt gộp PR #225, #226, #228, #234 và cho ra bản 1.8.31.
- 01/01/2027: chủ dự án cho sửa tiếp, sửa DB-17 ở PR #240.
- 01/01/2027: DB-17 ra cùng bản 1.8.32.
- 01/01/2027: CI của #262 hỏng ở bài bão ngẫu nhiên, truy ra DB-22. Chạy lại thì đạt, mã đồng bộ không đổi so với 1.8.32.
- 01/01/2027: chủ dự án duyệt DB-22. Chỉ thay thân `view_moved()`. Bài ngẫu nhiên trong `supabase/pull.test.ts` nay có cả xoá dự án mà giữ chuyến và thêm lại dự án; bỏ bản sửa thì bài này hỏng. 763/763 test, lint đạt, chạy trên PGlite.
- 01/01/2027, lần 4: rà phần đổi tới bản 1.9.2, không có vấn đề mới. Sửa DB-11 ở PR #279, DB-18 và DB-19 ở PR #280, phần sót của DB-08 ở PR #281. Máy chạy không có Docker nên chưa chạy `npm run test:sim` tại chỗ.
- 01/01/2027: chủ dự án duyệt DB-02. Sửa DB-21 ở PR #282. Gộp và thử đề xuất cho DB-13, DB-14, DB-15, DB-20.
- 01/01/2027: chủ dự án duyệt DB-13, DB-14, DB-15, DB-20, làm ở PR #283.
- 01/01/2027: chủ dự án cho gộp PR #279, #280, #281, #282, #283.
- 01/01/2027, lần 5: tìm ra DB-23 đến DB-25, sửa ở PR #284, #285, #286. Không thấy lỗi trong các bản sửa của lần 4.
- 01/01/2027: chủ dự án cho gộp PR #284, #285, #286 và phát hành 1.9.3.
- 02/01/2027, lần 6: có Docker trở lại. Tìm ra DB-26 và DB-27, cả hai cần đổi database nên chờ duyệt. Đóng mục deadlock và mục dọn hằng đêm.
- 02/01/2027: chủ dự án duyệt DB-26, DB-27, làm ở PR #311. Chưa phát hành.
- 02/01/2027, lần 7 đến 9: chủ dự án bảo chạy liên tục tới khi hết lỗi và mở PR, không cần hỏi lại. Mở PR #312, #313, #314, chưa gộp. Dừng vì lần 9 không có vấn đề mới. Phần còn lại cần số đo của production, xem mục Chưa kiểm được. Đọc lại các hàm SQL, `store.ts`, `cloud.ts`, `transfer.ts`, hai hàm `accounts` và `push`, phần máy chủ của `mcp`.
