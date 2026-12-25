// Thông tin để hỏi hỗ trợ. Chỉ chép vào bộ nhớ tạm khi người dùng bấm, không tự gửi đi đâu.
const LINES = 20;
const seen: string[] = [];
export function remember(text: string) {
  if (!text) return;
  seen.push(`${new Date().toISOString()} ${text.slice(0, 400)}`);
  if (seen.length > LINES) seen.shift();
}
const text = (e: unknown) => (e instanceof Error ? e.stack ?? e.message : String(e));
export function watchErrors() {
  addEventListener('error', e => remember(text(e.error ?? e.message)));
  addEventListener('unhandledrejection', e => remember(text(e.reason)));
}
export const report = (role: string, online: boolean) => [
  `Projanto ${__VERSION__}, cơ sở dữ liệu ${__SCHEMA__}`, `Loại tài khoản: ${role || 'không có'}`, online ? 'Đang có kết nối' : 'Mất kết nối',
  navigator.userAgent, `Cửa sổ ${innerWidth}x${innerHeight}`, '', ...(seen.length ? seen : ['Chưa có lỗi nào']),
].join('\n');
