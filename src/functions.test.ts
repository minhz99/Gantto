import fs from 'node:fs';
import { assert, test } from 'vitest';
import { isOld, look, mayKeep, older, send, versionIn } from './functions';
import { apiCall, InstallError, type Call } from './install';

const REF = 'abcdefghijklmnopqrst', src = { migrations: [], accounts: 'a', mcp: 'm', push: 'p' };
/** Supabase giả: `can` là những đường dẫn mã này gọi được. */
function api(can: (path: string) => number) {
  const asked: string[] = [];
  const call: Call = apiCall('sbp_fc1', (async (u: string, i: RequestInit) => { const { pathname, search } = new URL(u); asked.push(`${i.method} ${pathname}${search}`); const s = can(pathname); return new Response(s === 200 ? '{}' : '{"message":"x"}', { status: s }); }) as typeof fetch);
  return { call, asked };
}

test('chỉ thay bản cũ hơn, không bao giờ thay bản mới bằng bản cũ', () => {
  assert.deepEqual([['', '2'], ['1.8.9', '1.8.10'], ['1.8.17', '1.8.17'], ['1.9.0', '1.8.17'], ['2', '2'], ['1', '2']].map(([a, b]) => older(a, b)), [true, true, false, false, false, true]);
  const row = { have: '', want: '1.8.17', ready: true };
  assert.isTrue(isOld({ ...row, fn: 'mcp' }), 'chưa cài thì cài được luôn');
  assert.isFalse(isOld({ ...row, fn: 'push', ready: false }), 'bật thông báo đẩy lần đầu cần mã toàn quyền');
});

test('hỏi từng hàm đang chạy bản nào, hàm accounts bản cũ chưa biết tự khai', async () => {
  const want = { accounts: '2', mcp: '1.8.18', push: '1.8.18' };
  const rows = await look('https://x.supabase.co', want, (async (u: string) => (u.endsWith('/accounts') ? Response.json({ error: 'Yêu cầu không hợp lệ.' }, { status: 405 }) : Response.json(u.includes('push') ? { version: '1.8.17', ready: true } : { version: '1.8.18' }))) as typeof fetch);
  assert.deepEqual(rows.filter(isOld).map(r => r.fn), ['accounts', 'push']);
  for (const status of [429, 500, 503, 540]) assert.isNull(await look('https://x.supabase.co', want, (async () => new Response('{}', { status })) as unknown as typeof fetch).catch(() => null), `Supabase trả ${status} thì chưa biết hàm bản nào, không được đưa lên`);
  assert.equal(await look('https://x.supabase.co', want, (async () => { throw new Error(); }) as unknown as typeof fetch).then(() => '', (e: Error) => e.message), 'Không kết nối được Supabase.');
});

test('đưa hàm lên chỉ gọi đúng một đường dẫn, mã thiếu quyền thì nói rõ phải chọn gì', async () => {
  const ok = api(() => 200);
  await send(ok.call, REF, src, ['accounts', 'push']);
  assert.deepEqual(ok.asked, ['accounts', 'push'].map(f => `POST /v1/projects/${REF}/functions/deploy?slug=${f}`));
  for (const status of [403, 404]) {
    const no = api(() => status), e = await send(no.call, REF, src, ['accounts', 'mcp']).then(() => null, (x: InstallError) => x);
    assert.deepEqual([e?.status, no.asked.length], [status, 1], 'hỏng thì dừng');
    assert.match(e!.message, /Edge Functions chọn Read and write/);
  }
  assert.match((await send(api(() => 401).call, REF, src, ['mcp']).then(() => null, (x: InstallError) => x))!.message, /hết hạn/);
});

test('chỉ giữ mã quyền hẹp', async () => {
  const keep = (token: string, status: number, open = '') => mayKeep(api(p => (open && p.endsWith(open) ? 200 : status)).call, REF, token);
  assert.isTrue(await keep(' sbp_fc123', 403));
  for (const open of ['/config/auth', '/api-keys', '/secrets', '/database/query']) assert.isFalse(await keep('sbp_fc123', 403, open), `mã có thêm quyền ở ${open}`);
  for (const status of [0, 500]) assert.isNull(await keep('sbp_fc123', status), 'mất mạng hay máy chủ bận thì chưa kết luận được');
  assert.isFalse(await keep('sbp_fc123', 500, '/secrets'), 'đã thấy thừa quyền thì không cần hỏi thêm');
  assert.isFalse(await keep('sbp_123', 403), 'mã toàn quyền kiểu cũ');
  const old = api(() => 200);
  await mayKeep(old.call, REF, 'sbp_123');
  assert.lengthOf(old.asked, 0);
});

test('hàm accounts khai đúng số bản', () => {
  assert.match(versionIn(fs.readFileSync(new URL('../supabase/functions/accounts/index.ts', import.meta.url), 'utf8')), /^\d+$/);
});
