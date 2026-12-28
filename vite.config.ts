import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { bundleMcp, bundlePush } from './scripts/mcp-build.mjs';

/** Các bản dựng nối thẳng Supabase: `--mode app` cho Gantto, `--mode admin` cho Gantto Admin, `--mode web` cho bản web. */
function cloud(mode: string) {
  if (mode === 'vai') return { target: 'app', url: 'https://xem-thu.invalid', key: 'xem-thu', fixed: true }; // không bao giờ gọi tới, xem src/demo.ts
  const exe = mode === 'app' || mode === 'admin';
  if (!exe && mode !== 'web') return null;
  // Bộ cài .exe và bản web dùng chung cho mọi công ty nên không mang theo địa chỉ nào. QLDA_BUILT_IN chỉ dành cho bản dựng riêng,
  // để máy đang dùng bản cũ giữ được kết nối.
  const saved = !exe || !process.env.QLDA_BUILT_IN ? { url: '', key: '' } : JSON.parse(fs.readFileSync(new URL('./supabase/project.json', import.meta.url), 'utf8'));
  const url = process.env.QLDA_SUPABASE_URL ?? saved.url, key = process.env.QLDA_SUPABASE_KEY ?? saved.key;
  if (key && !key.startsWith('sb_publishable_')) throw new Error('supabase/project.json chỉ được chứa khoá công khai, bắt đầu bằng sb_publishable_.');
  return { target: exe ? 'app' : mode, url, key, fixed: !!process.env.QLDA_SUPABASE_URL };
}

/** Bản web không mang địa chỉ của công ty nào: Gantto Admin điền vào lúc đưa lên Cloudflare, xem src/site.ts. */
const web = {
  name: 'ban-web',
  transformIndexHtml: (html: string) => html.replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"'),
  // Sau cùng, để danh sách file cho sw.js có cả CSS.
  generateBundle: { order: 'post' as const, handler(this: { emitFile(f: object): void }, _: unknown, bundle: object) {
    for (const [fileName, from] of [['icon.png', 'web-icon'], ['icon-192.png', 'web-icon-192']]) this.emitFile({ type: 'asset', fileName, source: fs.readFileSync(new URL(`./src/${from}.png`, import.meta.url)) });
    const files = [...Object.keys(bundle).filter(f => /\.(js|css|woff2)$/.test(f)), 'icon-192.png'].map(f => `./${f}`).join(' ');
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: fs.readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8').replace('__VERSION__', version).replace('__FILES__', files) });
  } },
};
/** Gantto Admin mang theo cả bản web cùng phiên bản, gói trong một file để Tauri không chèn gì vào trang. */
const carry = {
  name: 'mang-ban-web',
  generateBundle(this: { emitFile(f: object): void }) {
    const from = new URL('./dist-web/', import.meta.url);
    const files = fs.readdirSync(from, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
      .map(f => path.join(f.parentPath, f.name)).sort()
      .map(f => ({ path: `/${path.relative(fileURLToPath(from), f).replaceAll('\\', '/')}`, data: fs.readFileSync(f).toString('base64') }));
    this.emitFile({ type: 'asset', fileName: 'ban-web.json', source: JSON.stringify(files) });
  },
};

/** Gantto Admin mang theo hàm mcp và hàm push đã gói sẵn, để tự cài lên Supabase cùng lúc với hàm accounts. Chỉ gói khi có phần nào cần tới. */
const BUNDLES: Record<string, () => Promise<string>> = { 'virtual:gantto-mcp': bundleMcp, 'virtual:gantto-push': bundlePush };
const mcp = {
  name: 'ham-mcp',
  resolveId: (id: string) => (id in BUNDLES ? `\0${id}` : null),
  load: async (id: string) => (id.startsWith('\0') && id.slice(1) in BUNDLES ? `export default ${JSON.stringify(await BUNDLES[id.slice(1)]())};` : null),
};

const version: string = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;
const schema = fs.readdirSync(new URL('./supabase/migrations/', import.meta.url)).sort().at(-1)!.replace('.sql', '');

export default defineConfig(({ mode }) => {
  const c = cloud(mode);
  // base tương đối để bản dựng chạy được ở bất kỳ đường dẫn nào.
  return { base: './', plugins: [react(), mcp, ...(mode === 'web' ? [web] : mode === 'admin' ? [carry] : [])], define: { __EDITION__: JSON.stringify(mode === 'app' || mode === 'web' ? 'staff' : mode === 'admin' ? 'admin' : 'all'), __PREVIEW__: JSON.stringify(mode === 'xemthu'), __WEB__: JSON.stringify(mode === 'web'), __DEMO__: JSON.stringify(mode === 'vai'), __CLOUD__: JSON.stringify(c), __SCHEMA__: JSON.stringify(schema), __VERSION__: JSON.stringify(version) }, build: { assetsInlineLimit: 0, ...(c || mode === 'xemthu' ? { outDir: `dist-${mode}` } : {}) } };
});
