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
  const conf = read('./tauri.conf.json'), admin = read('./tauri.admin.conf.json'), { pubkey, endpoints } = conf.plugins.updater;
  assert.deepEqual(endpoints, ['https://github.com/minhz99/Gantto/releases/latest/download/latest.json', 'https://raw.githubusercontent.com/minhz99/Gantto/phat-hanh/latest.json']);
  assert.match(Buffer.from(pubkey, 'base64').toString(), /^untrusted comment: minisign public key/);
  assert.isTrue(conf.bundle.createUpdaterArtifacts);
  assert.deepEqual(read('./capabilities/default.json').permissions, ['updater:allow-check', 'updater:allow-download-and-install', 'updater:allow-download', 'updater:allow-install',
    'notification:allow-notify', 'notification:allow-is-permission-granted', 'notification:allow-register-listener', 'notification:allow-remove-listener',
    'autostart:allow-enable', 'autostart:allow-disable', 'autostart:allow-is-enabled',
    'core:window:allow-show', 'core:window:allow-hide', 'core:window:allow-is-visible', 'core:window:allow-is-minimized', 'core:window:allow-unminimize', 'core:window:allow-set-focus', 'core:window:allow-destroy', 'core:webview:allow-set-webview-zoom',
    'core:tray:allow-new', 'core:tray:allow-remove-by-id', 'core:menu:allow-new', 'core:app:allow-default-window-icon',
    'dialog:allow-open', 'fs:allow-write-file', 'fs:allow-rename', 'fs:allow-read-dir', 'fs:allow-remove', // không kèm đường dẫn nào, chỉ thư mục người dùng chọn
    'fs:allow-open', 'fs:allow-read', 'fs:allow-write', 'fs:allow-seek', 'fs:allow-fstat', 'fs:allow-stat', 'fs:allow-exists', 'fs:allow-mkdir', 'fs:allow-copy-file',
    { identifier: 'fs:scope', allow: [{ path: '$DOWNLOAD/Gantto' }, { path: '$DOWNLOAD/Gantto/**' }, { path: '$APPLOCALDATA/cho-gui' }, { path: '$APPLOCALDATA/cho-gui/**' }] },
    'core:path:allow-resolve-directory', 'core:resources:allow-close', 'opener:allow-reveal-item-in-dir',
    'core:event:allow-listen', 'core:event:allow-unlisten',
    { identifier: 'opener:allow-open-url', allow: [{ url: 'https://supabase.com/dashboard/*' }, { url: 'https://github.com/minhz99/Gantto/releases/latest' }] }]);
  assert.deepEqual(conf.app.security.capabilities, ['default']);
  // Gantto Admin thêm đúng hai quyền, các phần khác lấy nguyên từ cấu hình chung.
  const [base, more, ...rest] = admin.app.security.capabilities;
  assert.deepEqual([base, more.permissions, rest], ['default', [{ identifier: 'http:default', allow: [{ url: 'https://api.supabase.com/v1/*' }, { url: 'https://api.cloudflare.com/client/v4/*' }] },
    { identifier: 'opener:allow-open-url', allow: [{ url: 'https://dash.cloudflare.com/*' }, { url: 'https://*.workers.dev/' }] }], []]);
  assert.deepEqual([Object.keys(admin.app.security), admin.plugins, admin.version], [['capabilities'], undefined, undefined]);
  assert.deepEqual(admin.app.windows, conf.app.windows.map((w: object) => ({ ...w, title: 'Gantto Admin' })));
  assert.equal(conf.version, read('../package.json').version);
});

test('công cụ thấy khoá ký phải lấy từ package-lock.json, để npm ci đối chiếu mã băm, không tải riêng lúc chạy', () => {
  const { packages } = read('../package-lock.json'), { devDependencies } = read('../package.json'), cli = devDependencies['@tauri-apps/cli'];
  assert.match(cli ?? '', /^\d+\.\d+\.\d+$/, 'ghim đúng một phiên bản');
  // Phần chạy thật nằm trong gói riêng của từng hệ điều hành. Bộ cài dựng trên Windows 64-bit.
  for (const name of ['@tauri-apps/cli', '@tauri-apps/cli-win32-x64-msvc']) {
    assert.equal(packages[`node_modules/${name}`]?.version, cli, name);
    assert.match(packages[`node_modules/${name}`].integrity, /^sha512-/, name);
  }
  for (const f of ['../.github/workflows/exe.yml', '../scripts/local-release.mjs']) {
    const text = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.notInclude(text, '@tauri-apps/cli', f);
    assert.include(text, 'npx --no-install tauri', f); // thiếu gói thì hỏng, không tải gói khác cùng tên lệnh
  }
});

test('đổi tên phần mềm không đụng tới chỗ lưu trên máy đang dùng', () => {
  const conf = read('./tauri.conf.json');
  assert.equal(conf.identifier, 'vn.quanlyduan.app', 'đổi là mất đăng nhập và mã công ty');
  assert.equal(conf.mainBinaryName, 'quan-ly-du-an', 'biểu tượng đã ghim và mục mở cùng máy trỏ tới file này');
  assert.include(fs.readFileSync(new URL('./src/main.rs', import.meta.url), 'utf8'), 'else { "Quan ly du an" }');
});

test('Gantto Admin cài cạnh Gantto, không dùng chung chỗ nào', () => {
  const conf = read('./tauri.conf.json'), admin = read('./tauri.admin.conf.json');
  for (const k of ['productName', 'mainBinaryName', 'identifier']) assert.notEqual(admin[k], conf[k]);
  assert.equal(admin.identifier, 'vn.quanlyduan.admin', 'đổi là mất đăng nhập và máy lưu hồ sơ');
  assert.deepEqual(admin.build.features, ['admin']);
  const rust = fs.readFileSync(new URL('./src/handover.rs', import.meta.url), 'utf8');
  assert.include(rust, conf.identifier);
  assert.include(rust, admin.identifier);
});

test('file CSS nào cũng đóng đủ ngoặc, kẻo phần sau của giao diện chỉ còn tác dụng trên màn hình hẹp', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.css'))) {
    const css = fs.readFileSync(new URL(f, dir), 'utf8');
    assert.equal(css.split('{').length, css.split('}').length, f);
  }
});
