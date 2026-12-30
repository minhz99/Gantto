// Nối điện thoại bằng mã QR. Mã nằm sau dấu # của địa chỉ nên không bao giờ được gửi tới nơi chứa trang web.
const MARK = 'noi=';
/** 256 bit ngẫu nhiên, dùng cho mã trong QR và cho khoá riêng của điện thoại. */
export const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const pairUrl = (site: string, code: string) => `${site}#${MARK}${code}`;
/** Nhận địa chỉ trong mã QR, hoặc phần sau dấu #. Mã QR của trang khác thì bỏ qua. */
export function codeIn(text: string, here: string): string | null {
  const [page, hash = ''] = text.split('#');
  if (page && page.replace(/\/$/, '') !== here.split('#')[0].replace(/\/$/, '')) return null;
  return /^noi=([\w-]{43})$/.exec(hash)?.[1] ?? null;
}
/** Mã QR nối điện thoại, nhưng của một địa chỉ khác trang đang mở: ví dụ bản web vừa đổi tên miền mà Gantto trên màn hình chính vẫn mở địa chỉ cũ. */
export function elsewhere(text: string, here: string): boolean {
  const hash = text.split('#')[1] ?? '';
  return /^https:\/\//.test(text) && /^noi=[\w-]{43}$/.test(hash) && codeIn(text, here) === null;
}
/** Lấy mã trên thanh địa chỉ rồi xoá đi, để không nằm lại trong lịch sử duyệt web. */
export function takeCode(): string | null {
  const code = codeIn(location.hash, location.href);
  if (location.hash.startsWith(`#${MARK}`)) history.replaceState(history.state, '', location.pathname + location.search);
  return code;
}

/** Tên máy để người dùng nhận ra lúc xác nhận và lúc gỡ. */
export function deviceName(agent: string): string {
  if (/iPhone/.test(agent)) return 'iPhone';
  if (/iPad/.test(agent)) return 'iPad';
  const model = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(agent)?.[1].trim();
  if (/Android/.test(agent)) return model && model !== 'K' ? model : 'Điện thoại Android';
  return /Windows/.test(agent) ? 'Trình duyệt trên Windows' : /Macintosh/.test(agent) ? 'Trình duyệt trên máy Mac' : 'Trình duyệt';
}
