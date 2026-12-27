// Mã hoá các mã mà Claude giữ (yêu cầu đăng nhập, mã một lần, token), để hàm mcp không phải lưu gì trong database.
// Khoá lấy từ khoá bí mật của dự án Supabase, chỉ dùng để mã hoá, không dùng để gọi database.

const text = new TextEncoder(), back = new TextDecoder();

export const b64url = (b: Uint8Array) => btoa(Array.from(b, x => String.fromCharCode(x)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export function unb64url(s: string): Uint8Array | null {
  if (!/^[\w-]*$/.test(s)) return null;
  try { return Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)); } catch { return null; }
}

/** Mỗi loại mã một nhãn, để mã loại này không dùng thay được loại khác. */
export type Kind = 'hoi' | 'ma' | 'vao' | 'lam-moi';

export async function keyFrom(secret: string): Promise<CryptoKey> {
  if (!secret) throw new Error('Thiếu khoá bí mật của dự án Supabase.');
  const raw = await crypto.subtle.importKey('raw', text.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: text.encode('gantto-mcp'), info: text.encode('v1') }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** `ttl` tính bằng giây. */
export async function seal(key: CryptoKey, kind: Kind, data: unknown, ttl: number, now = Date.now()): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = text.encode(JSON.stringify({ k: kind, e: Math.floor(now / 1000) + ttl, d: data }));
  const out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body));
  const all = new Uint8Array(iv.length + out.length);
  all.set(iv); all.set(out, iv.length);
  return b64url(all);
}

/** null là sai khoá, bị sửa, sai loại hoặc đã hết hạn. */
export async function open<T>(key: CryptoKey, kind: Kind, token: string, now = Date.now()): Promise<T | null> {
  const all = unb64url(token);
  if (!all || all.length < 29) return null;
  try {
    const body = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12));
    const v = JSON.parse(back.decode(body)) as { k: Kind; e: number; d: T };
    return v.k === kind && v.e * 1000 > now ? v.d : null;
  } catch { return null; }
}

/** PKCE S256: mã băm của `verifier` phải trùng `challenge`. */
export async function pkceOk(verifier: string, challenge: string): Promise<boolean> {
  if (!/^[\w.~-]{43,128}$/.test(verifier)) return false;
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(verifier)))) === challenge;
}

/** Phần giữa của JWT, chỉ để đọc hạn và người dùng. Chữ ký do Supabase kiểm ở mỗi lần gọi dữ liệu. */
export function claims(jwt: string): { sub?: string; exp?: number } | null {
  const part = unb64url(jwt.split('.')[1] ?? '');
  try { return part ? JSON.parse(back.decode(part)) : null; } catch { return null; }
}
