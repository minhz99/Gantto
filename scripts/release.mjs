// Chuẩn bị thư mục phát hành công khai: file cài đã ký và latest.json mà nút Cập nhật đọc.
// node scripts/release.mjs <thư mục nsis> <giao diện đã dựng> <thư mục ra>
import fs from 'node:fs';
import path from 'node:path';

const [from, web, out] = process.argv.slice(2);
const HOME = 'https://raw.githubusercontent.com/minhz99/quan-ly-du-an-cai-dat/main';
const stop = text => { console.error(`::error::${text}`); process.exit(1); };
const root = new URL('../', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');

const { version, plugins } = JSON.parse(read('src-tauri/tauri.conf.json'));
if (plugins.updater.endpoints[0] !== `${HOME}/latest.json`) stop('Địa chỉ cập nhật trong tauri.conf.json khác với nơi phát hành.');

// Bộ cài công khai không được mang theo địa chỉ hay khoá của công ty nào.
const { url, key } = JSON.parse(read('supabase/project.json'));
const company = [new URL(url).hostname.split('.')[0], key];
for (const f of fs.readdirSync(web, { recursive: true, withFileTypes: true }).filter(f => f.isFile())) {
  const text = fs.readFileSync(path.join(f.parentPath, f.name), 'latin1');
  if (company.some(s => text.includes(s)) || /sb_secret_[\w-]{10}|sbp_[0-9a-f]{20}/.test(text)) stop(`${f.name} chứa địa chỉ hoặc khoá của một công ty.`);
}

const exe = fs.readdirSync(from).find(f => f.endsWith(`_${version}_x64-setup.exe`));
if (!exe) stop(`Không thấy bộ cài ${version}.`);
const name = `quan-ly-du-an_${version}_x64-setup.exe`;
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(from, exe), path.join(out, name));
const schema = fs.readdirSync(new URL('supabase/migrations/', root)).sort().at(-1).replace('.sql', '');
const latest = {
  version, pub_date: new Date().toISOString(), schema,
  platforms: { 'windows-x86_64': { signature: fs.readFileSync(path.join(from, `${exe}.sig`), 'utf8').trim(), url: `${HOME}/${name}` } },
};
fs.writeFileSync(path.join(out, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`);
fs.writeFileSync(path.join(out, 'README.md'), `# Quản lý dự án\n\n[Tải bộ cài ${version} cho Windows](${HOME}/${name})\n\nNếu link trên báo lỗi, [tải file .zip](https://github.com/minhz99/quan-ly-du-an-cai-dat/archive/refs/heads/main.zip), giải nén rồi chạy **${name}**.\n`);
console.log(`Đã chuẩn bị bản ${version}, cần database ${schema}.`);
