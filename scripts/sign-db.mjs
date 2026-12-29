// Ký các file nâng cấp database bằng khoá đang ký bộ cài, để Gantto Admin tự nâng cấp được mà không cần mã truy cập Supabase.
// node scripts/sign-db.mjs            ghi supabase/signatures.json, chỉ chạy lúc dựng bản phát hành
// node scripts/sign-db.mjs --check    chỉ thử khoá, không ghi gì
// Khoá đọc từ TAURI_SIGNING_PRIVATE_KEY (nội dung hoặc đường dẫn), mật khẩu ở TAURI_SIGNING_PRIVATE_KEY_PASSWORD.
import { createHash, createPrivateKey, createPublicKey, scryptSync, sign, verify } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** File nền, database nào cũng đã có. Từ file ngay sau nó trở đi, database tự kiểm chữ ký được, xem public.upgrade(). */
export const BASE = '20261227110000_bo_phan_phu_trach';
/** File cần kèm việc mà database không tự làm được, như cài lại hàm accounts, thì có dòng này ở đầu. Bản đó quản trị phải dán mã như trước. */
export const BY_HAND = '-- @can-ma-truy-cap';
/** Phải khớp với public.upgrade() trong file BASE. */
export const message = (last, name, sql) => Buffer.from(['gantto-nang-cap', last, name, createHash('sha256').update(sql).digest('hex')].join('\n'));

const lines = text => Buffer.from(text.trim(), 'base64').toString().split('\n');
/** Mở khoá minisign của Tauri: 2 byte thuật toán, 2 kdf, 2 mã kiểm, 32 muối, 8 ops, 8 mem, rồi 104 byte bị che bằng scrypt gồm 8 số hiệu, 32 hạt giống, 32 khoá công khai, 32 mã kiểm. */
export function open(secret, password = '') {
  const b = Buffer.from(lines(secret)[1], 'base64');
  if (b.length !== 158 || b.toString('latin1', 0, 4) !== 'EdSc') throw new Error('Khoá ký không đúng dạng.');
  const ops = Number(b.readBigUInt64LE(38)), mem = Number(b.readBigUInt64LE(46));
  // Cách chọn tham số của libsodium, mà minisign dùng theo.
  const least = Math.max(ops, 32768), tight = least < mem / 32, most = tight ? least / 32 : mem / 1024;
  let log = 1;
  while (log < 63 && 2 ** log <= most / 2) log++;
  const N = 2 ** log, p = tight ? 1 : Math.floor(Math.min(least / 4 / N, 0x3fffffff) / 8);
  const mask = scryptSync(password, b.subarray(6, 38), 104, { N, r: 8, p, maxmem: 256 * N * 8 + 1e8 });
  const plain = b.subarray(54).map((x, i) => x ^ mask[i]);
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519', d: plain.subarray(8, 40).toString('base64url'), x: plain.subarray(40, 72).toString('base64url') } });
  return { key, x: plain.subarray(40, 72) };
}
export const read = dir => fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort().map(f => ({ name: f.replace('.sql', ''), sql: fs.readFileSync(new URL(f, dir), 'utf8').replaceAll('\r\n', '\n') }));
export function signAll(migrations, key) {
  const out = {};
  migrations.forEach((m, i) => { if (m.name > BASE && !m.sql.startsWith(BY_HAND)) out[m.name] = sign(null, message(migrations[i - 1].name, m.name, m.sql), key).toString('hex'); });
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url), given = process.env.TAURI_SIGNING_PRIVATE_KEY ?? '';
  const { key, x } = open(fs.existsSync(given) ? fs.readFileSync(given, 'utf8') : given, process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD);
  // Khoá trong ứng dụng, khoá trong database và khoá đang ký phải là một.
  const app = Buffer.from(lines(JSON.parse(fs.readFileSync(new URL('src-tauri/tauri.conf.json', root), 'utf8')).plugins.updater.pubkey)[1], 'base64').subarray(10);
  const pub = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519', x: app.toString('base64url') } });
  if (!app.equals(x) || !verify(null, Buffer.from('thử'), pub, sign(null, Buffer.from('thử'), key))) { console.error('::error::Khoá ký không khớp khoá công khai trong ứng dụng.'); process.exit(1); }
  if (process.argv.includes('--check')) console.log('Khoá ký dùng được cho file nâng cấp database.');
  else {
    const all = signAll(read(new URL('supabase/migrations/', root)), key);
    fs.writeFileSync(new URL('supabase/signatures.json', root), `${JSON.stringify(all, null, 2)}\n`);
    console.log(`Đã ký ${Object.keys(all).length} file nâng cấp database.`);
  }
}
