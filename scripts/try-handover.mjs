// Chỉ chạy trên máy Windows của GitHub, vì xoá dữ liệu của cả hai ứng dụng rồi thử lại từ đầu.
// Gantto đang là máy lưu hồ sơ của quản trị tải Gantto Admin, cài, giao máy; sau đó xem mỗi bên còn gì.
// node scripts/try-handover.mjs <thư mục có hai bản để thử> <thư mục có hai bộ cài>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { open, TEST_FEED } from './inside.mjs';

if (!process.env.GITHUB_ACTIONS) throw new Error('Chỉ chạy trên máy của GitHub.');
const [bin, nsis] = process.argv.slice(2), { LOCALAPPDATA: local, APPDATA: roaming, USERPROFILE: home } = process.env;
const pause = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, s) => { for (let i = 0; i < s * 2; i++) { if (f()) return true; await pause(500); } return false; };
let bad = 0;
const ok = (what, yes, more = '') => { console.log(yes ? 'OK  ' : 'HỎNG', what, yes ? '' : more); if (!yes) bad++; };
const kill = name => { try { execFileSync('taskkill', ['/F', '/T', '/IM', name], { stdio: 'ignore' }); } catch { /* không chạy */ } };
const running = name => execFileSync('tasklist', ['/FI', `IMAGENAME eq ${name}`]).toString().includes(name);
// Máy của GitHub chạy bằng quyền quản trị Windows nên mục này nằm ở HKLM; máy người dùng thường thì ở HKCU.
const runKey = name => ['HKCU', 'HKLM'].map(root => {
  try { return execFileSync('reg', ['query', `${root}\\Software\\Microsoft\\Windows\\CurrentVersion\\Run`, '/v', name]).toString(); } catch { return ''; }
}).join('');
const shared = f => path.join(local, 'vn.quanlyduan.app', f), scope = id => path.join(roaming, id, '.persisted-scope');

// Tiến trình WebView2 của bước trước có thể còn giữ file, nên tắt hẳn trước khi xoá.
for (const name of ['quan-ly-du-an.exe', 'gantto-admin.exe', 'msedgewebview2.exe']) kill(name);
for (const id of ['vn.quanlyduan.app', 'vn.quanlyduan.admin']) for (const d of [local, roaming]) fs.rmSync(path.join(d, id), { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); // mỗi lần thử lại đợi lâu thêm 0,5 giây, cả thảy khoảng 27 giây
const store = path.join(home, 'Kho hồ sơ');
fs.mkdirSync(store, { recursive: true });
fs.writeFileSync(path.join(store, 'báo cáo.txt'), 'nội dung');
// Quyền vào thư mục đã chọn, đúng dạng plugin persisted-scope ghi: danh sách được phép, danh sách bị cấm.
const u64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; }, text = Buffer.from(`${store}\\**`);
fs.mkdirSync(path.dirname(scope('vn.quanlyduan.app')), { recursive: true });
fs.writeFileSync(scope('vn.quanlyduan.app'), Buffer.concat([u64(1), u64(text.length), text, u64(0)]));

const { version } = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8')), setup = path.join(nsis, `Gantto Admin_${version}_x64-setup.exe`);
const server = http.createServer((q, r) => {
  if (q.url === '/latest.json') return r.end(JSON.stringify({ version, platforms: { admin: { signature: fs.readFileSync(`${setup}.sig`, 'utf8').trim(), url: new URL('/admin.exe', TEST_FEED).href } } }));
  fs.createReadStream(setup).pipe(r);
}).listen(Number(new URL(TEST_FEED).port), '127.0.0.1');

const OWN = 'quan-ly-du-an/', TOKEN = 'sb-abcdefghijklmnopqrst-auth-token';
const items = {
  [`${OWN}ket-noi`]: JSON.stringify({ url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_thu_thu_thu' }),
  [`${OWN}may-luu-ho-so`]: JSON.stringify({ device: 'may-thu', dir: store }), [`${OWN}thu-muc-sao-luu`]: JSON.stringify({ dir: store }), [`${OWN}chay-nen`]: '1',
  [TOKEN]: JSON.stringify({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 9e8, expires_at: 9e9, user: { id: 'u' } }),
};
const list = dir => window.__TAURI_INTERNALS__.invoke('plugin:fs|read_dir', { path: dir }).then(x => x.map(f => f.name), String);
const saved = keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)]));

console.log('--- Gantto giao máy');
let app = await open(path.join(bin, 'quan-ly-du-an.exe'));
ok('Gantto đang có quyền vào kho', (await app.run(list, store)).includes('báo cáo.txt'));
await app.run(x => { for (const k in x) localStorage.setItem(k, x[k]); }, items);
await pause(8000); // cho xuống đĩa
const mark = await app.run(async v => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))].map(b => b.toString(16).padStart(2, '0')).join(''), items[TOKEN]);
const fetched = await app.run(async offer => {
  const { invoke } = window.__TAURI_INTERNALS__;
  try { await invoke('install_admin'); return 'cài khi chưa tải'; } catch { /* đúng */ }
  await invoke('offer', { text: offer });
  try { await invoke('fetch_admin', { on: `__CHANNEL__:${window.__TAURI_INTERNALS__.transformCallback(() => {})}` }); return ''; } catch (e) { return String(e); }
}, JSON.stringify({ at: 't1', items, session: mark, autostart: true }));
ok('tải và kiểm được chữ ký Gantto Admin', fetched === '', fetched);
void app.evaluate(`window.__TAURI_INTERNALS__.invoke('install_admin').catch(e => { document.title = 'loi ' + e; })`, 1000);

const exe = path.join(local, 'Gantto Admin', 'gantto-admin.exe');
ok('bộ cài mở Gantto Admin lên', await until(() => fs.existsSync(shared('gantto-admin.txt')), 60), app.app.exitCode);
ok('Gantto đã đóng', !running('quan-ly-du-an.exe'));
ok('cài ở thư mục riêng', fs.existsSync(exe) && fs.readFileSync(shared('gantto-admin.txt'), 'utf8').toLowerCase() === exe.toLowerCase());
const desktop = execFileSync('powershell', ['-c', "[Environment]::GetFolderPath('Desktop')"]).toString().trim();
ok('có lối tắt ngoài màn hình và trong menu', [desktop, path.join(roaming, 'Microsoft/Windows/Start Menu/Programs')].every(d => fs.existsSync(path.join(d, 'Gantto Admin.lnk'))));
ok('Gantto Admin báo đã nhận, gói bị xoá', await until(() => fs.existsSync(shared('da-ban-giao.json')) && !fs.existsSync(shared('ban-giao.json')), 30));
ok('đã nhận đúng phiên', JSON.parse(fs.readFileSync(shared('da-ban-giao.json'), 'utf8')).session === mark);
ok('mở cùng Windows', /gantto-admin\.exe.*--an/.test(runKey('Gantto Admin')), runKey('Gantto Admin'));
await pause(3000);
kill('gantto-admin.exe');
await pause(3000);

console.log('--- Trong Gantto Admin');
app = await open(path.join(bin, 'gantto-admin.exe'));
const got = await app.run(saved, Object.keys(items));
for (const k in items) ok(`còn ${k.replace(OWN, '')}`, got[k] === items[k], got[k]);
ok('vào được kho hồ sơ mà không phải chọn lại', (await app.run(list, store)).includes?.('báo cáo.txt'), await app.run(list, store));
ok('không vào được chỗ khác', /forbidden|not allowed/i.test(await app.run(list, home)));
const kept = await app.run(async () => {
  const { invoke } = window.__TAURI_INTERNALS__, sealed = await invoke('seal_secret', { text: 'khoa-mau' });
  return { plain: sealed.includes('khoa-mau'), back: await invoke('open_secret', { text: sealed }), wrong: await invoke('open_secret', { text: '00ff' }).then(() => 'mở được', () => '') };
});
ok('khoá Cloudflare được Windows mã hoá và mở lại được', !kept.plain && kept.back === 'khoa-mau' && kept.wrong === '', JSON.stringify(kept));
ok('mang theo bản web', (await app.run(async () => (await (await fetch('./ban-web.json')).json()).map(f => f.path))).includes('/index.html'));
const reach = url => app.run(async u => {
  const config = { method: 'GET', url: u, headers: [], danger: null };
  return window.__TAURI_INTERNALS__.invoke('plugin:http|fetch', new Uint8Array(), { headers: { 'client-config': encodeURIComponent(JSON.stringify(config)) } }).then(() => '', String);
}, url);
ok('gọi được Cloudflare', await reach('https://api.cloudflare.com/client/v4/accounts') === '', await reach('https://api.cloudflare.com/client/v4/accounts'));
ok('không gọi được nơi khác', await reach('https://example.com/') !== '');
app.close();
await pause(3000);

console.log('--- Mở lại Gantto');
app = await open(path.join(bin, 'quan-ly-du-an.exe'));
await pause(2000);
const left = await app.run(saved, Object.keys(items));
ok('đã bỏ phiên giao đi', left[TOKEN] === null, left[TOKEN]);
ok('thôi làm máy lưu hồ sơ và chạy nền', left[`${OWN}may-luu-ho-so`] === null && left[`${OWN}chay-nen`] === null);
ok('vẫn nối công ty', left[`${OWN}ket-noi`] === items[`${OWN}ket-noi`]);
ok('biết máy có Gantto Admin', (await app.run(() => window.__TAURI_INTERNALS__.invoke('handover'))).admin === true);
await app.run(() => window.__TAURI_INTERNALS__.invoke('open_admin'));
ok('mở được Gantto Admin từ Gantto', await until(() => running('gantto-admin.exe'), 10));
app.close();
kill('gantto-admin.exe');
server.close();
process.exit(bad ? 1 : 0);
