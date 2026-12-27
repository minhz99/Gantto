/** Nhân viên mở thẻ nào cũng gặp việc của mình trước, nên hai thẻ này mang tên khác. Người quản lý giữ tên gốc. */
const MINE: Partial<Record<string, string>> = { 'tong-quan': 'Việc của tôi', 'dieu-phoi': 'Lịch' };
export const tabName = (id: string, label: string, me: string) => (me && MINE[id]) || label;
