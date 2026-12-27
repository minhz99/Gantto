// Điểm vào của hàm mcp khi chạy trên Supabase. scripts/mcp-build.mjs gói file này cùng các phần nó dùng thành một file.
// Supabase tự đưa địa chỉ và các khoá vào biến môi trường, không ghi ở đâu trong mã nguồn. GANTTO_WEB không bắt buộc, xem server.ts.
import { project, serve, setting } from '../supabase-env';
import { handler } from './server';

serve(handler({
  ...project,
  web: setting('GANTTO_WEB'),
}));
