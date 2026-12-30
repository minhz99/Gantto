// Chuẩn bị thư mục phát hành công khai: hai file cài đã ký (Gantto và Gantto Admin) và latest.json mà nút Cập nhật đọc.
// node scripts/release.mjs <thư mục nsis> <giao diện Gantto> <giao diện Gantto Admin> <thư mục ra>
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [from, web, webAdmin, out] = process.argv.slice(2);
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
for (const f of [web, webAdmin].flatMap(d => fs.readdirSync(d, { recursive: true, withFileTypes: true })).filter(f => f.isFile())) {
  const text = fs.readFileSync(path.join(f.parentPath, f.name), 'latin1');
  if (company.some(s => text.includes(s)) || /sb_secret_[\w-]{10}|sbp_[0-9a-f]{20}/.test(text)) stop(`${f.name} chứa địa chỉ hoặc khoá của một công ty.`);
}

// Bản web nằm trong Gantto Admin dạng base64 nên phải mở ra mới tìm được.
for (const f of JSON.parse(fs.readFileSync(path.join(webAdmin, 'ban-web.json'), 'utf8')))
  if (company.some(s => Buffer.from(f.data, 'base64').toString('latin1').includes(s))) stop(`Bản web (${f.path}) chứa địa chỉ hoặc khoá của một công ty.`);

// Gantto phải nhẹ và không có phần quản trị.
for (const f of fs.readdirSync(web, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name.endsWith('.js')))
  if (fs.readFileSync(path.join(f.parentPath, f.name), 'utf8').match(/api\.supabase\.com|api\.cloudflare\.com/)) stop(`${f.name} của Gantto có lẫn phần quản trị.`);

fs.mkdirSync(out, { recursive: true });
/** `product` là tên trong cấu hình Tauri, `as` là tên file phát hành. */
function take(product, as) {
  const exe = `${product}_${version}_x64-setup.exe`, name = `${as}_${version}_x64-setup.exe`;
  if (!fs.existsSync(path.join(from, exe))) stop(`Không thấy bộ cài ${product} ${version}.`);
  fs.copyFileSync(path.join(from, exe), path.join(out, name));
  const sha256 = createHash('sha256').update(fs.readFileSync(path.join(out, name))).digest('hex');
  fs.writeFileSync(path.join(out, `${name}.sha256`), `${sha256}  ${name}\n`);
  const signature = fs.readFileSync(path.join(from, `${exe}.sig`), 'utf8').trim();
  return { name, sha256, url: `${HOME}/download/v${version}/${name}`, spare: `${SPARE}/${name}`, signature };
}
const staff = take('Gantto', 'gantto'), admin = take('Gantto Admin', 'gantto-admin');
const schema = fs.readdirSync(new URL('supabase/migrations/', root)).sort().at(-1).replace('.sql', '');
// File cuối cùng không có chữ ký: database đã qua file đó thì tự nâng cấp được tới bản này.
const signed = JSON.parse(read('supabase/signatures.json'));
const self = fs.readdirSync(new URL('supabase/migrations/', root)).sort().map(f => f.replace('.sql', '')).filter(n => !signed[n]).at(-1);
const { version: noted, notes } = JSON.parse(read('src/release.json'));
if (noted !== version || !notes.length) stop(`Chưa có ghi chú cho bản ${version} trong src/release.json.`);
const latest = {
  version,
  // Bắt buộc là một chuỗi. Ghi thành danh sách thì mọi máy đang chạy bản cũ không đọc được file này và không cập nhật được nữa.
  notes: notes.join('\n'),
  pub_date: new Date().toISOString(), schema, self,
  // Tên 'du-phong', 'admin', 'admin-du-phong' dùng trong src/views/Update.tsx và src-tauri/src/handover.rs.
  platforms: Object.fromEntries([['windows-x86_64', staff.url, staff], ['du-phong', staff.spare, staff], ['admin', admin.url, admin], ['admin-du-phong', admin.spare, admin]].map(([k, url, { signature }]) => [k, { signature, url }])),
};
fs.writeFileSync(path.join(out, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`);
const readme = { version, url: staff.url, spare: staff.spare, sha256: staff.sha256, adminUrl: admin.url, adminSpare: admin.spare, adminSha256: admin.sha256 };
fs.writeFileSync(path.join(out, 'README.md'), read('docs/bo-cai.md').replaceAll('\r\n', '\n').replace(/\{(\w+)\}/g, (_, k) => readme[k]));
console.log(`Đã chuẩn bị bản ${version}, cần database ${schema}.`);
