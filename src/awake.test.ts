import { createClient } from '@supabase/supabase-js';
import { assert, test } from 'vitest';
import { beat, isAsleep, patient } from './awake';

const URL = 'https://abcdefghijklmnopqrst.supabase.co';
const box = (m = new Map<string, string>()) => ({ m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });

test('Supabase tạm dừng thì không mất phiên đăng nhập đã hết hạn, và nhận ra nguyên nhân', async () => {
  const TOKEN = 'sb-abcdefghijklmnopqrst-auth-token', b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const old = JSON.stringify({ access_token: `${b64({ alg: 'HS256' })}.${b64({ exp: 1, sub: 'u' })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 1, user: { id: 'u' } });
  const after = async (wrap: (f: typeof fetch) => typeof fetch) => {
    const store = box(new Map([[TOKEN, old]]));
    const db = createClient(URL, 'k', { auth: { storage: store, detectSessionInUrl: false, autoRefreshToken: false }, global: { fetch: wrap(async () => new Response('{"message":"paused"}', { status: 540 })) } });
    await db.auth.getSession();
    return store.m.get(TOKEN);
  };
  assert.isUndefined(await after(f => f), 'không đổi mã thì thư viện xoá phiên');
  assert.equal(await after(patient), old);
  assert.isTrue(await isAsleep(URL, false));
  await patient(async () => new Response('1'))(URL);
  assert.isFalse(await isAsleep(URL, false), 'đã bật lại');
}, 60_000);

test('trình duyệt không cho ghi nhớ thì vẫn mỗi ngày một lần, không phải mỗi lượt hỏi', async () => {
  const no = () => { throw new Error('QuotaExceededError'); };
  for (const [store, day] of [[{ getItem: () => null, setItem: no }, '2027-03-01'], [{ getItem: no, setItem: no }, '2027-03-02']] as const) {
    let n = 0;
    await beat(URL, day, async () => { throw new Error('mất mạng'); }, store).catch(() => {});
    for (let i = 0; i < 600; i++) await beat(URL, day, async () => { n++; }, store).catch(() => {});
    assert.equal(n, 1);
  }
});

test('mỗi ngày ghi một lần, hỏng thì lần sau ghi lại, đổi công ty thì ghi cho công ty mới', async () => {
  const store = box();
  let n = 0;
  const write = async () => { n++; };
  await beat(URL, '2027-02-05', async () => { throw new Error('mất mạng'); }, store).catch(() => {});
  for (const day of ['2027-02-05', '2027-02-05', '2027-02-06']) await beat(URL, day, write, store);
  assert.equal(n, 2);
  await beat('https://bbbbbbbbbbbbbbbbbbbb.supabase.co', '2027-02-06', write, store);
  assert.equal(n, 3);
});
