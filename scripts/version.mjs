// Đổi số phiên bản ở cả năm chỗ một lượt: node scripts/version.mjs 0.21.0
import fs from 'node:fs';

const next = process.argv[2] ?? '';
if (!/^\d+\.\d+\.\d+$/.test(next)) throw new Error('Cần số phiên bản dạng 1.2.3.');
const { version: old, name } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const json = `"version": "${old}"`, cargo = `name = "${name}"\nversion = "${old}"`;
// Kiểm đủ năm chỗ rồi mới ghi, để lỗi giữa chừng không làm các file lệch phiên bản.
const out = [];
for (const [file, text, times] of [['package.json', json, 1], ['package-lock.json', json, 2], ['src-tauri/tauri.conf.json', json, 1], ['src-tauri/Cargo.toml', cargo, 1], ['src-tauri/Cargo.lock', cargo, 1]]) {
  let s = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  // package-lock.json: chỉ hai chỗ đầu là của phần mềm, sau đó là của thư viện.
  for (let i = 0, from = 0; i < times; i++) {
    const at = s.indexOf(text, from);
    if (at < 0) throw new Error(`Không thấy phiên bản ${old} trong ${file}.`);
    const now = text.replace(old, next);
    s = s.slice(0, at) + now + s.slice(at + text.length);
    from = at + now.length;
  }
  out.push([file, s]);
}
for (const [file, s] of out) fs.writeFileSync(file, s);
console.log(`${old} thành ${next}. Viết ghi chú cho bản ${next} trong src/release.json, dòng nào là sửa lỗi thì mở đầu bằng "Sửa lỗi: ". Thiếu thì test báo hỏng.`);
