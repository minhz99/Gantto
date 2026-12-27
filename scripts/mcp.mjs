// Dựng hàm mcp (kết nối Claude), và đưa lên Supabase nếu có mã truy cập. Bình thường Gantto Admin tự làm việc này, xem docs/claude.md.
//   npm run mcp                        chỉ dựng, ra dist-mcp/index.js
//   npm run mcp -- --ref abcdefgh...   dựng rồi đưa lên dự án Supabase có mã đó
// Mã truy cập Supabase đọc từ biến môi trường SUPABASE_ACCESS_TOKEN, không ghi vào đâu.
import fs from 'node:fs';
import { bundleMcp } from './mcp-build.mjs';

const arg = name => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] ?? '' : ''; };
const source = await bundleMcp();
fs.mkdirSync('dist-mcp', { recursive: true });
fs.writeFileSync('dist-mcp/index.js', source);
console.log(`Đã dựng dist-mcp/index.js (${Math.round(source.length / 1024)} KB).`);

const ref = arg('ref');
if (!ref) process.exit(0);
if (!/^[a-z0-9]{20}$/.test(ref)) throw new Error('--ref là mã dự án Supabase, 20 chữ thường và số, nằm trong địa chỉ https://<mã>.supabase.co.');
const token = process.env.SUPABASE_ACCESS_TOKEN ?? '';
if (!token) throw new Error('Đặt biến môi trường SUPABASE_ACCESS_TOKEN là mã truy cập Supabase rồi chạy lại.');
const form = new FormData();
form.append('metadata', JSON.stringify({ name: 'mcp', entrypoint_path: 'index.js', verify_jwt: false })); // hàm tự kiểm token của mình
form.append('file', new Blob([source], { type: 'application/javascript' }), 'index.js');
const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/functions/deploy?slug=mcp`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
if (!r.ok) throw new Error(`Supabase báo lỗi ${r.status}: ${(await r.text()).slice(0, 300)}`);
console.log(`Đã đưa hàm mcp lên. Địa chỉ để thêm vào Claude:\nhttps://${ref}.supabase.co/functions/v1/mcp`);
