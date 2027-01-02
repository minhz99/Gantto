// Đổi mật khẩu khi mạng rớt giữa chừng, với máy chủ đăng nhập giả.
import { afterEach, assert, test, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock('@supabase/supabase-js'); vi.resetModules(); });

test('mật khẩu đã đổi nhưng bước ghi nhận bị rớt mạng: bấm lại với đúng mật khẩu mới là xong', async () => {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  let real = 'tam-123', drop = true, marked = 0;
  const auth = {
    getSession: async () => ({ data: { session: { user: { id: 'u', email: 'a@vi-du.test' } } }, error: null }),
    signInWithPassword: async ({ password }: { password: string }) => ({ error: password === real ? null : { status: 400 } }),
    updateUser: async ({ password }: { password: string }) => { if (password === real) return { error: { code: 'same_password' } }; real = password; return { error: null }; },
    signOut: async ({ scope }: { scope: string }) => { if (scope === 'others') others++; return { error: null }; },
  };
  let others = 0;
  const rpc = async (name: string) => {
    if (name === 'password_changed' && drop) { drop = false; return { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }; }
    if (name === 'password_changed') marked++;
    return { data: null, error: null, status: 200 };
  };
  vi.doMock('@supabase/supabase-js', () => ({ createClient: () => ({ auth, rpc }), FunctionsHttpError: class extends Error {}, isAuthRetryableFetchError: () => false }));
  const { cloud } = await import('./cloud'), said = (p: Promise<void>) => p.then(() => '', (e: Error) => e.message);
  assert.match(await said(cloud.password('tam-123', 'moi-456')), /^Đã đổi mật khẩu, .* với đúng mật khẩu mới/);
  assert.equal(real, 'moi-456');
  assert.match(await said(cloud.password('tam-123', 'khac-789')), /hiện tại không đúng/);
  assert.equal(await said(cloud.password('tam-123', 'moi-456')), '');
  assert.deepEqual([real, marked], ['moi-456', 1]);
  assert.equal(others, 1, 'đổi xong thì các máy khác và kết nối Claude phải thoát');
});

/** Máy chủ đăng nhập giả: mật khẩu, số điện thoại đang nối, và câu trả lời hỏng cho từng việc. */
async function company(at: { real: string; phones: number; signIn?: object; update?: object }) {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const auth = {
    getSession: async () => ({ data: { session: { user: { id: 'u', email: 'a@vi-du.test' } } }, error: null }),
    signInWithPassword: async ({ password }: { password: string }) => ({ error: at.signIn ?? (password === at.real ? null : { status: 400 }) }),
    updateUser: async ({ password }: { password: string }) => { if (at.update) return { error: at.update }; at.real = password; return { error: null }; },
    signOut: async () => ({ error: null }),
  };
  const rpc = async (name: string) => {
    if (name === 'drop_phones') at.phones = 0;
    return { data: name === 'my_phones' ? Array(at.phones).fill({}) : null, error: null, status: 200 };
  };
  vi.doMock('@supabase/supabase-js', () => ({ createClient: () => ({ auth, rpc }), FunctionsHttpError: class extends Error {}, isAuthRetryableFetchError: (e: { net?: boolean }) => !!e.net }));
  const { cloud } = await import('./cloud');
  return { cloud, said: (p: Promise<void>) => p.then(() => 'xong', (e: Error) => e.message) };
}
const SLOW = 'Thử quá nhiều lần. Đợi vài phút rồi thử lại.', DROPPED = ' Các điện thoại đã nối đều bị gỡ, cần nối lại.';

test('hỏi lại mật khẩu: thử quá nhiều lần hoặc mất mạng thì nói đúng việc đó, không bảo sai mật khẩu', async () => {
  const at: Parameters<typeof company>[0] = { real: 'cu-12345', phones: 0 }, { cloud, said } = await company(at);
  const ask = async (signIn?: object) => { at.signIn = signIn; return [await said(cloud.check('cu-12345')), await said(cloud.login('a@vi-du.test', 'cu-12345'))]; };
  assert.deepEqual(await ask({ status: 429 }), [SLOW, SLOW]);
  assert.deepEqual(await ask({ status: 400 }), ['Mật khẩu hiện tại không đúng.', 'Email hoặc mật khẩu không đúng.']);
  assert.equal((await ask({ net: true }))[0], 'Không kết nối được Supabase.');
  assert.deepEqual(await ask({ name: 'AuthUnknownError' }), ['Không kết nối được Supabase.', 'Không kết nối được Supabase.'], 'tường lửa trả về một trang web');
});

test('đổi mật khẩu không thành: trùng mật khẩu cũ thì điện thoại còn nguyên, hỏng sau khi đã gỡ thì có nói', async () => {
  const at: Parameters<typeof company>[0] = { real: 'cu-12345', phones: 2 }, { cloud, said } = await company(at);
  assert.equal(await said(cloud.password('cu-12345', 'cu-12345')), 'Mật khẩu mới phải khác mật khẩu cũ.');
  assert.equal(at.phones, 2);
  at.update = { net: true };
  assert.equal(await said(cloud.password('cu-12345', 'moi-6789')), `Không kết nối được Supabase.${DROPPED}`);
  at.update = { status: 422, code: 'weak_password' };
  assert.equal(await said(cloud.password('cu-12345', 'moi-6789')), 'Mật khẩu mới quá yếu.', 'không còn điện thoại nào thì không nhắc');
  at.update = undefined;
  assert.deepEqual([await said(cloud.password('cu-12345', 'moi-6789')), at.real], ['xong', 'moi-6789']);
});

test('nghe báo đổi quyền: so với tài khoản màn hình đang theo, kể cả khi quyền đổi tiếp trong lúc đang tải dữ liệu', async () => {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  for (const k of ['addEventListener', 'removeEventListener']) vi.stubGlobal(k, () => {});
  vi.stubGlobal('document', { hidden: false, addEventListener: () => {}, removeEventListener: () => {}, documentElement: { dataset: {}, style: {} } });
  let role = 'dieuphoi', told = 0, reads = 0, broken = false, joined = (_: string) => {};
  const heard = new Map<string, () => void>(), channel = { on: (_: string, { event }: { event: string }, f: () => void) => { heard.set(event, f); return channel; }, subscribe: (f: typeof joined) => { joined = f; return channel; } };
  const row = async () => (reads++, broken ? { data: null, error: { message: 'mất mạng' }, status: 0 } : { data: { id: 'u', username: 'a', name: 'A', role, person: '', active: true, must_change: false }, error: null, status: 200 });
  vi.doMock('@supabase/supabase-js', () => ({ FunctionsHttpError: class extends Error {}, isAuthRetryableFetchError: () => false, createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } }, error: null }) }, realtime: { setAuth: async () => {} }, channel: () => channel, removeChannel: async () => {},
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: row }) }) }), rpc: async (name: string) => ({ data: name === 'schema_version' ? __SCHEMA__ : 'dieuphoi', error: null, status: 200 }),
  }) }));
  const { cloud } = await import('./cloud'), { user } = await cloud.me(), rest = () => new Promise(r => setTimeout(r, 5));
  const listen = () => cloud.listen({ version: () => {}, account: () => { told++; }, files: () => {}, down: () => {} }, user!);
  let stop = listen();
  await rest();
  joined('SUBSCRIBED');
  await rest();
  heard.get('accounts')!();
  await rest();
  assert.equal(told, 0, 'không đổi gì, hoặc tài khoản khác đổi');
  role = 'nhanvien';
  heard.get('accounts')!();
  await rest();
  assert.equal(told, 1, 'đổi trong lúc đang nghe');
  stop();
  stop = listen();
  await rest();
  joined('CHANNEL_ERROR');
  await rest();
  assert.equal(told, 1, 'chưa vào được kênh');
  joined('SUBSCRIBED');
  await rest();
  assert.equal(told, 2, 'đã đổi từ trước khi vào được kênh, màn hình còn theo quyền cũ');
  joined('SUBSCRIBED');
  await rest();
  assert.equal(told, 3, 'rớt mạng rồi vào lại kênh thì hỏi lại');
  broken = true;
  joined('SUBSCRIBED');
  await rest();
  broken = false;
  assert.equal(told, 3, 'hỏi không được');
  heard.get('db')!();
  await rest();
  assert.equal(told, 4, 'nhịp hỏi kế tiếp hỏi lại tài khoản');
  const was = reads;
  heard.get('db')!();
  await rest();
  assert.equal(reads, was, 'hỏi được rồi thì thôi');
  stop();
  stop = listen();
  await rest();
  joined('SUBSCRIBED');
  stop();
  await rest();
  assert.equal(told, 4, 'ngừng nghe thì thôi');
});
