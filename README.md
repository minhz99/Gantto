# Quản lý dự án

Web quản lý dự án và điều phối nhân lực cho công ty khoảng 20 người, thay cho hai file Excel quản lý dự án và lịch trực thứ 7.

**Trạng thái: bản mẫu.** Dữ liệu là giả và chỉ lưu trong trình duyệt của từng người. Chưa có đăng nhập, phân quyền hay dữ liệu dùng chung.

## Chức năng

- **Tổng quan:** dự án quá hạn và sắp đến hạn, số dự án mỗi kỹ thuật phụ trách, trùng lịch, ai đi đâu hôm nay.
- **Dự án:** hợp đồng, các mốc, người phụ trách, thông tin khách hàng. Xem theo biểu đồ Gantt (kéo mốc để đổi ngày dự kiến), mốc tiến độ, việc của từng người hoặc dạng bảng.
- **Điều phối:** lịch người theo ngày, phân công cả nhóm, cảnh báo trùng trước khi lưu. Ba góc nhìn trên cùng dữ liệu: theo người, theo dự án (thanh thời gian) và tải công việc theo tuần.
- **Trực thứ 7:** xếp ca sáng/chiều theo nơi trực và tính công.
- **Nhân sự:** danh sách người của hai khối.

## Chạy trên Windows bằng nhấp đúp

Nhấp đúp `START.cmd`. File này tự chuẩn bị Node.js, thư viện và bản build, chỉ làm lại phần đã thay đổi, rồi mở <http://localhost:5173/>. Đóng cửa sổ để dừng.

- Máy chưa có Node.js phù hợp thì tải bản riêng vào `.start/node`, không cài vào Windows.
- Nhật ký 5 lần chạy gần nhất nằm trong `.start/logs`. Xóa thư mục `.start` không ảnh hưởng dữ liệu.
- Dữ liệu gắn với địa chỉ `localhost:5173`, nên khi cổng này bận, file báo lỗi chứ không tự đổi cổng.

## Chạy bằng lệnh

Cần Node.js 22 trở lên.

```sh
npm install
npm run dev      # mở địa chỉ hiện trong cửa sổ lệnh
npm test         # kiểm thử quy tắc nghiệp vụ
npm run build    # kiểm tra kiểu và dựng ra thư mục dist/
```

## Quy tắc nghiệp vụ

Nằm trong `src/logic.ts`:

- Mỗi kỹ thuật nên phụ trách tối đa 6 dự án chưa kết thúc. Vượt mức thì cảnh báo, không chặn.
- Mốc có ngày dự kiến và ngày xong. Quá ngày dự kiến mà chưa xong là trễ. Ngày khảo sát để trống thì lấy từ lịch điều phối.
- Giai đoạn tự suy ra: chưa khảo sát là sắp làm, đã khảo sát là đang làm, hết lịch hiện trường hoặc đã gửi bản mềm là đang viết báo cáo, xong mọi mốc là hoàn thành. Có thể chọn tay để thay thế.
- Trùng lịch: hai dự án phải đi trong cùng ngày, có việc trong ngày nghỉ, trực văn phòng khi đang đi công tác, hoặc trực hai nơi trong một ca. Viết báo cáo làm kèm việc khác được.
- Công trực thứ 7: mỗi ca công tác 1 công, mỗi ca văn phòng 0,5 công. Đủ công khi đạt ít nhất một nửa số thứ 7 trong tháng.

## Mã nguồn

TypeScript và React, dựng bằng Vite. `src/store.ts` là nơi duy nhất đọc và ghi dữ liệu, sẽ được thay bằng lời gọi máy chủ khi làm bản dùng chung.

## Dữ liệu thật

Không đưa file Excel, số giấy tờ, điện thoại hay liên hệ khách hàng lên repo này. `.gitignore` đã chặn các tệp Excel và CSV.
