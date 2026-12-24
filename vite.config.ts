import fs from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Hai bản dựng nối thẳng Supabase: `--mode app` cho ứng dụng .exe, `--mode web` cho trang chỉ xem. */
function cloud(mode: string) {
  if (mode !== 'app' && mode !== 'web') return null;
  const saved = JSON.parse(fs.readFileSync(new URL('./supabase/project.json', import.meta.url), 'utf8'));
  const url = process.env.QLDA_SUPABASE_URL ?? saved.url, key = process.env.QLDA_SUPABASE_KEY ?? saved.key;
  if (key && !key.startsWith('sb_publishable_')) throw new Error('supabase/project.json chỉ được chứa khoá công khai, bắt đầu bằng sb_publishable_.');
  return { target: mode, url, key };
}

// base tương đối để bản dựng chạy được ở bất kỳ đường dẫn nào.
export default defineConfig(({ mode }) => {
  const c = cloud(mode);
  return { base: './', plugins: [react()], define: { __CLOUD__: JSON.stringify(c) }, build: c ? { outDir: `dist-${mode}` } : {} };
});
