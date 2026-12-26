// Chuẩn bị thư mục phát hành công khai: file cài đã ký và latest.json mà nút Cập nhật đọc.
// node scripts/release.mjs <thư mục nsis> <giao diện đã dựng> <thư mục ra>
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [from, web, out] = process.argv.slice(2);
const HOME = 'https://github.com/minhz99/Gantto/releases';
// Nơi chứa thứ hai, trên máy chủ khác của GitHub. Chỉ giữ bản mới nhất.
const SPARE = 'https://raw.githubusercontent.com/minhz99/Gantto/phat-hanh';
const stop = text => { console.error(`::error::${text}`); process.exit(1); };
const root = new URL('../', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');

const { version, plugins } = JSON.parse(read('src-tauri/tauri.conf.json'));
if (plugins.updater.endpoints.join() !== `${HOME}/latest/download/latest.json,${SPARE}/latest.json`) stop('Địa chỉ cập nhật trong tauri.conf.json khác với nơi phát hành.');

// Bộ cài công khai không được mang theo địa chỉ hay khoá của công ty nào.
const { url, key } = JSON.parse(read('supabase/project.json'));
const company = [new URL(url).hostname.split('.')[0], key];
for (const f of fs.readdirSync(web, { recursive: true, withFileTypes: true }).filter(f => f.isFile())) {
  const text = fs.readFileSync(path.join(f.parentPath, f.name), 'latin1');
  if (company.some(s => text.includes(s)) || /sb_secret_[\w-]{10}|sbp_[0-9a-f]{20}/.test(text)) stop(`${f.name} chứa địa chỉ hoặc khoá của một công ty.`);
}

const exe = fs.readdirSync(from).find(f => f.endsWith(`_${version}_x64-setup.exe`));
if (!exe) stop(`Không thấy bộ cài ${version}.`);
const name = `gantto_${version}_x64-setup.exe`;
fs.mkdirSync(out, { recursive: true });
const outExe = path.join(out, name);
fs.copyFileSync(path.join(from, exe), outExe);
const sha256 = createHash('sha256').update(fs.readFileSync(outExe)).digest('hex');
fs.writeFileSync(path.join(out, `${name}.sha256`), `${sha256}  ${name}\n`);
const schema = fs.readdirSync(new URL('supabase/migrations/', root)).sort().at(-1).replace('.sql', '');
const signature = fs.readFileSync(path.join(from, `${exe}.sig`), 'utf8').trim();
const latest = {
  version, pub_date: new Date().toISOString(), schema,
  platforms: { 'windows-x86_64': { signature, url: `${HOME}/download/v${version}/${name}` }, 'du-phong': { signature, url: `${SPARE}/${name}` } }, // tên 'du-phong' dùng trong src/views/Update.tsx
};
fs.writeFileSync(path.join(out, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`);
const readme = { version, name, url: `${HOME}/download/v${version}/${name}`, spare: `${SPARE}/${name}`, sha256 };
fs.writeFileSync(path.join(out, 'README.md'), read('docs/bo-cai.md').replaceAll('\r\n', '\n').replace(/\{(\w+)\}/g, (_, k) => readme[k]));
console.log(`Đã chuẩn bị bản ${version}, cần database ${schema}, SHA-256 ${sha256}.`);
