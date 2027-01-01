import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { afterAll, assert, beforeAll, test } from 'vitest';
import { limited } from './limit';

/** /treo không bao giờ trả lời, /nua trả lời một nửa rồi thôi. */
const server = http.createServer((q, r) => {
  if (q.url!.includes('nua')) { r.writeHead(200, { 'Content-Type': 'application/json' }); r.write('{"a":'); } else if (!q.url!.includes('treo')) r.end('1');
});
let base = '';
beforeAll(async () => { await new Promise<void>(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(() => { server.closeAllConnections(); server.close(); });
const late = <T,>(p: Promise<T>, ms = 1500) => Promise.race([p, new Promise<'treo'>(r => setTimeout(() => r('treo'), ms))]);

test('kết nối treo thì báo mất kết nối, kể cả khi mới nhận được một nửa; việc được phép lâu thì vẫn chờ', async () => {
  const db = createClient(base, 'k', { auth: { persistSession: false }, global: { fetch: limited((...a) => fetch(...a), 200, /\/rpc\/treo_lau$/) } });
  for (const name of ['treo', 'nua']) {
    const r = await late(Promise.resolve(db.rpc(name)));
    assert.notEqual(r, 'treo', name);
    assert.isNotNull((r as { error: unknown }).error, name);
  }
  assert.equal((await db.rpc('treo')).status, 0, 'ứng dụng coi là mất mạng, giữ hàng chờ rồi gửi lại');
  assert.equal(await late(Promise.resolve(db.rpc('treo_lau')), 600), 'treo');
  assert.equal((await db.rpc('xong')).data, 1);
});

test('nơi gọi tự huỷ thì vẫn huỷ được', async () => {
  const own = new AbortController(), ask = limited(fetch, 60_000)(`${base}/treo`, { signal: own.signal }).then(() => 'xong', (e: Error) => e.name);
  own.abort();
  assert.equal(await late(ask), 'AbortError');
  assert.equal(await late(limited(fetch, 60_000)(`${base}/treo`, { signal: own.signal }).then(() => 'xong', (e: Error) => e.name)), 'AbortError');
});
