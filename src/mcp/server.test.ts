// Đường đăng nhập mà Claude đi qua: khai báo, đăng ký, trang đăng nhập, đổi mã lấy token, làm mới token, gọi công cụ.
import { assert, beforeEach, test, vi } from 'vitest';
import { makeSeed } from '../seed';
import { b64url, keyFrom, open, seal } from './seal';
import { appOf, handler } from './server';
import type { Api } from './api';

const BASE = 'https://abc.supabase.co/functions/v1/mcp', WEB = 'https://gantto.cty.workers.dev/', CLAUDE = 'https://claude.ai/api/mcp/auth_callback', CHATGPT = 'https://chatgpt.com/connector_platform_oauth_redirect';
const seed = makeSeed('2026-12-24');
const users: Record<string, { password: string; role: string | null }> = {
  'ql@cty.vn': { password: 'dung', role: 'dieuphoi' }, 'qt@cty.vn': { password: 'dung', role: 'admin' }, 'khoa@cty.vn': { password: 'dung', role: null },
};
let refresh = new Map<string, string>(), loggedOut = 0, n = 0;
const jwt = (email: string, life = 3600) => `h.${b64url(new TextEncoder().encode(JSON.stringify({ sub: email, exp: Math.floor(Date.now() / 1000) + life })))}.s`;
const session = (email: string) => { const rt = `rt${++n}`; refresh.set(rt, email); return Response.json({ access_token: jwt(email), refresh_token: rt, expires_in: 3600 }); };
/** Máy chủ đăng nhập Supabase giả: token làm mới dùng được đúng một lần. */
const send = (async (url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body ?? '{}'));
  if (url.includes('/logout')) { loggedOut++; return new Response(null, { status: 204 }); }
  if (url.endsWith('grant_type=password')) return users[body.email]?.password === body.password ? session(body.email) : Response.json({ error_code: 'invalid_credentials' }, { status: 400 });
  if (url.endsWith('grant_type=refresh_token')) {
    const email = refresh.get(body.refresh_token);
    if (!email) return Response.json({ error_code: 'refresh_token_not_found' }, { status: 400 });
    refresh.delete(body.refresh_token);
    return session(email);
  }
  return new Response(null, { status: 404 });
}) as typeof fetch;
const api = (token: string): Api => {
  const who = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).sub as string;
  return {
    me: async () => (users[who]?.role ? { name: who, person: '', role: users[who].role! } : null),
    pull: async () => ({ seq: 1, whole: true, touched: [], rows: { people: seed.people, projects: seed.projects, assignments: [], duties: [], trips: seed.trips, groups: [], settings: seed.settings, customers: [] } }),
    save: async () => ({}),
    begin: async () => {},
    company: async () => ({ settings: seed.settings[0], projects: seed.projects, people: seed.people, places: [], works: [] }),
    saveCompany: async () => ({}),
  };
};
const serve = handler({ url: 'https://abc.supabase.co', key: 'sb_publishable_x', secret: 'bi-mat', web: WEB, version: '9.9.9', send, api, today: () => '2026-12-24' });
const get = (path: string) => serve(new Request(`${BASE}${path}`));
const post = (path: string, body: object | string, headers: Record<string, string> = {}) => serve(new Request(`${BASE}${path}`, {
  method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': typeof body === 'string' ? 'application/x-www-form-urlencoded' : 'application/json', ...headers },
}));

const VERIFIER = 'a'.repeat(50);
const CHALLENGE = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(VERIFIER))));
const authorizeUrl = (over: Record<string, string> = {}) => `/authorize?${new URLSearchParams({ response_type: 'code', client_id: 'claude-1', redirect_uri: CLAUDE, code_challenge: CHALLENGE, code_challenge_method: 'S256', state: 'trang-thai', resource: BASE, ...over })}`;
/** Trang đăng nhập tự mở phiên với Supabase từ trình duyệt. */
const signIn = async (email: string, password = 'dung') => (await (await send('https://abc.supabase.co/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) })).json()).refresh_token as string;
/** Đi hết đường đăng nhập, trả về câu trả lời có mã một lần mà Claude nhận. */
async function login(email = 'ql@cty.vn') {
  const r = await get(authorizeUrl());
  const request = r.headers.get('location')!.split('#claude=')[1];
  return post('/approve', { request, session: await signIn(email) });
}
const codeOf = async (r: Response) => new URL((await r.json()).to).searchParams.get('code')!;
const exchange = (code: string, verifier = VERIFIER) => post('/token', new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: CLAUDE, client_id: 'claude-1' }).toString());
const rpc = (token: string, method: string, params: object = {}) => post('/', { jsonrpc: '2.0', id: 1, method, params }, { Authorization: `Bearer ${token}` });

beforeEach(() => { refresh = new Map(); loggedOut = 0; });

test('chưa đăng nhập thì trả 401 chỉ tới phần khai báo', async () => {
  const r = await rpc('', 'initialize');
  assert.equal(r.status, 401);
  assert.include(r.headers.get('www-authenticate')!, `resource_metadata="${BASE}/.well-known/oauth-protected-resource"`);
  const prm = await (await get('/.well-known/oauth-protected-resource')).json();
  assert.equal(prm.resource, BASE);
  assert.deepEqual(prm.authorization_servers, [BASE]);
  for (const path of ['/.well-known/oauth-authorization-server', '/.well-known/openid-configuration']) {
    const as = await (await get(path)).json();
    assert.equal(as.issuer, BASE);
    assert.deepEqual(as.code_challenge_methods_supported, ['S256']);
    assert.equal(as.registration_endpoint, `${BASE}/register`);
  }
});

test('chỉ nhận địa chỉ trả về của Claude và ChatGPT', async () => {
  for (const [uri, app] of [[CLAUDE, 'Claude'], ['https://claude.com/api/mcp/auth_callback', 'Claude'], ['http://localhost:3118/callback', 'Claude Code'], ['http://127.0.0.1:50000/callback', 'Claude Code'],
    [CHATGPT, 'ChatGPT'], ['https://chatgpt.com/connector/oauth/AbC_12-x', 'ChatGPT']]) assert.equal(appOf(uri), app, uri);
  for (const bad of ['https://claude.ai.evil.vn/api/mcp/auth_callback', 'https://evil.vn/api/mcp/auth_callback', 'http://claude.ai/api/mcp/auth_callback', 'http://localhost:1/khac', 'https://claude.ai/api/mcp/auth_callback#x', 'javascript:alert(1)',
    'https://chatgpt.com.evil.vn/connector_platform_oauth_redirect', 'https://evil.chatgpt.com/connector/oauth/x', 'http://chatgpt.com/connector/oauth/x', 'https://chatgpt.com/connector/oauth/', 'https://chatgpt.com/connector/oauth/x/../../khac', 'https://chatgpt.com/api/mcp/auth_callback', 'https://claude.ai/connector/oauth/x']) assert.isNull(appOf(bad), bad);
  assert.equal((await post('/register', { redirect_uris: ['https://evil.vn/cb'] })).status, 400);
  const r = await post('/register', { redirect_uris: [CLAUDE], client_name: 'Claude' });
  assert.equal(r.status, 201);
  assert.match((await r.json()).client_id, /^claude-/);
  assert.equal((await get(authorizeUrl({ redirect_uri: 'https://evil.vn/cb' }))).status, 400);
  const noPkce = await get(authorizeUrl({ code_challenge_method: 'plain' }));
  assert.equal(noPkce.status, 302);
  assert.equal(new URL(noPkce.headers.get('location')!).searchParams.get('error'), 'invalid_request');
  assert.equal(new URL(noPkce.headers.get('location')!).searchParams.get('iss'), BASE, 'ChatGPT cần iss cả khi báo lỗi');
});

test('đăng nhập ở bản web rồi quay về Claude với mã một lần', async () => {
  const r = await get(authorizeUrl());
  assert.equal(r.status, 302);
  const to = r.headers.get('location')!;
  assert.isTrue(to.startsWith(`${WEB}#claude=`));
  const request = to.split('#claude=')[1];
  const peek = await post('/approve', { request }, { Origin: 'https://gantto.cty.workers.dev' });
  assert.deepEqual(await peek.json(), { host: 'claude.ai', local: false, app: 'Claude', login: 'browser' });
  const old = await post('/approve', { request, email: 'ql@cty.vn', password: 'dung' });
  assert.equal(old.status, 409, 'trang bản cũ gửi mật khẩu thì được báo tải lại, mật khẩu không được dùng');
  assert.match((await old.json()).error, /Tải lại/);
  assert.equal(peek.headers.get('access-control-allow-origin'), 'https://gantto.cty.workers.dev');
  assert.equal((await post('/approve', { request, session: 'rt-la' })).status, 401);
  const page = await signIn('ql@cty.vn');
  const ok = await post('/approve', { request, session: page });
  assert.equal(ok.status, 200);
  assert.isFalse(refresh.has(page), 'phiên trang vừa mở đã đổi sang token mới, trang không giữ được token dùng tiếp');
  const back = new URL((await ok.json()).to);
  assert.equal(back.origin + back.pathname, CLAUDE);
  assert.equal(back.searchParams.get('state'), 'trang-thai');
  assert.equal(back.searchParams.get('iss'), BASE);
  assert.equal((await post('/approve', { request: request.slice(0, -2) + 'xx', session: await signIn('ql@cty.vn') })).status, 410, 'yêu cầu bị sửa');
});

test('ChatGPT đăng ký, đăng nhập, đổi mã rồi gọi được công cụ', async () => {
  for (const redirect_uri of [CHATGPT, 'https://chatgpt.com/connector/oauth/abc123']) {
    const reg = await (await post('/register', { redirect_uris: [redirect_uri], client_name: 'ChatGPT', token_endpoint_auth_method: 'none' })).json();
    assert.match(reg.client_id, /^chatgpt-/);
    const r = await get(authorizeUrl({ client_id: reg.client_id, redirect_uri, scope: 'gantto offline_access' }));
    const request = r.headers.get('location')!.split('#claude=')[1];
    assert.deepEqual(await (await post('/approve', { request })).json(), { host: 'chatgpt.com', local: false, app: 'ChatGPT', login: 'browser' });
    const back = new URL((await (await post('/approve', { request, session: await signIn('ql@cty.vn') })).json()).to);
    assert.equal(back.origin + back.pathname, redirect_uri);
    assert.equal(back.searchParams.get('iss'), BASE);
    const form = { grant_type: 'authorization_code', code: back.searchParams.get('code')!, code_verifier: VERIFIER, client_id: reg.client_id, resource: BASE };
    assert.equal((await (await post('/token', new URLSearchParams({ ...form, redirect_uri: CLAUDE }).toString())).json()).error, 'invalid_grant', 'mã của ChatGPT không dùng được ở địa chỉ khác');
    const t = await (await post('/token', new URLSearchParams({ ...form, redirect_uri }).toString())).json();
    const list = await (await rpc(t.access_token, 'tools/list')).json();
    for (const tool of list.result.tools) assert.deepEqual(tool.securitySchemes, [{ type: 'oauth2', scopes: ['gantto'] }], tool.name);
    assert.isUndefined((await (await rpc(t.access_token, 'tools/call', { name: 'tong_quan', arguments: {} })).json()).result.isError);
  }
});

test('tài khoản bị khoá không kết nối được, phiên vừa mở bị đóng', async () => {
  assert.equal((await login('khoa@cty.vn')).status, 403);
  assert.equal(loggedOut, 1);
});

test('quản trị kết nối được, chỉ dùng được phần cài đặt', async () => {
  const { access_token } = await (await exchange(await codeOf(await login('qt@cty.vn')))).json();
  const call = async (name: string) => (await (await rpc(access_token, 'tools/call', { name, arguments: {} })).json()).result;
  assert.isUndefined((await call('cai_dat')).isError);
  const r = await call('tong_quan');
  assert.isTrue(r.isError);
  assert.match(r.content[0].text, /chỉ dùng được cai_dat/);
});

test('mã một lần cần đúng PKCE, dùng một lần, rồi làm mới được token', async () => {
  const code = await codeOf(await login());
  assert.equal((await (await exchange(code, 'b'.repeat(50))).json()).error, 'invalid_grant');
  const r = await exchange(code);
  assert.equal(r.status, 200);
  const t = await r.json();
  assert.equal(t.token_type, 'Bearer');
  assert.notInclude(t.access_token, '.', 'token không phải JWT của Supabase, chỉ dùng được với hàm mcp');
  assert.equal((await (await exchange(code)).json()).error, 'invalid_grant', 'mã đã dùng');
  const again = await post('/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh_token }).toString());
  assert.equal(again.status, 200);
  const t2 = await again.json();
  assert.notEqual(t2.refresh_token, t.refresh_token);
  assert.equal((await (await post('/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh_token }).toString())).json()).error, 'invalid_grant', 'token làm mới cũ hết dùng');
  assert.equal((await (await post('/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t2.access_token }).toString())).json()).error, 'invalid_grant', 'không dùng token vào thay token làm mới');
});

test('gọi được công cụ bằng token, token hết hạn thì 401', async () => {
  const { access_token } = await (await exchange(await codeOf(await login()))).json();
  const init = await (await rpc(access_token, 'initialize', { protocolVersion: '2025-06-18' })).json();
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.version, '9.9.9');
  assert.equal((await post('/', { jsonrpc: '2.0', method: 'notifications/initialized' }, { Authorization: `Bearer ${access_token}` })).status, 202);
  const list = await (await rpc(access_token, 'tools/list')).json();
  const names = list.result.tools.map((t: { name: string }) => t.name);
  assert.includeMembers(names, ['tong_quan', 'danh_sach_du_an', 'chi_tiet_du_an', 'tao_du_an', 'cap_nhat_moc', 'luu_chuyen_cong_tac']);
  for (const t of list.result.tools) assert.equal(t.annotations.readOnlyHint, !/^(tao|cap_nhat|luu|sua)_/.test(t.name), t.name);
  const call = await (await rpc(access_token, 'tools/call', { name: 'tong_quan', arguments: {} })).json();
  assert.isUndefined(call.result.isError);
  assert.equal(call.result.structuredContent.hom_nay, '2026-12-24');
  const old = await seal(await keyFrom('bi-mat'), 'vao', { a: jwt('ql@cty.vn', -10) }, 3600);
  const expired = await rpc(old, 'tools/list');
  assert.equal(expired.status, 401);
  assert.include(expired.headers.get('www-authenticate')!, 'invalid_token');
  const other = await seal(await keyFrom('khoa-khac'), 'vao', { a: jwt('ql@cty.vn') }, 3600);
  assert.equal((await rpc(other, 'tools/list')).status, 401, 'token của dự án Supabase khác');
});

test('mã hoá: sai loại hoặc hết hạn thì không mở được', async () => {
  const k = await keyFrom('bi-mat'), t = await seal(k, 'ma', { x: 1 }, 60);
  assert.deepEqual(await open(k, 'ma', t), { x: 1 });
  assert.isNull(await open(k, 'vao', t));
  assert.isNull(await open(k, 'ma', t, Date.now() + 61_000));
  assert.isNull(await open(k, 'ma', 'rac'));
});

test('không đặt GANTTO_WEB thì đọc địa chỉ bản web mà Gantto Admin đã ghi', async () => {
  let asked = 0, site = '';
  const lookup = (async (url: string, init: RequestInit) => {
    if (url.endsWith('/rest/v1/rpc/claude_web')) { asked++; assert.equal((init.headers as Record<string, string>).apikey, 'sb_secret_z'); return Response.json(site); }
    return send(url, init);
  }) as typeof fetch;
  const own = handler({ url: 'https://abc.supabase.co', key: 'sb_publishable_x', secret: 'sb_secret_z', web: '', version: '9.9.9', send: lookup, api });
  const go = () => own(new Request(`${BASE}${authorizeUrl()}`));
  const none = await go();
  assert.equal(none.status, 503, 'chưa đưa bản web lên');
  assert.match(await none.text(), /Bản web/);
  site = 'https://gantto.moi.workers.dev/';
  assert.equal((await go()).status, 503, 'nhớ trong 5 phút');
  assert.equal(asked, 1);
  assert.deepEqual(await (await own(new Request(`${BASE}/version`))).json(), { version: '9.9.9', apps: ['claude', 'chatgpt'] });
});

test('lỗi bất ngờ vẫn trả JSON kèm CORS, không để hàm ném ra ngoài', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const broken = handler({ url: 'https://abc.supabase.co', key: 'sb_publishable_x', secret: 'bi-mat', web: WEB, version: '9.9.9', send, api: () => { throw new Error('hỏng'); } });
  const bearer = await seal(await keyFrom('bi-mat'), 'vao', { a: jwt('ql@cty.vn') }, 60);
  const r = await broken(new Request(BASE, { method: 'POST', headers: { Authorization: `Bearer ${bearer}` }, body: '{}' }));
  assert.deepEqual([r.status, r.headers.get('access-control-allow-origin'), (await r.json()).error], [500, '*', 'Gantto gặp lỗi. Hãy thử lại.']);
  log.mockRestore();
});
