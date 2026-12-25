// File sao lưu có mật khẩu: AES-256-GCM, khoá suy từ mật khẩu bằng PBKDF2. Không có mật khẩu thì không mở được, kể cả nhà phát triển.
const MAGIC = 'QLDA1', ROUNDS = 600_000, SALT = 16, IV = 12;
export const MIN_PASSWORD = 10;

async function keyOf(password: string, salt: Uint8Array<ArrayBuffer>, use: KeyUsage) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, raw, { name: 'AES-GCM', length: 256 }, false, [use]);
}
const pipe = async (data: BlobPart, through: GenericTransformStream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(through)).arrayBuffer());

export async function seal(data: unknown, password: string): Promise<Uint8Array<ArrayBuffer>> {
  const head = new TextEncoder().encode(MAGIC), salt = crypto.getRandomValues(new Uint8Array(SALT)), iv = crypto.getRandomValues(new Uint8Array(IV));
  const packed = await pipe(JSON.stringify(data), new CompressionStream('gzip'));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head }, await keyOf(password, salt, 'encrypt'), packed));
  const out = new Uint8Array(head.length + SALT + IV + body.length);
  out.set(head); out.set(salt, head.length); out.set(iv, head.length + SALT); out.set(body, head.length + SALT + IV);
  return out;
}

export async function unseal(file: ArrayBuffer, password: string): Promise<unknown> {
  const all = new Uint8Array(file), n = MAGIC.length, head = all.slice(0, n);
  if (new TextDecoder().decode(head) !== MAGIC || all.length < n + SALT + IV + 16) throw new Error('Đây không phải file sao lưu của phần mềm.');
  const salt = all.slice(n, n + SALT), iv = all.slice(n + SALT, n + SALT + IV);
  let packed: ArrayBuffer;
  try { packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: head }, await keyOf(password, salt, 'decrypt'), all.slice(n + SALT + IV)); } catch {
    throw new Error('Sai mật khẩu, hoặc file đã bị hỏng.');
  }
  return JSON.parse(new TextDecoder().decode(await pipe(packed, new DecompressionStream('gzip'))));
}
