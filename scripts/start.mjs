// Chuẩn bị và chạy phần mềm. START.cmd gọi file này; chạy tay: node scripts/start.mjs [--no-open]
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

// Dữ liệu nằm trong data/ và do server/ quản lý. Vẫn giữ nguyên địa chỉ này vì dữ liệu nhập ở bản trước
// còn trong localStorage, chỉ đọc lại được khi đúng tên máy và cổng.
const PORT = 5173;
const URL_APP = `http://localhost:${PORT}/`;

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const at = (...p) => path.join(ROOT, ...p);
const LOGS = at('.start', 'logs');
const LOCK = at('.start', 'lock');
const STAMP = at('.start', 'build.json');
const KEEP_LOGS = 5;
const LOCK_STALE_MS = 15_000;
const SERVER_META = '<meta name="qlda-server" content="1">'; // server/app.ts chèn vào trang
const openBrowser = !process.argv.includes('--no-open');

class StartError extends Error {}

const readJson = (file) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
};

// ---------- Nhật ký ----------

fs.mkdirSync(LOGS, { recursive: true });
const logFile = path.join(LOGS, `${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
const log = (text) => {
  try { fs.appendFileSync(logFile, stripVTControlCharacters(String(text))); } catch { /* không ghi được log thì vẫn chạy */ }
};
const say = (text) => { console.log(text); log(`${text}\n`); };

function pruneLogs() {
  const old = fs.readdirSync(LOGS).filter((f) => f.endsWith('.log')).sort().slice(0, -KEEP_LOGS);
  for (const f of old) fs.rmSync(path.join(LOGS, f), { force: true });
}

// ---------- Khóa: tránh hai cửa sổ cùng cài đặt khi nhấp đúp nhiều lần ----------

let heartbeat;
async function lock() {
  for (let told = false; ; await sleep(500)) {
    try {
      fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' });
      heartbeat = setInterval(() => {
        try { fs.utimesSync(LOCK, new Date(), new Date()); } catch { /* thử lại ở nhịp sau */ }
      }, 2000);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const age = Date.now() - (fs.statSync(LOCK, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
    if (age > LOCK_STALE_MS) fs.rmSync(LOCK, { force: true });
    else if (!told) { told = true; say('Một cửa sổ khác đang chuẩn bị, xin chờ...'); }
  }
}
function unlock() {
  if (!heartbeat) return;
  clearInterval(heartbeat);
  heartbeat = undefined;
  fs.rmSync(LOCK, { force: true });
}

// ---------- Chạy lệnh ----------

// Gọi npm qua node để không phụ thuộc npm.cmd và khoảng trắng trong đường dẫn.
const nodeDir = path.dirname(process.execPath);
const npmCli = [
  path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  path.join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
].find((f) => fs.existsSync(f));

process.env.PATH = nodeDir + path.delimiter + (process.env.PATH ?? '');
delete process.env.NODE_ENV; // NODE_ENV=production đặt sẵn trên máy sẽ làm thiếu công cụ build

const npm = (args) => (npmCli ? run([npmCli, ...args]) : run(args, 'npm'));
// Gọi thẳng công cụ bằng node, không qua "npm run", vì tệp .cmd của npm hỏng khi đường dẫn có dấu &.
const tool = (file, ...args) => run([at('node_modules', ...file.split('/')), ...args]);

function run(args, shellCommand) {
  const [cmd, argv, shell] = shellCommand ? [`${shellCommand} ${args.join(' ')}`, [], true] : [process.execPath, args, false];
  log(`\n> ${shellCommand ?? 'node'} ${args.join(' ')}\n`);
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(cmd, argv, { cwd: ROOT, shell, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (d) => { out += d; });
    child.on('error', (e) => { out += e.message; resolve({ ok: false, out }); });
    child.on('close', (code) => { log(out); resolve({ ok: code === 0, out }); });
  });
}
const tail = (text, n = 25) => text.trim().split(/\r?\n/).slice(-n).join('\n');

// ---------- Thư viện ----------

// So bản khóa với những gì npm đã ghi nhận trong node_modules. Trả về lý do phải cài, hoặc null.
function missingDeps() {
  const want = readJson(at('package-lock.json'))?.packages;
  if (!want) throw new StartError('Không đọc được package-lock.json.');
  const have = readJson(at('node_modules', '.package-lock.json'))?.packages;
  if (!have) return 'chưa cài thư viện';

  const pkg = readJson(at('package.json'));
  for (const group of ['dependencies', 'devDependencies']) {
    if (JSON.stringify(Object.entries(pkg?.[group] ?? {}).sort()) !== JSON.stringify(Object.entries(want['']?.[group] ?? {}).sort())) {
      return 'package.json đã đổi';
    }
  }
  for (const [dir, p] of Object.entries(want)) {
    if (!dir) continue;
    if (p.optional) {
      // Gói riêng cho từng hệ điều hành. Trên Linux còn tùy libc nên không xét được ở đây.
      const mine = p.os?.includes(process.platform) && (!p.cpu || p.cpu.includes(process.arch));
      if (!mine || process.platform === 'linux') continue;
    }
    if (have[dir]?.version !== p.version || !fs.existsSync(at(dir, 'package.json'))) return `${dir.replace('node_modules/', '')} thiếu hoặc đã đổi phiên bản`;
  }
  return null;
}

async function ensureDeps(running) {
  const reason = missingDeps();
  if (!reason) return say('[2/4] Thư viện: đã đủ');
  if (running) throw new StartError('Thư viện đã thay đổi nhưng phần mềm đang chạy. Hãy đóng cửa sổ đang chạy rồi mở lại START.cmd.');
  say(`[2/4] Thư viện: đang cài (${reason})...`);
  const r = await npm(['ci', '--include=dev', '--prefer-offline', '--no-audit', '--no-fund']);
  if (!r.ok) throw new StartError(`Cài thư viện thất bại. Kiểm tra kết nối mạng.\n${tail(r.out)}`);
}

// ---------- Build ----------

const sha = (data) => createHash('sha256').update(data).digest('hex');

function sourceHash() {
  const files = fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isFile() && (/\.(html|json|[cm]?[jt]s)$/.test(e.name) || e.name.startsWith('.env')))
    .map((e) => e.name);
  for (const dir of ['src', 'server', 'public']) {
    if (!fs.existsSync(at(dir))) continue;
    for (const e of fs.readdirSync(at(dir), { recursive: true, withFileTypes: true })) {
      if (e.isFile()) files.push(path.relative(ROOT, path.join(e.parentPath, e.name)));
    }
  }
  const h = createHash('sha256').update(process.version);
  for (const f of files.sort()) h.update(`\0${f}\0`).update(sha(fs.readFileSync(at(f))));
  return h.digest('hex');
}

const distHash = () => {
  try { return sha(fs.readFileSync(at('dist', 'index.html'))); } catch { return null; }
};
const SERVER = at('dist-server', 'index.js');
const serverHash = () => {
  try { return sha(fs.readFileSync(SERVER)); } catch { return null; }
};
function distComplete() {
  const html = fs.readFileSync(at('dist', 'index.html'), 'utf8');
  return [...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].every((m) => fs.existsSync(at('dist', m[1])));
}

async function ensureBuild() {
  const source = sourceHash();
  const old = readJson(STAMP);
  if (old?.source === source && old.dist === distHash() && old.dist && distComplete() && old.server && old.server === serverHash()) return say('[3/4] Kiểm tra và build: không có thay đổi, dùng bản đã build');

  say('[3/4] Kiểm tra và build: đang chạy...');
  fs.rmSync(STAMP, { force: true });
  const vite = 'vite/bin/vite.js';
  // Vite không cho hai lần build chạy cùng lúc trong một dự án, nên hai lần này phải nối tiếp.
  const bundle = async () => {
    const web = await tool(vite, 'build');
    return web.ok ? tool(vite, 'build', '--ssr', 'server/index.ts', '--outDir', 'dist-server') : web;
  };
  const [test, types, bundled] = await Promise.all([
    tool('vitest/vitest.mjs', 'run'), tool('typescript/bin/tsc', '--noEmit'), bundle(),
  ]);
  const build = types.ok ? bundled : types;
  if (!build.ok) throw new StartError(`Mã nguồn có lỗi, không build được.\n${tail(build.out)}`);
  // Quy tắc tính toán và chuyển đổi dữ liệu sai thì có thể làm hỏng dữ liệu đã lưu, nên không mở.
  if (!test.ok) throw new StartError(`Kiểm thử không đạt nên chưa mở phần mềm.\n${tail(test.out)}`);
  fs.writeFileSync(STAMP, JSON.stringify({ source, dist: distHash(), server: serverHash() }));
}

// ---------- Máy chủ ----------

const canConnect = (host) => new Promise((resolve) => {
  const s = net.connect({ host, port: PORT, timeout: 1000 });
  const done = (v) => { s.destroy(); resolve(v); };
  s.on('connect', () => done(true)).on('error', () => done(false)).on('timeout', () => done(false));
});

// 'free': cổng trống, 'app': phần mềm này đang chạy, 'other': chương trình khác giữ cổng
async function portState() {
  if (!(await Promise.all(['127.0.0.1', '::1'].map(canConnect))).includes(true)) return { state: 'free' };
  try {
    const html = await (await fetch(URL_APP, { signal: AbortSignal.timeout(5000) })).text();
    const title = fs.readFileSync(at('index.html'), 'utf8').match(/<title>.*?<\/title>/)?.[0];
    if (title && html.includes(title)) return { state: 'app', html };
  } catch { /* không phải trang web */ }
  return { state: 'other' };
}

function open() {
  if (!openBrowser) return;
  const [cmd, args] = process.platform === 'win32' ? ['explorer.exe', [URL_APP]]
    : process.platform === 'darwin' ? ['open', [URL_APP]] : ['xdg-open', [URL_APP]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => say(`Hãy tự mở ${URL_APP} trong trình duyệt.`)).unref();
}

async function serve() {
  say('[4/4] Khởi chạy...');
  let out = '';
  let exited = false;
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVER],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(PORT), HOST: 'localhost', DATA_DIR: at('data') } });
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (d) => { out = (out + d).slice(-20_000); log(d); });
  const closed = new Promise((resolve) => {
    child.on('error', (e) => { out += e.message; exited = true; resolve(1); });
    child.on('close', (code) => { exited = true; resolve(code); });
  });

  let stopping = false;
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { stopping = true; child.kill(); });
  process.on('exit', () => child.kill());

  const deadline = Date.now() + 30_000;
  while (!exited && !stopping && (await portState()).state !== 'app') {
    if (Date.now() > deadline) { child.kill(); throw new StartError(`Máy chủ không phản hồi sau 30 giây.\n${tail(out)}`); }
    await sleep(100);
  }
  if (!exited && !stopping) {
    unlock();
    say(`\nPhần mềm đang chạy tại: ${URL_APP}`);
    say(`Dữ liệu: ${at('data')} (tự sao lưu mỗi ngày vào thư mục backups bên trong)`);
    say('Giữ cửa sổ này mở khi dùng. Đóng cửa sổ hoặc nhấn Ctrl+C để dừng.');
    say(`Nhật ký: ${logFile}\n`);
    open();
  }
  await closed;
  if (!stopping) throw new StartError(`Máy chủ dừng đột ngột.\n${tail(out)}`);
  say('Đã dừng.');
}

// ---------- Trình tự ----------

try {
  pruneLogs();
  say(`[1/4] Node.js: ${process.version}`);
  await lock();
  const before = await portState();
  if (before.state === 'other') {
    throw new StartError(`Cổng ${PORT} đang bị chương trình khác dùng. Hãy đóng chương trình đó rồi chạy lại.\n`
      + 'Không tự đổi cổng, vì dữ liệu cũ trong trình duyệt gắn với địa chỉ này.');
  }
  await ensureDeps(before.state === 'app');
  await ensureBuild();
  if (before.state === 'app') {
    const now = await portState();
    say(`\nPhần mềm đang chạy sẵn tại: ${URL_APP}`);
    if (now.html && !now.html.includes(SERVER_META)) {
      say('Lưu ý: đang chạy là bản cũ chỉ lưu trong trình duyệt. Hãy đóng cửa sổ đang chạy rồi mở lại START.cmd để dùng bản mới. Dữ liệu cũ vẫn còn.');
    } else if (now.html && sha(now.html.replace(SERVER_META, '')) !== distHash()) say('Lưu ý: bản đang chạy cũ hơn hoặc mở từ thư mục khác. Đóng cửa sổ đang chạy rồi mở lại START.cmd để dùng bản mới.');
    open();
  } else {
    await serve();
  }
} catch (e) {
  const text = e instanceof StartError ? e.message : (e.stack ?? String(e));
  console.error(`\n[LỖI] ${text}\n\nNhật ký đầy đủ: ${logFile}`);
  log(`\n[LỖI] ${text}\n`);
  process.exitCode = 1;
} finally {
  unlock();
}
