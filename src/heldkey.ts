/** Giữ phím Enter thì nhịp lặp bấm tiếp vào nút nào vừa nhận con trỏ: xoá luôn mốc kế tiếp, hoặc đóng hộp vừa mở. Nhịp lặp chỉ tính ở đúng chỗ đã nhấn xuống. */
export function watchHeldKey() {
  let from: EventTarget | null = null;
  addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (!e.repeat) from = e.target;
    else if (e.target !== from) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
}
