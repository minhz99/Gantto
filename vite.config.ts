import fs from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Các bản dựng nối thẳng Supabase: `--mode app` cho Gantto, `--mode admin` cho Gantto Admin, `--mode web` cho trang chỉ xem. */
function cloud(mode: string) {
  if (mode === 'vai') return { target: 'app', url: 'https://xem-thu.invalid', key: 'xem-thu', fixed: true }; // không bao giờ gọi tới, xem src/demo.ts
  const exe = mode === 'app' || mode === 'admin';
  if (!exe && mode !== 'web') return null;
  // Bộ cài .exe dùng chung cho mọi công ty nên không mang theo địa chỉ nào. QLDA_BUILT_IN chỉ dành cho bản dựng riêng,
  // để máy đang dùng bản cũ giữ được kết nối.
  const saved = exe && !process.env.QLDA_BUILT_IN ? { url: '', key: '' } : JSON.parse(fs.readFileSync(new URL('./supabase/project.json', import.meta.url), 'utf8'));
  const url = process.env.QLDA_SUPABASE_URL ?? saved.url, key = process.env.QLDA_SUPABASE_KEY ?? saved.key;
  if (key && !key.startsWith('sb_publishable_')) throw new Error('supabase/project.json chỉ được chứa khoá công khai, bắt đầu bằng sb_publishable_.');
  return { target: exe ? 'app' : mode, url, key, fixed: mode === 'web' || !!process.env.QLDA_SUPABASE_URL };
}

// base tương đối để bản dựng chạy được ở bất kỳ đường dẫn nào.
/** Trang web chung nằm ở nơi chứa web tĩnh, nên tự mang theo luật chỉ được nối tới đúng một Supabase. Bản .exe đặt luật này trong tauri.conf.json. */
const guard = (url: string) => ({
  name: 'csp',
  transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend' as const, attrs: { 'http-equiv': 'Content-Security-Policy',
    content: `default-src 'self'; img-src 'self' data:; connect-src 'self' ${url} ${url.replace(/^http/, 'ws')}; object-src 'none'; base-uri 'none'; form-action 'none'` } }],
});

const schema = fs.readdirSync(new URL('./supabase/migrations/', import.meta.url)).sort().at(-1)!.replace('.sql', '');

export default defineConfig(({ mode }) => {
  const c = cloud(mode);
  return { base: './', plugins: [react(), ...(c?.target === 'web' && c.url ? [guard(c.url)] : [])], define: { __EDITION__: JSON.stringify(mode === 'app' ? 'staff' : mode === 'admin' ? 'admin' : 'all'), __PREVIEW__: JSON.stringify(mode === 'xemthu'), __DEMO__: JSON.stringify(mode === 'vai'), __CLOUD__: JSON.stringify(c), __SCHEMA__: JSON.stringify(schema), __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version) }, build: { assetsInlineLimit: 0, ...(c || mode === 'xemthu' ? { outDir: `dist-${mode}` } : {}) } };
});
