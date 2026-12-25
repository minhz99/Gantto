// File sao lưu được mã hoá bằng AES-256-GCM. Có hai loại:
// - QLDA2: mã hoá bằng khoá công khai của công ty, chỉ khoá khôi phục mở được. Nhờ vậy máy nào cũng tự lưu được mà không phải giữ bí mật gì.
// - QLDA1: bản cũ, khoá suy từ mật khẩu. Chỉ còn mở, không tạo mới.
type Bytes = Uint8Array<ArrayBuffer>;
const OLD = 'QLDA1', MAGIC = 'QLDA2', ROUNDS = 600_000, SALT = 16, IV = 12;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const;
const text = (s: string) => new TextEncoder().encode(s);
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const pipe = async (data: BlobPart, through: GenericTransformStream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(through)).arrayBuffer());
const pack = (data: unknown) => pipe(JSON.stringify(data), new CompressionStream('gzip'));
const unpack = async (packed: ArrayBuffer): Promise<unknown> => JSON.parse(new TextDecoder().decode(await pipe(packed, new DecompressionStream('gzip'))));
function join(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const base64 = (b: Bytes) => btoa(Array.from(b, x => String.fromCharCode(x)).join(''));
const bytesOf = (s: string): Bytes => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// ---------- Khoá khôi phục ----------

/** `pub` để mã hoá, `wrapped` là nửa bí mật đã khoá bằng khoá khôi phục. Cả hai không mở được file nếu thiếu khoá khôi phục. */
export interface BackupKey { pub: string; wrapped: string }

/** Bảng chữ không có I, L, O, U để chép tay không nhầm. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', LENGTH = 32;
const clean = (typed: string) => typed.toUpperCase().replace(/[\s-]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1');
/** Đủ 32 ký tự hợp lệ, tức 160 bit ngẫu nhiên. */
export const looksLikeKey = (typed: string) => { const k = clean(typed); return k.length === LENGTH && [...k].every(c => LETTERS.includes(c)); };

async function derive(secret: BufferSource, salt: Bytes, info: string, use: KeyUsage) {
  const raw = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: text(info) }, raw, { name: 'AES-GCM', length: 256 }, false, [use]);
}

/** Tạo khoá mới. `key` chỉ để hiện cho quản trị cất, không gửi đi và không lưu lại. */
export async function newKey(): Promise<{ key: string; stored: BackupKey }> {
  const chars = Array.from(random(LENGTH), b => LETTERS[b % 32]).join('');
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const salt = random(SALT), iv = random(IV);
  const secret = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(text(chars), salt, 'qlda khoa khoi phuc', 'encrypt'), secret));
  return {
    key: chars.match(/.{4}/g)!.join('-'),
    stored: { pub: base64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), wrapped: base64(join(salt, iv, locked)) },
  };
}
/** Mã ngắn để biết file nào dùng khoá nào. */
export async function keyId(k: BackupKey): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytesOf(k.pub)));
  return Array.from(hash.slice(0, 3), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

async function shared(secret: CryptoKey, pub: string, iv: Bytes, use: KeyUsage) {
  const other = await crypto.subtle.importKey('raw', bytesOf(pub), CURVE, false, []);
  return derive(await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, secret, 256), iv, 'qlda file sao luu', use);
}

/** Bố cục: QLDA2, độ dài phần đầu (4 byte), phần đầu dạng JSON, iv, nội dung. Phần đầu bị sửa thì không mở được. */
export async function seal(data: unknown, { pub, wrapped }: BackupKey): Promise<Bytes> {
  const once = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']), iv = random(IV);
  const info = text(JSON.stringify({ pub, wrapped, once: base64(new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey))) }));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, info.length);
  const head = join(text(MAGIC), size, info);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head }, await shared(once.privateKey, pub, iv, 'encrypt'), await pack(data)));
  return join(head, iv, body);
}

const NOT_OURS = 'Đây không phải file sao lưu của phần mềm.', BROKEN = 'File sao lưu đã bị hỏng.';

/** Mở file của mọi bản. `secret` là khoá khôi phục, hoặc mật khẩu với file cũ. `key` là khoá đi kèm file. */
export async function unseal(file: ArrayBuffer, secret: string): Promise<{ data: unknown; key: BackupKey | null }> {
  const all = new Uint8Array(file), magic = new TextDecoder().decode(all.slice(0, MAGIC.length));
  if (magic === OLD) return { data: await unsealOld(all, secret), key: null };
  if (magic !== MAGIC || all.length < 9) throw new Error(NOT_OURS);
  const end = 9 + new DataView(file).getUint32(5);
  if (end + IV + 16 > all.length) throw new Error(BROKEN);
  let info: BackupKey & { once: string };
  try { info = JSON.parse(new TextDecoder().decode(all.slice(9, end))); await keyId(info); } catch { throw new Error(BROKEN); }
  const key = { pub: info.pub, wrapped: info.wrapped };
  let mine: CryptoKey;
  try {
    const w = bytesOf(info.wrapped);
    const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: w.slice(SALT, SALT + IV) }, await derive(text(clean(secret)), w.slice(0, SALT), 'qlda khoa khoi phuc', 'decrypt'), w.slice(SALT + IV));
    mine = await crypto.subtle.importKey('pkcs8', raw, CURVE, false, ['deriveBits']);
  } catch { throw new Error(`Khoá khôi phục không đúng. File này dùng khoá có mã ${await keyId(key)}.`); }
  const iv = all.slice(end, end + IV);
  let packed: ArrayBuffer;
  try { packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: all.slice(0, end) }, await shared(mine, info.once, iv, 'decrypt'), all.slice(end + IV)); } catch { throw new Error(BROKEN); }
  return { data: await unpack(packed), key };
}

// ---------- File cũ có mật khẩu ----------

async function keyOf(password: string, salt: Bytes, use: KeyUsage) {
  const raw = await crypto.subtle.importKey('raw', text(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, raw, { name: 'AES-GCM', length: 256 }, false, [use]);
}
async function unsealOld(all: Bytes, password: string): Promise<unknown> {
  const n = OLD.length, head = all.slice(0, n);
  if (all.length < n + SALT + IV + 16) throw new Error(NOT_OURS);
  const salt = all.slice(n, n + SALT), iv = all.slice(n + SALT, n + SALT + IV);
  let packed: ArrayBuffer;
  try { packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: head }, await keyOf(password, salt, 'decrypt'), all.slice(n + SALT + IV)); } catch {
    throw new Error('Sai mật khẩu, hoặc file đã bị hỏng.');
  }
  return unpack(packed);
}
