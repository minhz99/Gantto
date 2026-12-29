// Hàm mcp trên Supabase: máy chủ MCP cho Claude và ChatGPT, kèm phần đăng nhập OAuth mà hai ứng dụng cần.
// Không lưu gì: yêu cầu đăng nhập, mã một lần và token đều được mã hoá (seal.ts), bên trong là phiên Supabase của chính người dùng.
// Trang nhập mật khẩu nằm ở bản web của công ty (src/views/ClaudeLogin.tsx), vì Supabase không cho hàm trả về trang HTML.
import { AuthError, ApiError, explain, rest, type Api, type Me } from './api';
import { claims, keyFrom, open, pkceOk, seal } from './seal';
import { ToolError } from './args';
import { callTool, load, TOOLS, type Context } from './tools';
import type { Db } from '../types';

interface Env {
  /** Địa chỉ dự án Supabase, ví dụ https://abc.supabase.co */
  url: string;
  /** Khoá công khai (sb_publishable_...). */
  key: string;
  /** Khoá bí mật của dự án, chỉ dùng để tạo khoá mã hoá. */
  secret: string;
  /** Địa chỉ bản web của công ty, nơi có trang đăng nhập cho Claude. Rỗng là đọc địa chỉ mà Gantto Admin đã ghi khi đưa bản web lên. */
  web: string;
  version: string;
  send?: typeof fetch;
  /** Hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
  today?: () => string;
  /** Thay cách gọi database, để thử. */
  api?: (jwt: string) => Api;
}

const ROLES = ['admin', 'dieuphoi', 'nhanvien'];
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const REFRESH_DAYS = 90;
/** ChatGPT đọc mục này ở từng công cụ để biết phải đăng nhập. */
const SCHEMES = [{ type: 'oauth2', scopes: ['gantto'] }];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
};
const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store', ...extra } });
const plain = (status: number, body: string) => new Response(body, { status, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } });
const oauthError = (status: number, error: string, description?: string) => json(status, { error, ...(description ? { error_description: description } : {}) });

const vietnamToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export type App = 'Claude' | 'Claude Code' | 'ChatGPT';
/** Địa chỉ nhận mã là của ứng dụng nào. Chỉ trả mã về cho Claude (web, máy tính, điện thoại), Claude Code trên chính máy người dùng, và ChatGPT.
    ChatGPT dùng địa chỉ chung, hoặc địa chỉ riêng cho từng kết nối: https://developers.openai.com/plugins/build/auth */
export function appOf(uri: string): App | null {
  try {
    const u = new URL(uri);
    if (u.hash || u.username || u.password) return null;
    if (u.protocol === 'http:') return ['localhost', '127.0.0.1'].includes(u.hostname) && u.pathname === '/callback' ? 'Claude Code' : null;
    if (u.protocol !== 'https:' || u.port) return null;
    if (['claude.ai', 'claude.com'].includes(u.hostname)) return u.pathname === '/api/mcp/auth_callback' ? 'Claude' : null;
    return u.hostname === 'chatgpt.com' && /^\/(connector_platform_oauth_redirect|connector\/oauth\/[\w-]{1,200})$/.test(u.pathname) ? 'ChatGPT' : null;
  } catch { return null; }
}

interface Ask { c: string; r: string; s: string; p: string }
interface Session { access_token: string; refresh_token: string; expires_in?: number }

export function handler(env: Env) {
  const base = `${env.url.replace(/\/+$/, '')}/functions/v1/mcp`, send = env.send ?? fetch, today = env.today ?? vietnamToday;
  const api = env.api ?? ((jwt: string) => rest(env.url, env.key, jwt, send));
  const key = keyFrom(env.secret);
  const slash = (u: string) => (u.trim() ? u.trim().replace(/\/*$/, '/') : '');
  let saved: { url: string; at: number } | null = null;
  /** Đọc lại sau 5 phút, để quản trị đổi tên miền thì trang đăng nhập đổi theo. Khoá bí mật chỉ gọi được đúng hàm này. */
  async function webOf(): Promise<string> {
    if (env.web.trim()) return slash(env.web);
    if (saved && Date.now() - saved.at < 300_000) return saved.url;
    const r = await send(`${env.url}/rest/v1/rpc/claude_web`, { method: 'POST', headers: { apikey: env.secret, ...(env.secret.includes('.') ? { Authorization: `Bearer ${env.secret}` } : {}), 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
    const url = r?.ok ? await r.json().catch(() => '') : saved?.url ?? '';
    const ok = typeof url === 'string' && /^https:\/\/[a-z0-9][a-z0-9.-]{1,250}\/?$/.test(url) ? slash(url) : '';
    if (r?.ok) saved = { url: ok, at: Date.now() };
    return ok;
  }
  const metadata = `${base}/.well-known/oauth-protected-resource`;
  const challenge = (error = '') => ({ 'WWW-Authenticate': `Bearer ${error ? `error="${error}", ` : ''}resource_metadata="${metadata}", scope="gantto"` });

  async function auth(grant: string, body: object): Promise<Session | 'bad' | 'down' | 'busy'> {
    const r = await send(`${env.url}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: env.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (!r || r.status >= 500) return 'down';
    if (r.status === 429) return 'busy';
    const data = await r.json().catch(() => null) as Session | null;
    return r.ok && data?.access_token && data.refresh_token ? data : 'bad';
  }
  const logout = (jwt: string) => send(`${env.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: env.key, Authorization: `Bearer ${jwt}` } }).catch(() => null);
  async function tokens(s: Session) {
    const k = await key, ttl = Math.max(60, Math.min(s.expires_in ?? 3600, 86_400));
    return json(200, { access_token: await seal(k, 'vao', { a: s.access_token }, ttl), token_type: 'Bearer', expires_in: ttl, refresh_token: await seal(k, 'lam-moi', { t: s.refresh_token }, REFRESH_DAYS * 86_400), scope: 'gantto' });
  }

  // ---------- Khai báo để ứng dụng AI tìm phần đăng nhập ----------

  const resource = () => json(200, { resource: base, authorization_servers: [base], scopes_supported: ['gantto'], bearer_methods_supported: ['header'], resource_name: 'Gantto' });
  const server = () => json(200, {
    issuer: base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, registration_endpoint: `${base}/register`,
    response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['gantto', 'offline_access'], authorization_response_iss_parameter_supported: true,
    // Ba mục dưới để trình đọc OpenID Connect không từ chối. Gantto không cấp id_token.
    jwks_uri: `${env.url}/auth/v1/.well-known/jwks.json`, subject_types_supported: ['public'], id_token_signing_alg_values_supported: ['RS256', 'ES256'],
  });

  /** Không lưu gì về ứng dụng đăng ký, chỉ kiểm địa chỉ nhận mã. Lúc đăng nhập kiểm lại lần nữa. */
  async function register(req: Request) {
    const body = await req.json().catch(() => null) as { redirect_uris?: unknown; client_name?: unknown } | null;
    const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.filter((x): x is string => typeof x === 'string') : [];
    const app = uris.length && uris.every(appOf) ? appOf(uris[0]) : null;
    if (!app) return oauthError(400, 'invalid_redirect_uri', 'Gantto chỉ nhận kết nối từ Claude và ChatGPT.');
    return json(201, {
      client_id: `${app === 'ChatGPT' ? 'chatgpt' : 'claude'}-${crypto.randomUUID()}`, client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: uris,
      client_name: typeof body?.client_name === 'string' ? body.client_name.slice(0, 100) : app,
      token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
    });
  }

  // ---------- Đăng nhập ----------

  async function authorize(u: URL) {
    const q = (k: string) => u.searchParams.get(k) ?? '';
    const redirect = q('redirect_uri');
    if (!appOf(redirect)) return plain(400, 'Gantto chỉ nhận kết nối từ Claude và ChatGPT. Hãy bắt đầu lại từ phần kết nối trong ứng dụng đó.');
    const back = (error: string) => { const to = new URL(redirect); to.searchParams.set('error', error); to.searchParams.set('iss', base); if (q('state')) to.searchParams.set('state', q('state')); return Response.redirect(to.href, 302); };
    if (q('response_type') !== 'code' || !q('client_id') || !/^[\w-]{43,128}$/.test(q('code_challenge')) || q('code_challenge_method') !== 'S256') return back('invalid_request');
    if (q('resource') && q('resource').replace(/\/+$/, '') !== base) return back('invalid_target');
    const web = await webOf();
    if (!web) return plain(503, 'Công ty chưa đưa bản web lên, nên chưa có trang đăng nhập cho MCP. Báo người quản trị mở Gantto Admin, mục Bản web.');
    const ask: Ask = { c: q('client_id'), r: redirect, s: q('state'), p: q('code_challenge') };
    return Response.redirect(`${web}#claude=${await seal(await key, 'hoi', ask, 600)}`, 302);
  }

  /** Trang đăng nhập gọi vào đây: không kèm phiên là hỏi xem yêu cầu còn dùng được không, kèm phiên là kết nối.
      Trang tự đăng nhập thẳng với Supabase từ trình duyệt, nên mật khẩu không đi qua hàm này và giới hạn nhập sai tính theo từng máy, không chung cả công ty. */
  async function approve(req: Request, origin: Record<string, string>) {
    const reply = (status: number, body: object) => json(status, body, origin);
    const body = await req.json().catch(() => null) as { request?: unknown; session?: unknown; email?: unknown } | null;
    const ask = typeof body?.request === 'string' ? await open<Ask>(await key, 'hoi', body.request) : null;
    const app = ask && appOf(ask.r);
    if (!ask || !app) return reply(410, { error: 'Yêu cầu kết nối đã hết hạn. Quay lại Claude hoặc ChatGPT và bấm kết nối lại.' });
    // Trang của bản cũ gửi mật khẩu tới đây. Bản web tự lên bản mới sau vài phút, tải lại là được.
    if (body?.email !== undefined) return reply(409, { error: 'Trang đăng nhập còn bản cũ. Tải lại trang này rồi đăng nhập lại.' });
    // `login` cho trang biết hàm này nhận phiên mở từ trình duyệt. Hàm bản cũ không có, trang báo quản trị cài lại.
    if (body?.session === undefined) return reply(200, { host: new URL(ask.r).host, local: app === 'Claude Code', app, login: 'browser' });
    if (typeof body.session !== 'string' || !body.session || body.session.length > 500) return reply(422, { error: 'Đăng nhập lại rồi thử lại.' });
    // Đổi ngay sang token mới, để token trang vừa nhận không còn dùng được nữa.
    const s = await auth('refresh_token', { refresh_token: body.session });
    if (s === 'bad') return reply(401, { error: 'Phiên đăng nhập không còn dùng được. Đăng nhập lại rồi thử lại.' });
    if (s === 'down' || s === 'busy') return reply(502, { error: 'Không kết nối được máy chủ đăng nhập. Hãy thử lại.' });
    let me: Me | null = null;
    try {
      const db = api(s.access_token);
      await db.begin().catch(() => {}); // tài khoản không dùng được thì me() dưới đây trả về rỗng
      me = await db.me();
    } catch { await logout(s.access_token); return reply(502, { error: 'Không đọc được tài khoản. Hãy thử lại.' }); }
    if (!me || !ROLES.includes(me.role)) {
      await logout(s.access_token); // không để lại phiên của tài khoản bị từ chối
      return reply(403, { error: 'Tài khoản này không kết nối được MCP: bị khoá, hoặc database chưa nâng cấp để nhận tài khoản quản trị. Tài khoản còn mật khẩu tạm thì đăng nhập Gantto, đặt mật khẩu mới trước.' });
    }
    const code = await seal(await key, 'ma', { t: s.refresh_token, c: ask.c, r: ask.r, p: ask.p }, 300);
    const to = new URL(ask.r);
    to.searchParams.set('code', code);
    if (ask.s) to.searchParams.set('state', ask.s);
    to.searchParams.set('iss', base);
    return reply(200, { to: to.href, name: me.name });
  }

  async function token(req: Request) {
    const raw = await req.text().catch(() => '');
    let form: URLSearchParams;
    try { form = (req.headers.get('content-type') ?? '').includes('json') ? new URLSearchParams(Object.entries(JSON.parse(raw || '{}') as object).map(([k, v]) => [k, String(v)])) : new URLSearchParams(raw); } catch { return oauthError(400, 'invalid_request'); }
    const k = await key, q = (n: string) => form.get(n) ?? '';
    let refresh: string | undefined;
    if (q('grant_type') === 'authorization_code') {
      const code = await open<{ t: string; c: string; r: string; p: string }>(k, 'ma', q('code'));
      if (!code || code.r !== q('redirect_uri') || (q('client_id') && q('client_id') !== code.c) || !(await pkceOk(q('code_verifier'), code.p))) return oauthError(400, 'invalid_grant');
      refresh = code.t;
    } else if (q('grant_type') === 'refresh_token') {
      refresh = (await open<{ t: string }>(k, 'lam-moi', q('refresh_token')))?.t;
      if (!refresh) return oauthError(400, 'invalid_grant');
    } else return oauthError(400, 'unsupported_grant_type');
    // Đổi sang phiên mới ngay: mã một lần đã dùng thì không dùng lại được, vì Supabase thay token cũ.
    const s = await auth('refresh_token', { refresh_token: refresh });
    if (s === 'bad') return oauthError(400, 'invalid_grant');
    if (s !== 'down' && s !== 'busy') return tokens(s);
    return oauthError(503, 'temporarily_unavailable', 'Máy chủ đăng nhập đang bận.');
  }

  // ---------- MCP ----------

  async function mcp(req: Request) {
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!bearer) return json(401, { error: 'Cần đăng nhập Gantto.' }, challenge());
    const jwt = (await open<{ a: string }>(await key, 'vao', bearer))?.a, exp = jwt ? claims(jwt)?.exp ?? 0 : 0;
    if (!jwt || exp * 1000 <= Date.now()) return json(401, { error: 'Phiên đăng nhập đã hết.' }, challenge('invalid_token'));
    let body: unknown;
    try { body = await req.json(); } catch { return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    const db = api(jwt), now = today();
    let me: Promise<Me | null> | undefined, data: Promise<Db> | undefined;
    const ctx = (who: Me): Context => ({ api: db, me: who, now, db: () => (data ??= load(db)) });
    try {
      const batch = Array.isArray(body), out = (await Promise.all((batch ? body as unknown[] : [body]).map(m => answer(m)))).filter(Boolean);
      return out.length ? json(200, batch ? out : out[0]) : new Response(null, { status: 202, headers: CORS });
    } catch (e) {
      if (e instanceof AuthError) return json(401, { error: 'Phiên đăng nhập đã hết.' }, challenge('invalid_token'));
      throw e;
    }

    async function answer(m: unknown) {
      const msg = m as { jsonrpc?: string; id?: string | number | null; method?: unknown; params?: any };
      if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') return msg && typeof msg === 'object' && 'id' in msg && !('method' in msg) ? null : { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
      if (msg.id === undefined) return null; // thông báo, không cần trả lời
      const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result });
      switch (msg.method) {
        case 'initialize': {
          const asked = String(msg.params?.protocolVersion ?? '');
          return ok({
            protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0], capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'gantto', title: 'Gantto', version: env.version },
            instructions: 'Gantto là phần mềm quản lý dự án và lịch công tác của công ty. Kết nối này dùng đúng tài khoản Gantto của người dùng, nên chỉ thấy và sửa được những gì họ được phép. Tài khoản Quản trị chỉ xem và sửa cài đặt công ty. Ngày luôn dạng YYYY-MM-DD theo giờ Việt Nam. Gọi chi_tiet_du_an trước khi sửa một dự án. Trước khi gọi công cụ sửa dữ liệu, nói rõ thay đổi và chờ người dùng đồng ý.',
          });
        }
        case 'ping': return ok({});
        case 'tools/list': return ok({ tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations: { title, ...annotations }, securitySchemes: SCHEMES, _meta: { securitySchemes: SCHEMES } })) });
        case 'tools/call': {
          const name = String(msg.params?.name ?? ''), args = msg.params?.arguments && typeof msg.params.arguments === 'object' ? msg.params.arguments : {};
          const fail = (text: string) => ok({ content: [{ type: 'text', text }], isError: true });
          if (!TOOLS.some(t => t.name === name)) return { jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: `Không có công cụ "${name}".` } };
          try {
            // Phiên kết nối từ trước khi có bảng ghi phiên vẫn dùng tiếp: token này chỉ hàm mcp cấp, nên chắc chắn là phiên kết nối MCP. Phiên đã ngắt thì không còn để ghi lại.
            const who = await (me ??= db.me().then(async w => w ?? db.begin().then(() => db.me(), () => null)));
            if (!who || !ROLES.includes(who.role)) return fail('Tài khoản Gantto này không còn dùng được: bị khoá, đổi vai hoặc phải đổi mật khẩu. Hãy ngắt kết nối Gantto trong Claude hoặc ChatGPT rồi kết nối lại.');
            const result = await callTool(ctx(who), name, args);
            return ok({ content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result });
          } catch (e) {
            if (e instanceof AuthError) throw e;
            if (e instanceof ToolError) return fail(e.message);
            if (e instanceof ApiError) return fail(explain(e));
            console.error(e);
            return fail('Gantto gặp lỗi khi làm việc này. Hãy thử lại.');
          }
        }
        default: return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Method not found' } };
      }
    }
  }

  return async (req: Request): Promise<Response> => {
    const u = new URL(req.url), path = u.pathname.replace(/^.*?\/mcp(?=\/|$)/, '').replace(/\/+$/, '') || '/';
    const origin = async (): Promise<Record<string, string>> => { const web = await webOf(); return web ? { 'Access-Control-Allow-Origin': new URL(web).origin, Vary: 'Origin' } : {}; };
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...CORS, ...(path === '/approve' ? await origin() : {}) } });
      // Gantto Admin hỏi để biết hàm đang chạy bản nào, có cần cài lại không. Gantto hỏi để biết hàm đã nhận ChatGPT chưa.
      if (req.method === 'GET' && path === '/version') return json(200, { version: env.version, apps: ['claude', 'chatgpt'] });
      if (req.method === 'GET' && path.startsWith('/.well-known/oauth-protected-resource')) return resource();
      if (req.method === 'GET' && (path.startsWith('/.well-known/oauth-authorization-server') || path.startsWith('/.well-known/openid-configuration'))) return server();
      if (req.method === 'POST' && path === '/register') return await register(req); // phải await, không thì lỗi lọt ra ngoài khối catch bên dưới
      if (req.method === 'GET' && path === '/authorize') return await authorize(u);
      if (req.method === 'POST' && path === '/approve') return await approve(req, await origin());
      if (req.method === 'POST' && path === '/token') return await token(req);
      if (path === '/') return req.method === 'POST' ? await mcp(req) : new Response(null, { status: 405, headers: { ...CORS, Allow: 'POST' } });
      return plain(404, 'Không có trang này.');
    } catch (e) {
      console.error(e);
      return json(500, { error: 'Gantto gặp lỗi. Hãy thử lại.' });
    }
  };
}
