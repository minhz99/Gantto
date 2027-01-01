# Theo dõi kiểm toán mã nguồn

Kiểm toán cuốn chiếu: mỗi lần đọc kỹ một số module, sau nhiều lần phủ hết repo. **Đọc file này trước mỗi lần chạy**, cập nhật nó khi xong. Không báo lại mục đã ghi, trừ khi nó xấu đi.

Hai tài liệu liên quan: [`AUDIT.md`](../../AUDIT.md) là đợt kiểm giao diện tại commit `e68a0a3`, [`docs/db-audit/STATE.md`](../db-audit/STATE.md) theo dõi tốc độ và dung lượng database.

Repo này công khai, nên lỗ hổng chưa vá chỉ được mô tả chung ở đây, không ghi cách khai thác.

## Vòng 1

Lần chạy gần nhất: 30/12/2026, commit `47d999a`, bản 1.8.20.

**Đã phủ 61%**: 13.234 trên 21.609 dòng, 12 trên 19 module. Không tính test, `sim/`, tài liệu, file sinh tự động (`schema.sql`, file khoá thư viện), ảnh và `.claude/skills` (không vào sản phẩm). "Đã kiểm" là đã đọc hết mọi file của module.

| Mã | Module | Rủi ro | Dòng | Kiểm gần nhất |
|---|---|---|---|---|
| M01 | Database, phân quyền: `supabase/migrations`, `scripts/schema.mjs`. Thân hàm đọc bản hiện hành trong `schema.sql` | Rất cao | 2.339 | 30/12/2026, `47d999a` |
| M02 | Hàm `accounts` | Rất cao | 130 | 30/12/2026, `47d999a` |
| M03 | Kết nối MCP: `src/mcp`, `src/supabase-env.ts` | Rất cao | 1.296 | 30/12/2026, `47d999a` |
| M04 | Thông báo đẩy: `src/push`, `notify.ts`, `sw.js`, `Notify.tsx` | Cao | 441 | 30/12/2026, `47d999a` |
| M05 | Đăng nhập, phiên, nối điện thoại, lưu và đồng bộ: `cloud`, `store`, `offline`, `outbox`, `access`, `Gate`, `Pair`, `Lock`, `Accounts`... | Rất cao | 2.139 | 30/12/2026, `47d999a` |
| M06 | Gửi nhận hồ sơ: `peer`, `transfer`, `disk`, `zipper`, `docs`, `Docs.tsx` | Cao | 992 | 30/12/2026, `47d999a` |
| M07 | Sao lưu, khôi phục, chuyển lịch sử: `vault`, `backup`, `history`, `sheets`, `revive`... | Cao | 830 | 30/12/2026, `47d999a` |
| M08 | Cài đặt, nâng cấp, Cloudflare, cập nhật: `install`, `functions`, `cloudflare`, `site`, `handover`... | Cao | 1.086 | 30/12/2026, `47d999a` |
| M09 | Vỏ Windows: `src-tauri` | Cao | 436 | 30/12/2026, `47d999a` |
| M10 | CI, phát hành, ký, cấu hình dựng: `.github`, `scripts`, `vite.config.ts` | Cao | 969 | 30/12/2026, `47d999a` |
| M11 | Quy tắc lõi: `logic`, `settings`, `company`, `trips`, `units`, `changes`, `migrate`... | Cao | 2.079 | 30/12/2026, `47d999a` |
| M12 | Chấm công: `attendance`, `present`, `Punch`, `Attendance.tsx` | Cao | 497 | 30/12/2026, `47d999a` |
| M13 | Màn hình quản trị: `Settings`, `Start`, `NewCompany`, `WebSite`, `Functions`, `Storage`, `ToAdmin`... | Vừa | 1.418 | **Chưa** |
| M14 | Dự án, khách hàng, nhân sự (giao diện): `Projects`, `ProjectForm`, `StepForm`, `Customers`, `People`... | Vừa | 1.134 | **Chưa** |
| M15 | Lịch, điều phối (giao diện): `Gantt`, `ByPerson`, `TimeBar`, `TripForm`, `timeline`, `drag`... | Vừa | 1.610 | **Chưa** |
| M16 | Tổng quan, tìm nhanh, chuông, TV: `Overview`, `Work`, `Bell`, `Finder`, `Tv`... | Thấp | 810 | **Chưa** |
| M17 | Khung giao diện chung: `App`, `ui`, `menu`, `actions`, `shot`, `Personal`... | Vừa | 1.422 | **Chưa** |
| M18 | Bản xem thử, dữ liệu mẫu: `demo`, `demodocs`, `seed` | Thấp | 449 | **Chưa** |
| M19 | CSS | Thấp | 1.532 | **Chưa** |

Lần sau: code đã đổi từ `47d999a` và nơi gọi tới nó, rồi M13, M14, M17.

## Đã sửa

| Mã | Mức | Lỗi | Chỗ | Test | PR |
|---|---|---|---|---|---|
| A-01 | Cao | MCP tìm người theo họ tên thì lấy người đầu tiên, kể cả người đã nghỉ việc. Trùng họ tên là giao dự án, chuyến đi và quyền cho sai người mà không báo | `src/mcp/tools.ts:40` | `src/mcp/tools.test.ts`, "hai người cùng họ tên" | [#119](https://github.com/minhz99/Gantto/pull/119), đã gộp |
| A-02 | Vừa | Bấm Huỷ lúc đang chờ database nhận tên file thì file vẫn được gửi | `src/transfer.ts:188` | `src/transfer.hub.test.ts`, "huỷ lúc đang chờ database" | [#120](https://github.com/minhz99/Gantto/pull/120), đã gộp |
| A-03 | Vừa | Ngày nghỉ, hoặc khi tắt chấm công, ai bật nhắc chấm công thì `push_work()` đọc cả dữ liệu 16 lần mỗi tối mà không gửi gì | `src/push/plan.ts:83` | `src/push/plan.test.ts`, "ngày nghỉ" | [#121](https://github.com/minhz99/Gantto/pull/121), đã gộp |
| A-04 | Vừa | "Điền ngày trống theo lịch" chấm cả những ngày trước khi người đó được thêm vào Nhân sự: thêm ngày 21/12 mà được 18 công tính từ 1/12. Trước đây là Q-01, chủ dự án duyệt sửa ngày 30/12/2026 | `src/attendance.ts:106` | `src/attendance.test.ts`, "không điền những ngày trước khi"; `src/forms.test.tsx`, "người vừa thêm" | [#123](https://github.com/minhz99/Gantto/pull/123), đã gộp |
| A-05 | Vừa | Công cụ ký bộ cài được tải riêng ở bước có khoá ký, không đối chiếu mã băm. Nay nằm trong `package-lock.json`. Trước đây là Q-04, chủ dự án duyệt ngày 30/12/2026 | `.github/workflows/exe.yml`, `scripts/local-release.mjs` | `src-tauri/config.test.ts`, "công cụ thấy khoá ký" | [#124](https://github.com/minhz99/Gantto/pull/124), đã gộp |
| A-06 | Thấp | Máy lưu hồ sơ không dọn file nhận dở của lần nộp đã huỷ, nên nằm lại mãi. Nay mỗi ngày xoá file `.part` do Gantto đặt tên, quá 30 ngày và danh sách hồ sơ không còn nhắc tới. Trước đây là Q-02, chủ dự án duyệt ngày 30/12/2026 | `src/transfer.ts`, hàm `sweep` | `src/transfer.hub.test.ts`, "dọn file nhận dở" | PR riêng, chờ gộp |
| O-05 | Thấp | Máy chủ thông báo từ chối hẳn một điện thoại thì mỗi lượt trong giờ gửi lại đọc cả dữ liệu và thử lại | `src/push/webpush.ts`, `src/push/server.ts` | `src/push/plan.test.ts`, "từ chối hẳn" | [#285](https://github.com/minhz99/Gantto/pull/285), chờ gộp |
| S-01 | Vừa | Lời gọi Supabase từ ứng dụng không đặt giờ chờ | `src/limit.ts` | `src/limit.test.ts` | [#286](https://github.com/minhz99/Gantto/pull/286), chờ gộp |

A-01 đến A-04 ra cùng bản 1.8.21. A-06 chờ bản sau. A-01 và A-03 nằm trong hàm trên Supabase, nên còn phải chờ Gantto Admin đưa hàm bản mới lên.

## Chờ chủ dự án duyệt

| Mã | Mức | Việc | Vì sao, rủi ro |
|---|---|---|---|
| Q-03 | Vừa | Bật Dependabot alerts cho repo, hiện đang tắt. Thêm bước quét thư viện Rust | `npm audit` sạch nhưng thư viện Rust trong `Cargo.lock` chưa có gì quét. Bật cảnh báo không đổi mã nguồn |

DB-02 trong `docs/db-audit/STATE.md` cũng còn chờ duyệt.

## Còn mở, đã xác nhận, chưa sửa

| Mã | Mức | Lỗi | Chỗ | Bằng chứng |
|---|---|---|---|---|
| O-01 | Thấp | MCP sửa chuyến gắn với mốc đã xong, ngày về là hôm nay, vào khoảng 0 đến 7 giờ sáng thì mốc mất dấu xong: máy chủ chạy giờ UTC nên "hôm nay" còn là hôm qua | `src/trips.ts:91` | Chạy cùng đầu vào với giờ UTC và giờ Việt Nam ra hai kết quả |
| O-02 | Thấp | MCP nhận danh sách người hỗ trợ có tên lặp thì ghi người đó hai lần | `src/mcp/tools.ts:290`, `:324` | Đã chạy: `['kt3', 'kt3']` |
| O-03 | Thấp | Hai người làm cùng lúc, một người xoá dự án, một người thêm chuyến cho dự án đó: chuyến còn lại không thuộc dự án nào, và máy nhân viên hiện khác nhau tới lần tải lại toàn bộ | `private.view_moved()`, `private.changed_for_me()` | Thử ngẫu nhiên ở mức database. Trình tự xoá mà giao diện dùng thì không lệch |
| O-04 | Thấp | `supabase/schema.sql` không ghi quyền theo cột (`grant update (...)` trên `accounts`), nên nới quyền cột thì bản chụp không báo đỏ | `scripts/schema.mjs:24` | So với file nền dòng 387 |

## Nghi ngờ, chưa chứng minh được

- **S-02**: `pg_net` có giờ chờ ngắn trong khi lượt gửi thông báo có thể lâu nếu nhiều điện thoại (`src/install.ts:120`). Chưa rõ Supabase có dừng hàm khi bên gọi thôi chờ không. Cần đo trên dự án thật.
- **S-03**: hàm `mcp` gọi máy chủ đăng nhập từ một nơi chung, nên giới hạn số lần của Supabase Auth có thể tính chung cho cả công ty. Cần đo trên dự án thật.

## Báo động giả, đừng báo lại

- Nhân viên thấy tên khách hàng, ngày và người đi của chuyến thuộc dự án không được xem (`hidden_trips()`), và mốc khảo sát của mọi dự án (`surveys()`): có chủ ý, để xếp lịch không trùng. Nơi đến, việc, vai trò và thiết bị đã bị bỏ.
- `trips.project` và `files.project` không có khoá ngoại: có chủ ý, ghi trong file nền.
- Quản lý dự án đọc được email mọi tài khoản và khoá sao lưu đã bọc: cần cho việc tự lưu file sao lưu. Khoá bọc không mở được nếu thiếu khoá khôi phục.
- Phiên MCP của Quản trị sửa được cài đặt dù máy khác đang giữ tài khoản: đã ghi trong `docs/mcp.md`, chỉ gọi được hai hàm.
- Phiên không có `amr` được coi là phiên máy tính (`private.on_phone()`): máy chủ đăng nhập của Supabase luôn ghi mục này.
- `supabase/project.json` và khoá `sb_publishable_`: khoá công khai. Bước phát hành chặn không cho lọt vào bộ cài.
- Mật khẩu tối thiểu 6 ký tự, và mở đăng ký trong chốc lát khi cài công ty mới: chủ dự án đã quyết, lý do ghi trong `src/install.ts`.
- Khoá ký không có mật khẩu trong CI: khoá nằm trong secret của GitHub, có mật khẩu cũng phải để cùng chỗ.
- Công thức trong file CSV xuất ra: đã chặn ở `safe()` trong `src/sheets.ts`.

## Đã thử, không thấy lệch

- **Luật quyền** ở ứng dụng (`mayChange`, `rightsOf`) và ở database (`save()`, `keep_leads`, `private.rights`): 7.685 thay đổi ngẫu nhiên của nhân viên với vai trò, bộ phận, quyền riêng ngẫu nhiên, 0 chỗ khác nhau.
- **Khoá công** (`dutyOpen` và `private.duty_open`): 1.800 ngày ngẫu nhiên, 0 chỗ khác nhau.
- **Tải phần vừa đổi** cho nhân viên so với tải toàn bộ: 4.500 bước ngẫu nhiên theo trình tự của giao diện, 0 chỗ khác nhau.
- Quyền gọi hàm: `anon` không gọi được hàm nào, bảng nào cũng bật RLS. Hàm chạy bằng quyền chủ database đều đặt `search_path` rỗng.
- Secret: không thấy trong cây mã và 230 commit gần nhất. Bản clone không có đủ lịch sử cũ hơn.

## Mốc kiểm tra

Kết quả ở commit `47d999a`, trước khi sửa. Không có lỗi có sẵn nào.

| Kiểm tra | Kết quả |
|---|---|
| Type-check, lint, các bản dựng, `mcp`, `deno check` | Đạt |
| `npm test` | 442/442 test, 65/65 file. Mỗi PR ở trên thêm 1 test |
| `npm run test:sim` | 37/37 test, 5/5 file |
| `npm audit` | 0 lỗ hổng |
| Quét thư viện Rust, thử trên Windows, iPhone, Android thật | Chưa làm |

Chạy bộ mô phỏng trên máy cloud thì phải bật Docker trước: `dockerd &`.

## Nhật ký

- 30/12/2026: lần đầu. Chia repo thành 19 module, đọc 12 module rủi ro cao. Sửa A-01 đến A-03, ghi Q-01 đến Q-04, O-01 đến O-05, S-01 đến S-03.
- 30/12/2026: gộp PR #119 đến #122. Chủ dự án duyệt Q-01, thành A-04 trong bản 1.8.21.
- 30/12/2026: gộp PR #123, bản 1.8.21. Chủ dự án duyệt Q-04, thành A-05.
- 30/12/2026: phát hành 1.8.21, gộp PR #124. Bước cài thử trên Windows treo ở lần chạy đầu của bản này, chạy lại thì đạt, chưa rõ nguyên nhân. Chủ dự án duyệt Q-02, thành A-06.
