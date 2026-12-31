// Đổi mật khẩu khi mạng rớt giữa chừng và đăng xuất lúc máy chủ treo, với máy chủ đăng nhập giả.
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
  assert.notEqual(await said(cloud.password('tam-123', 'moi-456')), '');
  assert.equal(real, 'moi-456');
  assert.match(await said(cloud.password('tam-123', 'khac-789')), /hiện tại không đúng/);
  assert.equal(await said(cloud.password('tam-123', 'moi-456')), '');
  assert.deepEqual([real, marked], ['moi-456', 1]);
  assert.equal(others, 1, 'đổi xong thì các máy khác và kết nối Claude phải thoát');
});

test('đăng xuất lúc máy chủ không trả lời: vẫn thoát sau một giây và máy không còn phiên', async () => {
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('window', {});
  const token = 'sb-thu-auth-token', disk: Record<string, unknown> = { [token]: 'phiên', removeItem: (k: string) => { delete disk[k]; } };
  vi.stubGlobal('localStorage', disk);
  vi.stubGlobal('sessionStorage', {});
  vi.doMock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { signOut: () => new Promise(() => {}) } }), FunctionsHttpError: class extends Error {}, isAuthRetryableFetchError: () => false }));
  const { cloud } = await import('./cloud');
  vi.useFakeTimers();
  try {
    const out = cloud.logout();
    await vi.advanceTimersByTimeAsync(1000);
    await out;
    assert.notProperty(disk, token);
  } finally { vi.useRealTimers(); }
});
