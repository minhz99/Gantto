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

async function shared(secret: CryptoKey, pub: string, iv: Bytes, use: KeyUsage, info = 'qlda file sao luu') {
  const other = await crypto.subtle.importKey('raw', bytesOf(pub), CURVE, false, []);
  return derive(await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, secret, 256), iv, info, use);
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

/** Mở nửa bí mật bằng khoá khôi phục người dùng gõ. */
async function secretOf(key: BackupKey, typed: string): Promise<CryptoKey> {
  try {
    const w = bytesOf(key.wrapped);
    const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: w.slice(SALT, SALT + IV) }, await derive(text(clean(typed)), w.slice(0, SALT), 'qlda khoa khoi phuc', 'decrypt'), w.slice(SALT + IV));
    return await crypto.subtle.importKey('pkcs8', raw, CURVE, false, ['deriveBits']);
  } catch { throw new WrongKeyError(`Khoá khôi phục không đúng. File này dùng khoá có mã ${await keyId(key)}.`); }
}
export class WrongKeyError extends Error {}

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
  const mine = await secretOf(key, secret);
  const iv = all.slice(end, end + IV);
  let packed: ArrayBuffer;
  try { packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: all.slice(0, end) }, await shared(mine, info.once, iv, 'decrypt'), all.slice(end + IV)); } catch { throw new Error(BROKEN); }
  return { data: await unpack(packed), key };
}

// ---------- File lớn, mã hoá từng khối ----------
// Bố cục: QLDF1, độ dài phần đầu (4 byte), phần đầu dạng JSON, iv, khối 0 là thông tin của file, rồi tới nội dung.
// Mỗi file một khoá. Số thứ tự và dấu "khối cuối" nằm trong nonce, nên đảo khối, bớt khối hay cắt đuôi đều không mở được.

const BIG = 'QLDF1', TAG = 16, FILE_INFO = 'qlda ho so';
export const CHUNK = 4 << 20;
function nonce(n: number, last: boolean): Bytes {
  const out = new Uint8Array(IV);
  new DataView(out.buffer).setUint32(4, n);
  out[IV - 1] = last ? 1 : 0;
  return out;
}

/** `head` ghi trước, sau đó gọi `block` lần lượt cho từng khối CHUNK byte. Khối cuối có thể ngắn hoặc rỗng. */
export async function sealBig({ pub, wrapped }: BackupKey, about: unknown): Promise<{ head: Bytes; block(data: Uint8Array, last: boolean): Promise<Bytes> }> {
  const once = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']), iv = random(IV), first = text(JSON.stringify(about));
  const info = text(JSON.stringify({ pub, wrapped, once: base64(new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey))), about: first.length }));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, info.length);
  const additionalData = join(text(BIG), size, info, iv), key = await shared(once.privateKey, pub, iv, 'encrypt', FILE_INFO);
  let n = 0;
  const block = async (data: Uint8Array, last: boolean) => new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce(n++, last), additionalData }, key, data as Bytes));
  return { head: join(additionalData, await block(first, false)), block };
}

/** Mở file do sealBig tạo. `read` đọc một đoạn của file. `blocks` ném lỗi nếu file hỏng ở bất kỳ đâu, kể cả bị cắt đuôi. */
export async function openBig(size: number, read: (at: number, length: number) => Promise<Uint8Array>, secret: string): Promise<{ about: unknown; blocks(): AsyncGenerator<Bytes> }> {
  const start = new Uint8Array(await read(0, 9));
  if (start.length < 9 || new TextDecoder().decode(start.subarray(0, 5)) !== BIG) throw new Error(NOT_OURS);
  const length = new DataView(start.buffer).getUint32(5);
  if (length > 10_000 || 9 + length + IV > size) throw new Error(BROKEN);
  const additionalData = new Uint8Array(await read(0, 9 + length + IV));
  let info: BackupKey & { once: string; about: number };
  try { info = JSON.parse(new TextDecoder().decode(additionalData.subarray(9, 9 + length))); await keyId(info); } catch { throw new Error(BROKEN); }
  if (!Number.isInteger(info.about) || info.about < 0 || info.about > 100_000) throw new Error(BROKEN);
  const iv = additionalData.slice(9 + length), mine = await secretOf(info, secret);
  const open = async (at: number, n: number, last: boolean, long: number) => {
    try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce(n, last), additionalData }, key, (await read(at, long)) as Bytes)); } catch { throw new Error(BROKEN); }
  };
  let key: CryptoKey;
  try { key = await shared(mine, info.once, iv, 'decrypt', FILE_INFO); } catch { throw new Error(BROKEN); }
  const body = additionalData.length + info.about + TAG;
  const about = JSON.parse(new TextDecoder().decode(await open(additionalData.length, 0, false, info.about + TAG))) as unknown;
  return {
    about,
    async *blocks() {
      for (let at = body, n = 1; ; n++) {
        const last = size - at <= CHUNK + TAG;
        yield await open(at, n, last, last ? size - at : CHUNK + TAG);
        if (last) return;
        at += CHUNK + TAG;
      }
    },
  };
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
