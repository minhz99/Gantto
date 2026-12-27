// Đưa bản web của công ty lên tài khoản Cloudflare của chính công ty, bằng API của Workers (phần static assets, không có mã chạy trên máy chủ).
// Tài liệu: https://developers.cloudflare.com/workers/static-assets/direct-upload/
import { codeOf, refOf, type Link } from './connection';

/** Một file của bản web, nội dung dạng base64. */
export interface WebFile { path: string; data: string }
/** Gọi API, trả về phần `result`. `pass` thay cho khoá khi gửi file. */
export type Cf = (method: string, path: string, body?: unknown, pass?: string) => Promise<any>;
export class CloudflareError extends Error {
  code: number;
  /** Khoá sai, hết hạn hoặc thiếu quyền: phải dán khoá khác. */
  denied: boolean;
  constructor(code: number, message: string, denied = false) { super(message); this.code = code; this.denied = denied; }
}

const API = 'https://api.cloudflare.com/client/v4';
/** Cloudflare mở sẵn mẫu khoá có đúng quyền đưa web lên và đọc tên tài khoản. */
export const KEY_PAGE = `https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=${encodeURIComponent(JSON.stringify([{ key: 'workers_scripts', type: 'edit' }, { key: 'account_settings', type: 'read' }]))}&accountId=*&zoneId=all&name=Gantto`;
export const SIGN_UP = 'https://dash.cloudflare.com/sign-up';
/** Nơi gắn tên miền riêng. */
export const domainPage = (s: { account: string; script: string }) => `https://dash.cloudflare.com/${s.account}/workers/services/view/${s.script}/production/settings`;

const NO_SUBDOMAIN = 10007, TAKEN = 10031, UNVERIFIED = 10034;
const wrongKey = 'Khoá Cloudflare không đúng, đã hết hạn hoặc thiếu quyền. Lấy khoá mới rồi dán lại.';

export function cloudflare(key: string, send: typeof fetch, wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))): Cf {
  return async (method, path, body, pass) => {
    const form = body instanceof FormData;
    for (let i = 0; ; i++) {
      const r = await send(`${API}${path}`, {
        method, headers: { Authorization: `Bearer ${pass ?? key.trim()}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
      }).catch(() => null);
      if ((!r || r.status === 429 || r.status >= 500) && i < 3) { await wait(2000 * 2 ** i); continue; }
      if (!r) throw new CloudflareError(0, 'Không kết nối được Cloudflare. Kiểm tra mạng rồi thử lại.');
      const data = await r.json().catch(() => null) as any;
      if (r.ok && data?.success !== false) return data?.result ?? null;
      const { code = r.status, message = '' } = data?.errors?.[0] ?? {};
      if (code === UNVERIFIED) throw new CloudflareError(code, 'Tài khoản Cloudflare chưa xác nhận email. Mở hộp thư, bấm đường dẫn Cloudflare đã gửi rồi thử lại.');
      if (code === TAKEN) throw new CloudflareError(code, 'Tên này đã có người dùng. Chọn tên khác.');
      if (!pass && (r.status === 401 || r.status === 403 || [6003, 6111, 9109, 10000].includes(code))) throw new CloudflareError(code, wrongKey, true);
      throw new CloudflareError(code, `Cloudflare báo lỗi${message ? `: ${String(message).slice(0, 300)}` : ` ${r.status}.`}`);
    }
  };
}

export async function accountsOf(cf: Cf): Promise<{ id: string; name: string }[]> {
  const list = ((await cf('GET', '/accounts?per_page=50')) ?? []) as { id: string; name: string }[];
  if (!list.length) throw new CloudflareError(403, wrongKey, true);
  return list.map(({ id, name }) => ({ id, name }));
}

/** Tên chung của tài khoản trong địa chỉ workers.dev. Tài khoản mới thì chưa có, trả về rỗng. */
export async function subdomainOf(cf: Cf, account: string): Promise<string> {
  try { return (await cf('GET', `/accounts/${account}/workers/subdomain`))?.subdomain ?? ''; } catch (e) {
    if (e instanceof CloudflareError && e.code === NO_SUBDOMAIN) return '';
    throw e;
  }
}
export const SUBDOMAIN = '[a-z0-9]([a-z0-9\\-]{0,61}[a-z0-9])?';
export const claimSubdomain = async (cf: Cf, account: string, name: string): Promise<string> => (await cf('PUT', `/accounts/${account}/workers/subdomain`, { subdomain: name })).subdomain;

const tagOf = (link: Link) => `gantto-${refOf(link.url)}`;
/** Trang của công ty này thì dùng lại. Tên "gantto" đang thuộc về thứ khác thì lấy tên riêng, không bao giờ ghi đè. */
export async function pickScript(cf: Cf, account: string, link: Link): Promise<string> {
  const list = ((await cf('GET', `/accounts/${account}/workers/scripts`)) ?? []) as { id: string; tags?: string[] | null }[];
  const mine = list.find(s => s.tags?.includes(tagOf(link)));
  return mine?.id ?? (list.some(s => s.id === 'gantto') ? tagOf(link) : 'gantto');
}

// ---------- Nội dung trang ----------

const escape = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const bytes = (s: string) => new TextEncoder().encode(s);
const base64 = (b: Uint8Array) => btoa(Array.from(b, x => String.fromCharCode(x)).join(''));
const textOf = (data: string) => new TextDecoder().decode(Uint8Array.from(atob(data), c => c.charCodeAt(0)));

/** Điền công ty vào trang. Chỉ có địa chỉ và khoá công khai, đúng như mã công ty trong lời mời. */
export function pageFor(files: WebFile[], link: Link, name: string): WebFile[] {
  const index = files.find(f => f.path === '/index.html');
  if (!index) throw new Error('Bộ cài này thiếu bản web.');
  const head = `<meta name="cong-ty" content="${codeOf(link)}">
<title>${escape(name)}</title>
<link rel="manifest" href="./manifest.webmanifest">
<link rel="icon" href="./icon.png">
<link rel="apple-touch-icon" href="./icon.png">
<meta name="apple-mobile-web-app-title" content="${escape(name)}">
<meta name="theme-color" content="#1240e0">`;
  const html = textOf(index.data).replace(/<title>.*?<\/title>/, () => head);
  const manifest = { name, short_name: name, lang: 'vi', start_url: './', scope: './', display: 'standalone', background_color: '#1240e0', theme_color: '#1240e0', icons: [512, 192].map(n => ({ src: n === 512 ? './icon.png' : './icon-192.png', sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })) };
  return [...files.filter(f => f !== index), { path: '/index.html', data: base64(bytes(html)) }, { path: '/manifest.webmanifest', data: base64(bytes(JSON.stringify(manifest))) }];
}

/** Trang chỉ được chạy mã của chính nó và chỉ nối tới Supabase của công ty. 'self' là để service worker (src/sw.js) tải lại file của chính trang. */
export const headersFor = ({ url }: Link) => `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; connect-src 'self' ${url} ${url.replace(/^http/, 'ws')}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000
  X-Robots-Tag: noindex
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;

const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', svg: 'image/svg+xml', woff: 'font/woff', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/manifest+json' };
const extension = (path: string) => path.slice(path.lastIndexOf('.') + 1);
const typeOf = (path: string) => TYPES[extension(path)] ?? 'application/octet-stream';
/** Cloudflare chỉ cần mã 32 chữ số hex, giống nhau khi nội dung và đuôi file giống nhau. */
async function hashOf(f: WebFile) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(f.data + extension(f.path))));
  return Array.from(sum.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
}
const sizeOf = (data: string) => data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);

async function upload(cf: Cf, account: string, script: string, files: WebFile[]): Promise<string> {
  const byHash = new Map<string, WebFile>(), manifest: Record<string, { hash: string; size: number }> = {};
  for (const f of files) {
    const hash = await hashOf(f);
    byHash.set(hash, f);
    manifest[f.path] = { hash, size: sizeOf(f.data) };
  }
  const session = await cf('POST', `/accounts/${account}/workers/scripts/${script}/assets-upload-session`, { manifest }) as { jwt?: string; buckets?: string[][] };
  const buckets = session.buckets ?? [];
  // Không có gì mới thì mã nhận được đã là mã hoàn tất. Còn không thì mã đó nằm trong câu trả lời của nhóm cuối.
  let done = buckets.flat().length ? '' : session.jwt ?? '';
  for (const bucket of buckets) {
    const form = new FormData();
    for (const hash of bucket) {
      const f = byHash.get(hash);
      if (!f) throw new CloudflareError(0, 'Cloudflare hỏi một file không có trong bản web.');
      form.append(hash, new Blob([f.data], { type: typeOf(f.path) }), hash);
    }
    done = (await cf('POST', `/accounts/${account}/workers/assets/upload?base64=true`, form, session.jwt))?.jwt || done;
  }
  if (!done) throw new CloudflareError(0, 'Cloudflare chưa nhận đủ file. Hãy thử lại.');
  return done;
}

export interface Place { account: string; script: string; subdomain: string }
/** Đưa bản mới lên. Bản cũ vẫn chạy cho tới khi bản mới nhận đủ file. */
export async function publish(cf: Cf, { account, script }: Place, link: Link, name: string, files: WebFile[]) {
  const jwt = await upload(cf, account, script, pageFor(files, link, name)), at = `/accounts/${account}/workers/scripts/${script}`;
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify({ compatibility_date: '2026-12-01', assets: { jwt, config: { html_handling: 'auto-trailing-slash', not_found_handling: 'none', _headers: headersFor(link) } } })], { type: 'application/json' }));
  await cf('PUT', at, form);
  await cf('POST', `${at}/subdomain`, { enabled: true, previews_enabled: false });
  // Dấu để máy khác của quản trị nhận ra trang này. Thiếu dấu thì trang vẫn chạy.
  await cf('PATCH', `${at}/script-settings`, { tags: [tagOf(link)] }).catch(() => {});
}
/** Tên miền riêng công ty đã gắn trên Cloudflare. Khoá không đọc được phần này thì thôi. */
export const domainOf = async (cf: Cf, { account, script }: Pick<Place, 'account' | 'script'>): Promise<string> =>
  (((await cf('GET', `/accounts/${account}/workers/domains?service=${script}`).catch(() => null)) ?? []) as { hostname: string; service: string }[]).find(d => d.service === script)?.hostname ?? '';
export const takeDown = (cf: Cf, { account, script }: Pick<Place, 'account' | 'script'>) => cf('DELETE', `/accounts/${account}/workers/scripts/${script}?force=true`);
