// Phần chung của các hàm chạy trên Supabase (mcp, push): đọc địa chỉ và khoá của dự án từ biến môi trường.
import { limited } from './limit';

declare const Deno: { env: { get(name: string): string | undefined }; serve(f: (req: Request) => Promise<Response>): void };
declare const __VERSION__: string;

/** Khoá mới nằm trong JSON {"default": "..."}, dự án cũ chỉ có khoá dạng cũ. */
const keyOf = (list: string, old: string) => {
  try { return JSON.parse(Deno.env.get(list) ?? '').default as string; } catch { return Deno.env.get(old) ?? ''; }
};

export const setting = (name: string) => Deno.env.get(name) ?? '';
export const serve = (f: (req: Request) => Promise<Response>) => Deno.serve(f);
export const project = {
  url: setting('SUPABASE_URL'),
  key: keyOf('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'),
  secret: keyOf('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'),
  version: __VERSION__,
  send: limited((...a) => fetch(...a), 30_000),
};
