// Điểm vào của hàm push khi chạy trên Supabase. scripts/mcp-build.mjs gói file này cùng các phần nó dùng thành một file.
import { handler } from './server';

declare const Deno: { env: { get(name: string): string | undefined }; serve(f: (req: Request) => Promise<Response>): void };
declare const __VERSION__: string;

/** Khoá mới nằm trong JSON {"default": "..."}, dự án cũ chỉ có khoá dạng cũ. */
const keyOf = (list: string, old: string) => {
  try { return JSON.parse(Deno.env.get(list) ?? '').default as string; } catch { return Deno.env.get(old) ?? ''; }
};

Deno.serve(handler({
  url: Deno.env.get('SUPABASE_URL') ?? '',
  key: keyOf('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'),
  secret: keyOf('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'),
  vapid: Deno.env.get('GANTTO_PUSH_KEY') ?? '',
  cron: Deno.env.get('GANTTO_PUSH_CRON') ?? '',
  version: __VERSION__,
}));
