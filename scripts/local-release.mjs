// Dựng bộ cài ngay trên máy Windows này, theo đúng các bước của .github/workflows/exe.yml.
// node scripts/local-release.mjs          dựng, ký, kiểm chữ ký. Kết quả nằm ở src-tauri/target/phat-hanh.
// node scripts/local-release.mjs --push   dựng từ main rồi phát hành luôn, không chờ GitHub Actions. Cần gh đã đăng nhập.
// GitHub vẫn chạy khi main tăng phiên bản, để thử cài đè lên các bản cũ và thử nhiều người dùng. Hỏng ở đó thì phải ra bản sửa.
// Khoá ký đọc từ ~/.quan-ly-du-an/cap-nhat.key, đổi chỗ bằng biến QLDA_SIGNING_KEY. Chỉ đường dẫn được chuyển cho Tauri.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const push = process.argv.includes('--push'), REPO = 'minhz99/Gantto';
const stop = text => { console.error(text); process.exit(1); };
const git = (args, env) => execFileSync('git', args, { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }).trim();

const key = process.env.QLDA_SIGNING_KEY ?? path.join(os.homedir(), '.quan-ly-du-an', 'cap-nhat.key');
if (!fs.existsSync(key)) stop(`Không thấy khoá ký ở ${key}.`);
const { version } = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8'));
const TAURI = 'npx --no-install tauri'; // bản trong package-lock.json, như exe.yml
const nsis = 'src-tauri/target/release/bundle/nsis', out = 'src-tauri/target/phat-hanh';

const env = { ...process.env, PATH: `${path.join(os.homedir(), '.cargo', 'bin')};${process.env.PATH ?? process.env.Path}` };
delete env.Path;
// Bản phát hành không được mang địa chỉ công ty nào, và khoá ký chỉ hai bước cần ký mới thấy.
for (const k of Object.keys(env)) if (/^(QLDA_|TAURI_SIGNING_)/.test(k)) delete env[k];

const start = Date.now(), times = [];
function step(name, command, extra = {}) {
  console.log(`\n--- ${name}`);
  const t = Date.now();
  return new Promise(done => spawn(command, { shell: true, stdio: ['ignore', 'inherit', 'inherit'], env: { ...env, ...extra } }).on('close', code => {
    if (code) stop(`Dừng ở bước: ${name}.`);
    times.push([name, Math.round((Date.now() - t) / 1000)]);
    done();
  }));
}

if (push) {
  git(['fetch', '-q', 'origin', 'main', '+phat-hanh:refs/remotes/origin/phat-hanh']);
  if (git(['status', '--porcelain'])) stop('Còn thay đổi chưa commit. Chỉ phát hành từ main sạch.');
  if (git(['rev-parse', 'HEAD']) !== git(['rev-parse', 'origin/main'])) stop('Đang không ở đúng commit mới nhất của main.');
  const num = v => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);
  const last = JSON.parse(git(['show', 'origin/phat-hanh:latest.json'])).version;
  if (num(version) < num(last)) stop(`Nhánh phat-hanh đã có bản ${last}. Tăng phiên bản trước khi phát hành.`);
  const gh = args => spawnSync('gh', args, { stdio: 'ignore' }).status === 0;
  if (!gh(['auth', 'status', '--hostname', 'github.com'])) stop('Chưa đăng nhập GitHub. Chạy gh auth login trước.');
  if (gh(['release', 'view', `v${version}`, '--repo', REPO])) stop(`Bản ${version} đã phát hành. Tăng phiên bản trước.`);
}

await step('Cài thư viện', 'npm ci');
const probe = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'qlda-')), 'thu.txt');
fs.writeFileSync(probe, 'thử khoá');
await step('Ký thử', `${TAURI} signer sign "${probe}"`, { TAURI_SIGNING_PRIVATE_KEY_PATH: key, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' });
await step('Kiểm chữ ký thử', `node scripts/check-signature.mjs "${probe}"`);
fs.rmSync(path.dirname(probe), { recursive: true });
// Kiểm kiểu và dựng giao diện nằm sẵn trong hai bước dựng bộ cài.
await step('Kiểm thử', 'npm test');
// Thư viện Rust giữ lại, phần của chính ứng dụng luôn dựng lại từ đầu.
await step('Xoá phần đệm của ứng dụng', 'cargo clean --release -p gantto --manifest-path src-tauri/Cargo.toml');
fs.rmSync(nsis, { recursive: true, force: true });
fs.rmSync(out, { recursive: true, force: true });
await step('Ký file nâng cấp database', 'node scripts/sign-db.mjs', { TAURI_SIGNING_PRIVATE_KEY: key, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' });
await step('Dựng bộ cài', `${TAURI} build`, { TAURI_SIGNING_PRIVATE_KEY: key, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' });
await step('Dựng bộ cài Gantto Admin', `${TAURI} build --config src-tauri/tauri.admin.conf.json`, { TAURI_SIGNING_PRIVATE_KEY: key, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' });
for (const name of ['Gantto', 'Gantto Admin']) await step(`Kiểm chữ ký bộ cài ${name}`, `node scripts/check-signature.mjs "${nsis}/${name}_${version}_x64-setup.exe"`);
await step('Chuẩn bị thư mục phát hành', `node scripts/release.mjs ${nsis} dist-app dist-admin ${out}`);

// Cùng script với GitHub, nên hai nơi cùng chạy thì nơi xong sau thấy đã có Release và không ghi đè.
if (push) {
  // `bash` trong PATH của Windows có thể là của WSL, nên gọi đúng bản đi kèm Git.
  const bash = path.resolve(git(['--exec-path']), '../../../bin/bash.exe');
  await step('Tạo Release', `"${bash}" scripts/github-release.sh ${out}`, { GH_REPO: REPO, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.autocrlf', GIT_CONFIG_VALUE_0: 'false' });
}

console.log(`\nBản ${version}, tổng ${Math.round((Date.now() - start) / 1000)} giây.`);
for (const [name, s] of times) console.log(`${String(s).padStart(5)} giây  ${name}`);
