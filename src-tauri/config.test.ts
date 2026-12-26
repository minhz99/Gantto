import fs from 'node:fs';
import { assert, test } from 'vitest';

const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));

test('ứng dụng .exe chỉ nối được tới Supabase, và repo chỉ có khoá công khai', () => {
  const csp = read('./tauri.conf.json').app.security.csp;
  // Bộ cài dùng chung cho mọi công ty nên không khoá vào một dự án.
  assert.equal(csp['connect-src'], "'self' ipc: http://ipc.localhost https://*.supabase.co wss://*.supabase.co");
  assert.notMatch(JSON.stringify({ ...csp, 'connect-src': '' }), /unsafe|\*/);
  assert.match(read('../supabase/project.json').key, /^sb_publishable_/);
});

test('cập nhật phải có chữ ký, giao diện không có quyền nào khác trên máy', () => {
  const conf = read('./tauri.conf.json'), { pubkey, endpoints } = conf.plugins.updater;
  assert.deepEqual(endpoints, ['https://github.com/minhz99/Gantto/releases/latest/download/latest.json', 'https://raw.githubusercontent.com/minhz99/Gantto/phat-hanh/latest.json']);
  assert.match(Buffer.from(pubkey, 'base64').toString(), /^untrusted comment: minisign public key/);
  assert.isTrue(conf.bundle.createUpdaterArtifacts);
  assert.deepEqual(read('./capabilities/default.json').permissions, ['updater:allow-check', 'updater:allow-download-and-install', 'updater:allow-download', 'updater:allow-install',
    'notification:allow-notify', 'notification:allow-is-permission-granted', 'notification:allow-register-listener', 'notification:allow-remove-listener',
    'autostart:allow-enable', 'autostart:allow-disable', 'autostart:allow-is-enabled',
    'core:window:allow-show', 'core:window:allow-hide', 'core:window:allow-unminimize', 'core:window:allow-set-focus', 'core:window:allow-destroy', 'core:webview:allow-set-webview-zoom',
    'core:tray:allow-new', 'core:tray:allow-remove-by-id', 'core:menu:allow-new', 'core:app:allow-default-window-icon',
    'dialog:allow-open', 'fs:allow-write-file', 'fs:allow-rename', 'fs:allow-read-dir', 'fs:allow-remove', // không kèm đường dẫn nào, chỉ thư mục người dùng chọn
    'fs:allow-open', 'fs:allow-read', 'fs:allow-write', 'fs:allow-seek', 'fs:allow-fstat', 'fs:allow-stat', 'fs:allow-exists', 'fs:allow-mkdir', 'fs:allow-copy-file',
    { identifier: 'fs:scope', allow: [{ path: '$DOWNLOAD/Gantto' }, { path: '$DOWNLOAD/Gantto/**' }, { path: '$DOWNLOAD/Projanto' }, { path: '$DOWNLOAD/Projanto/**' }, { path: '$APPLOCALDATA/cho-gui' }, { path: '$APPLOCALDATA/cho-gui/**' }] },
    'core:path:allow-resolve-directory', 'core:resources:allow-close', 'opener:allow-reveal-item-in-dir',
    'core:event:allow-listen', 'core:event:allow-unlisten',
    { identifier: 'http:default', allow: [{ url: 'https://api.supabase.com/v1/*' }] },
    { identifier: 'opener:allow-open-url', allow: [{ url: 'https://supabase.com/dashboard/*' }, { url: 'https://github.com/minhz99/Gantto/releases/latest' }] }]);
  assert.equal(conf.version, read('../package.json').version);
});

test('đổi tên phần mềm không đụng tới chỗ lưu trên máy đang dùng', () => {
  const conf = read('./tauri.conf.json');
  assert.equal(conf.identifier, 'vn.quanlyduan.app', 'đổi là mất đăng nhập và mã công ty');
  assert.equal(conf.mainBinaryName, 'quan-ly-du-an', 'biểu tượng đã ghim và mục mở cùng máy trỏ tới file này');
  assert.include(fs.readFileSync(new URL('./src/main.rs', import.meta.url), 'utf8'), '.app_name("Quan ly du an")');
  assert.include(fs.readFileSync(new URL(`./${conf.bundle.windows.nsis.installerHooks}`, import.meta.url), 'utf8'), '!insertmacro TakeOver "Quan ly du an"');
  assert.include(fs.readFileSync(new URL(`./${conf.bundle.windows.nsis.installerHooks}`, import.meta.url), 'utf8'), '!insertmacro TakeOver "Projanto"');
});
