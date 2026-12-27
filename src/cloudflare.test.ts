// Đưa bản web lên một Cloudflare giả, giữ đúng thứ tự gọi và dạng dữ liệu trong tài liệu của họ.
import { assert, test } from 'vitest';
import { accountsOf, claimSubdomain, cloudflare, CloudflareError, headersFor, pageFor, pickScript, publish, subdomainOf, takeDown, type WebFile } from './cloudflare';
import { linkOf } from './connection';

const link = { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_abcdefghijk_123' };
const place = { account: 'tk', script: 'gantto', subdomain: 'cong-ty-a' };
const files: WebFile[] = [
  { path: '/index.html', data: btoa('<html><head><title>Gantto</title></head><body></body></html>') },
  { path: '/assets/a.js', data: btoa('1') }, { path: '/icon.png', data: btoa('png') },
];
const text = (f?: WebFile) => new TextDecoder().decode(Uint8Array.from(atob(f!.data), c => c.charCodeAt(0)));
const said = (p: Promise<unknown>) => p.then(() => null, (e: CloudflareError) => e);

function fake(over: Record<string, (body: any) => [number, object]> = {}) {
  const calls: string[] = [], got: Record<string, any> = {};
  const send = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.cloudflare.com/client/v4', ''), what = `${init.method} ${path}`;
    const body = init.body instanceof FormData ? init.body : init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push(what);
    got[what] = { body, auth: (init.headers as Record<string, string>).Authorization };
    const [status, data] = over[what]?.(body) ?? [200, { success: true, result: what.endsWith('assets-upload-session') ? { jwt: 'phien', buckets: Object.values(body.manifest as Record<string, { hash: string }>).map(x => [x.hash]) }
      : what.includes('/assets/upload') ? { jwt: calls.filter(c => c.includes('/assets/upload')).length === Object.keys(got['POST /accounts/tk/workers/scripts/gantto/assets-upload-session'].body.manifest).length ? 'xong' : null } : {} }];
    return new Response(JSON.stringify(data), { status });
  }) as typeof fetch;
  const waits: number[] = [];
  return { calls, got, waits, cf: cloudflare(' khoa ', send, async ms => { waits.push(ms); }) };
}

test('đưa lên: gửi đủ file bằng khoá của lượt gửi, rồi mới thay trang và bật địa chỉ', async () => {
  const f = fake();
  await publish(f.cf, place, link, 'Công ty A', files);
  const at = '/accounts/tk/workers/scripts/gantto', up = 'POST /accounts/tk/workers/assets/upload?base64=true';
  assert.deepEqual([f.calls[0], ...f.calls.slice(-3)], [`POST ${at}/assets-upload-session`, `PUT ${at}`, `POST ${at}/subdomain`, `PATCH ${at}/script-settings`]);
  assert.equal(f.calls.filter(c => c === up).length, 4, 'ba file và manifest');
  assert.equal(f.got[up].auth, 'Bearer phien');
  assert.equal(f.got[`PUT ${at}`].auth, 'Bearer khoa');
  const { manifest } = f.got[`POST ${at}/assets-upload-session`].body;
  assert.deepEqual(manifest['/assets/a.js'].size, 1);
  for (const x of Object.values<{ hash: string }>(manifest)) assert.match(x.hash, /^[0-9a-f]{32}$/);
  const metadata = JSON.parse(await f.got[`PUT ${at}`].body.get('metadata').text());
  assert.equal(metadata.assets.jwt, 'xong');
  assert.notProperty(metadata, 'main_module', 'không có mã chạy trên máy chủ');
  assert.deepEqual(f.got[`PATCH ${at}/script-settings`].body, { tags: ['gantto-abcdefghijklmnopqrst'] });
});

test('không có file nào mới thì dùng luôn mã của lượt gửi', async () => {
  const at = '/accounts/tk/workers/scripts/gantto', f = fake({ [`POST ${at}/assets-upload-session`]: () => [200, { success: true, result: { jwt: 'du-roi', buckets: [] } }] });
  await publish(f.cf, place, link, 'Công ty A', files);
  assert.isFalse(f.calls.some(c => c.includes('/assets/upload')));
  assert.equal(JSON.parse(await f.got[`PUT ${at}`].body.get('metadata').text()).assets.jwt, 'du-roi');
});

test('gửi file hỏng thì không động tới trang đang chạy', async () => {
  const f = fake({ 'POST /accounts/tk/workers/assets/upload?base64=true': () => [400, { success: false, errors: [{ code: 1, message: 'hỏng' }] }] });
  assert.match((await said(publish(f.cf, place, link, 'A', files)))!.message, /hỏng/);
  assert.isFalse(f.calls.some(c => c.startsWith('PUT')));
});

test('không ghi đè trang khác tên gantto, nhận lại đúng trang của công ty', async () => {
  const list = (result: object[]) => fake({ 'GET /accounts/tk/workers/scripts': () => [200, { success: true, result }] }).cf;
  assert.equal(await pickScript(list([]), 'tk', link), 'gantto');
  assert.equal(await pickScript(list([{ id: 'gantto', tags: [] }]), 'tk', link), 'gantto-abcdefghijklmnopqrst');
  assert.equal(await pickScript(list([{ id: 'gantto', tags: null }, { id: 'ten-rieng', tags: ['gantto-abcdefghijklmnopqrst'] }]), 'tk', link), 'ten-rieng');
});

test('lỗi: nói rõ khoá sai, thử lại khi mạng hỏng, tài khoản chưa có tên hoặc chưa xác nhận email', async () => {
  const fail = (what: string, status: number, code: number) => fake({ [what]: () => [status, { success: false, errors: [{ code, message: 'x' }] }] });
  const wrong = await said(accountsOf(fail('GET /accounts?per_page=50', 403, 9109).cf));
  assert.isTrue(wrong!.denied);
  assert.match(wrong!.message, /Khoá Cloudflare không đúng/);
  assert.isTrue((await said(accountsOf(fake({ 'GET /accounts?per_page=50': () => [200, { success: true, result: [] }] }).cf)))!.denied, 'khoá không thấy tài khoản nào');
  const busy = fail('GET /accounts?per_page=50', 503, 1);
  assert.isFalse((await said(accountsOf(busy.cf)))!.denied);
  assert.deepEqual(busy.waits, [2000, 4000, 8000]);
  assert.equal(await subdomainOf(fail('GET /accounts/tk/workers/subdomain', 404, 10007).cf, 'tk'), '');
  assert.match((await said(claimSubdomain(fail('PUT /accounts/tk/workers/subdomain', 409, 10031).cf, 'tk', 'a')))!.message, /đã có người dùng/);
  assert.match((await said(claimSubdomain(fail('PUT /accounts/tk/workers/subdomain', 403, 10034).cf, 'tk', 'a')))!.message, /chưa xác nhận email/);
  const f = fake();
  await takeDown(f.cf, place);
  assert.deepEqual(f.calls, ['DELETE /accounts/tk/workers/scripts/gantto?force=true']);
});

test('trang: điền đúng công ty, tên công ty không chèn được mã, chỉ nối tới Supabase của công ty', () => {
  const name = 'A & "B" <script>$&', out = pageFor(files, link, name), html = text(out.find(f => f.path === '/index.html'));
  assert.deepEqual(linkOf(/name="cong-ty" content="([^"]+)"/.exec(html)![1]), link);
  assert.notInclude(html, '<script>');
  assert.equal(html.match(/<title>/g)!.length, 1);
  assert.equal(JSON.parse(text(out.find(f => f.path === '/manifest.webmanifest'))).name, name);
  assert.lengthOf(out, files.length + 1);
  const headers = headersFor(link);
  assert.include(headers, `worker-src 'self'; connect-src 'self' ${link.url} wss://abcdefghijklmnopqrst.supabase.co;`);
  for (const x of ["default-src 'none'", "script-src 'self';", "frame-ancestors 'none'", 'noindex']) assert.include(headers, x);
  assert.notInclude(headers, 'unsafe');
  for (const line of headers.split('\n')) assert.isBelow(line.length, 2000, 'giới hạn một dòng của Cloudflare');
});
