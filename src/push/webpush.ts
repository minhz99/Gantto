// Gửi thông báo đẩy theo chuẩn Web Push, chỉ dùng WebCrypto để chạy được cả trên Supabase (Deno) lẫn khi thử.
// Mã hoá nội dung: RFC 8291 (aes128gcm, RFC 8188). Xưng danh với máy chủ của Google, Apple, Mozilla: VAPID, RFC 8292.
import { joined } from '../bytes';
const enc = new TextEncoder();
export const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const unb64url = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;
async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', buf(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, buf(data)));
}

/** Cặp khoá VAPID của công ty. `secret` là JWK của khoá riêng (có d, x, y), `public` là khoá công khai dạng điểm P-256 chưa nén, base64url. */
interface Vapid { public: string; secret: string }
export async function newVapid(): Promise<Vapid> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { d, x, y } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { public: b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), secret: JSON.stringify({ kty: 'EC', crv: 'P-256', d, x, y }) };
}
/** Khoá công khai suy ra từ khoá riêng, để chỉ phải giữ một thứ làm biến bí mật. */
export function publicOf(secret: string): string {
  const { x, y } = JSON.parse(secret) as { x: string; y: string };
  return b64url(joined(new Uint8Array([4]), unb64url(x), unb64url(y)));
}

/** Đăng ký nhận thông báo của một trình duyệt, đúng như PushSubscription.toJSON(). */
export interface Target { endpoint: string; p256dh: string; auth: string }

/** Nội dung đã mã hoá cho đúng một trình duyệt. `salt` và `local` chỉ truyền vào khi thử. */
export async function encrypt(t: Target, text: string, salt = crypto.getRandomValues(new Uint8Array(16)), local?: CryptoKeyPair): Promise<Uint8Array> {
  const ua = unb64url(t.p256dh), secret = unb64url(t.auth);
  if (ua.length !== 65 || secret.length !== 16) throw new Error('Đăng ký nhận thông báo không hợp lệ.');
  const mine = local ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const peer = await crypto.subtle.importKey('raw', buf(ua), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, mine.privateKey, 256));
  const ikm = await hmac(await hmac(secret, shared), joined(enc.encode('WebPush: info\0'), ua, as, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, joined(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, joined(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(nonce) }, key, buf(joined(enc.encode(text), new Uint8Array([2])))));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return joined(salt, rs, new Uint8Array([65]), as, body);
}

/** Thẻ VAPID cho máy chủ nhận thông báo của `endpoint`, hạn 12 giờ. `sub` là địa chỉ bản web, để nơi nhận biết ai gửi. */
export async function vapidHeader(endpoint: string, v: Vapid, sub: string, now = Date.now()): Promise<string> {
  const head = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub })));
  const key = await crypto.subtle.importKey('jwk', { ...JSON.parse(v.secret), ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(enc.encode(`${head}.${claims}`))));
  return `vapid t=${head}.${claims}.${b64url(sig)}, k=${v.public}`;
}

/** Máy chủ nhận thông báo chỉ là của các trình duyệt lớn. Đăng ký trỏ chỗ khác thì không gửi, để hàm không bị dùng gọi đi lung tung. */
export const knownPush = (endpoint: string) => {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.microsoft\.com)$/.test(u.hostname);
  } catch { return false; }
};

/** Máy chủ thông báo không trả lời trong chừng này thì coi là hỏng, lượt sau gửi lại. */
const WAIT = 10_000;
type Sent = 'ok' | 'gone' | 'refused' | 'fail';
/** Gửi một thông báo. `gone` là trình duyệt đã huỷ đăng ký, nên xoá đi. `refused` là máy chủ từ chối hẳn, gửi lại cũng vậy. `fail` là hỏng nhất thời. */
export async function push(t: Target, payload: object, v: Vapid, sub: string, send: typeof fetch = fetch): Promise<Sent> {
  if (!knownPush(t.endpoint)) return 'gone';
  const r = await send(t.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(t.endpoint, v, sub), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(12 * 3600), Urgency: 'normal' },
    body: buf(await encrypt(t, JSON.stringify(payload))),
    signal: AbortSignal.timeout(WAIT),
  }).catch(() => null);
  if (!r) return 'fail';
  await r.body?.cancel().catch(() => {});
  return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'gone' : r.status >= 400 && r.status < 500 && ![408, 425, 429].includes(r.status) ? 'refused' : 'fail';
}
