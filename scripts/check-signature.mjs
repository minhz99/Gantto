// Kiểm chữ ký của file cài bằng đúng khoá công khai mà ứng dụng mang theo, để không phát hành bản mà máy nhân viên sẽ từ chối.
// node scripts/check-signature.mjs <file> [khoá công khai]
import { createHash, createPublicKey, verify } from 'node:crypto';
import fs from 'node:fs';

const [file, given] = process.argv.slice(2);
const pubkey = given ?? JSON.parse(fs.readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8')).plugins.updater.pubkey;
// Hai tệp đều là văn bản minisign bọc base64. Khoá: 2 byte thuật toán, 8 byte số hiệu, 32 byte khoá. Chữ ký: 2 + 8 + 64.
const lines = text => Buffer.from(text.trim(), 'base64').toString().split('\n');
const key = Buffer.from(lines(pubkey)[1], 'base64');
const [, first, comment, second] = lines(fs.readFileSync(`${file}.sig`, 'utf8'));
const sig = Buffer.from(first, 'base64'), signature = sig.subarray(10);
const publicKey = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519', x: key.subarray(10).toString('base64url') } });
const hash = createHash('blake2b512').update(fs.readFileSync(file)).digest();
const good = sig.subarray(0, 2).toString() === 'ED' && sig.subarray(2, 10).equals(key.subarray(2, 10)) && verify(null, hash, publicKey, signature)
  && verify(null, Buffer.concat([signature, Buffer.from(comment.trimEnd().replace('trusted comment: ', ''))]), publicKey, Buffer.from(second, 'base64'));
if (!good) {
  console.error('::error::Chữ ký không khớp khoá công khai trong ứng dụng. Secret TAURI_SIGNING_PRIVATE_KEY đang chứa sai khoá.');
  process.exit(1);
}
console.log('Chữ ký khớp với khoá trong ứng dụng.');
