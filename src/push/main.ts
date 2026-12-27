// Điểm vào của hàm push khi chạy trên Supabase. scripts/mcp-build.mjs gói file này cùng các phần nó dùng thành một file.
import { project, serve, setting } from '../supabase-env';
import { handler } from './server';

serve(handler({
  ...project,
  vapid: setting('GANTTO_PUSH_KEY'),
  cron: setting('GANTTO_PUSH_CRON'),
}));
