// Service worker của bản web: được đăng ký dù trang đã tải xong, và giữ đủ file trước khi thay bản cũ.
import fs from 'node:fs';
import { afterEach, assert, test, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

test('đăng ký ngay khi trang đã tải xong, chưa xong thì chờ', async () => {
  vi.stubGlobal('addEventListener', () => {}); // store.ts nghe sự kiện ngay lúc nạp
  const { startWorker } = await import('./notify');
  for (const readyState of ['complete', 'interactive']) {
    const register = vi.fn(async () => ({})), wait = vi.fn();
    vi.stubGlobal('navigator', { serviceWorker: { register } });
    vi.stubGlobal('location', { protocol: 'https:' });
    vi.stubGlobal('document', { readyState });
    vi.stubGlobal('addEventListener', wait);
    startWorker();
    assert.lengthOf(register.mock.calls, readyState === 'complete' ? 1 : 0, readyState);
    if (readyState !== 'complete') { wait.mock.calls[0][1](); assert.lengthOf(register.mock.calls, 1); }
  }
});

test('bản mới giữ đủ trang và file rồi mới được thay bản cũ', async () => {
  const code = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8').replace('__VERSION__', '2').replace('__FILES__', './assets/a.js ./assets/b.css');
  const on: Record<string, (e: { waitUntil(p: Promise<unknown>): void }) => void> = {}, did: string[] = [];
  const self = { registration: { scope: 'https://web.test/' }, addEventListener: (k: string, f: (typeof on)[string]) => { on[k] = f; }, skipWaiting: async () => { did.push('thay'); } };
  let fail = false;
  const caches = { open: async (name: string) => ({ addAll: async (list: (string | Request)[]) => { if (fail) throw new Error('mất mạng'); did.push(name, ...list.map(x => (typeof x === 'string' ? x : x.url))); } }) };
  new Function('self', 'caches', 'location', code)(self, caches, { origin: 'https://web.test' });
  const install = () => new Promise<unknown>((ok, no) => on.install({ waitUntil: p => void p.then(ok, no) }));
  await install();
  assert.deepEqual(did, ['gantto-2', 'https://web.test/', 'https://web.test/assets/a.js', 'https://web.test/assets/b.css', 'thay']);
  did.length = 0; fail = true;
  assert.equal(await install().then(() => '', (e: Error) => e.message), 'mất mạng');
  assert.lengthOf(did, 0, 'chưa giữ đủ thì bản cũ ở lại');
});
