// Dựng hàm mcp (kết nối Claude) thành một file, và đưa lên Supabase nếu có mã truy cập. Hướng dẫn: docs/claude.md.
//   npm run mcp                                          chỉ dựng, ra dist-mcp/index.js
//   npm run mcp -- --ref abcdefgh --web https://gantto.cong-ty.workers.dev/
//                                                        dựng rồi đưa lên dự án Supabase abcdefgh
// Mã truy cập Supabase đọc từ biến môi trường SUPABASE_ACCESS_TOKEN, không ghi vào đâu.
import fs from 'node:fs';
import { build } from 'vite';

const arg = name => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] ?? '' : ''; };
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));

await build({
  configFile: false, logLevel: 'warn', define: { __VERSION__: JSON.stringify(version) },
  ssr: { noExternal: true, target: 'webworker' },
  build: { ssr: 'src/mcp/main.ts', outDir: 'dist-mcp', emptyOutDir: true, target: 'es2022', minify: false, rollupOptions: { output: { entryFileNames: 'index.js', format: 'es' } } },
});
const source = fs.readFileSync('dist-mcp/index.js', 'utf8');
if (/\bfrom\s+["'](?!\.)/.test(source) || /\brequire\(/.test(source)) throw new Error('Bản dựng còn trỏ tới thư viện ngoài, Supabase sẽ không chạy được.');
console.log(`Đã dựng dist-mcp/index.js (${Math.round(source.length / 1024)} KB).`);

const ref = arg('ref'), web = arg('web');
if (!ref) process.exit(0);
if (!/^[a-z0-9]{20}$/.test(ref)) throw new Error('--ref là mã dự án Supabase, 20 chữ thường và số, nằm trong địa chỉ https://<mã>.supabase.co.');
if (web && !/^https:\/\/[a-z0-9][a-z0-9.-]{1,250}\/?$/.test(web)) throw new Error('--web là địa chỉ bản web của công ty, dạng https://ten.workers.dev/');
const token = process.env.SUPABASE_ACCESS_TOKEN ?? '';
if (!token) throw new Error('Đặt biến môi trường SUPABASE_ACCESS_TOKEN là mã truy cập Supabase rồi chạy lại.');

async function call(method, path, body) {
  const r = await fetch(`https://api.supabase.com${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: body instanceof FormData ? body : JSON.stringify(body) });
  if (!r.ok) throw new Error(`Supabase báo lỗi ${r.status} ở ${path}: ${(await r.text()).slice(0, 300)}`);
  return r.json().catch(() => null);
}
if (web) {
  await call('POST', `/v1/projects/${ref}/secrets`, [{ name: 'GANTTO_WEB', value: web.replace(/\/*$/, '/') }]);
  console.log('Đã đặt GANTTO_WEB.');
}
const form = new FormData();
form.append('metadata', JSON.stringify({ name: 'mcp', entrypoint_path: 'index.js', verify_jwt: false })); // hàm tự kiểm token của mình
form.append('file', new Blob([source], { type: 'application/javascript' }), 'index.js');
await call('POST', `/v1/projects/${ref}/functions/deploy?slug=mcp`, form);
console.log(`Đã đưa hàm mcp lên. Địa chỉ để thêm vào Claude:\nhttps://${ref}.supabase.co/functions/v1/mcp`);
