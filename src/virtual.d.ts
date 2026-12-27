/** Hàm mcp cho Claude đã gói thành một file, vite.config.ts tạo lúc dựng. */
declare module 'virtual:gantto-mcp' {
  const code: string;
  export default code;
}
/** Hàm push gửi thông báo tới điện thoại, gói như hàm mcp. */
declare module 'virtual:gantto-push' {
  const code: string;
  export default code;
}
