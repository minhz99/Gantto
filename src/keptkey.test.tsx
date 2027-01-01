// @vitest-environment happy-dom
// Mã Supabase toàn quyền và khoá Cloudflare lưu trên máy quản trị: chỉ lưu khi dùng được, tự dùng khi cập nhật, Supabase nói sai thì bỏ.
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { hasFullToken, saveFullToken, withFullToken } from './functions';
import { InstallError } from './install';
import { buttons, button, field, show, type } from './testui';
import { PushSetup } from './views/PushSetup';
import { Upgrade } from './views/Start';
import { WebSite } from './views/WebSite';
import { keepFresh, keptKey, saveKey } from './site';

const KEY = 'quan-ly-du-an/ma-supabase', CF = 'quan-ly-du-an/khoa-cloudflare', REF = 'abcdefghij0123456789';
const at = vi.hoisted(() => ({ status: 200, tokens: [] as string[], upgrades: 0, opened: 0, pushes: 0, published: 0 }));
vi.mock('./cloudflare', async load => ({
  ...await load<typeof import('./cloudflare')>(), cloudflare: () => async () => [], accountsOf: async () => [{ id: 'a', name: 'A' }], publish: async () => { at.published++; }, domainOf: async () => '',
}));
vi.mock('@tauri-apps/plugin-http', () => ({ fetch: null }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), DESKTOP: true, CLOUD: { target: 'app', url: 'https://abcdefghij0123456789.supabase.co', key: 'sb_publishable_thu_nghiem' } }));
vi.mock('./secret', () => ({ seal: async (t: string) => `kin:${btoa(t.trim())}`, unseal: async (t: string) => atob(t.slice(4)) }));
vi.mock('./external', async load => ({
  ...await load<typeof import('./external')>(),
  caller: async (token: string) => async () => { at.tokens.push(token.trim()); if (at.status !== 200) throw new InstallError(at.status, 'hỏng'); return []; },
}));
vi.mock('./cloud', () => ({ schemaVersion: async () => '1_cu', upgradeDatabase: async () => 0 }));
vi.mock('./install', async load => ({
  ...await load<typeof import('./install')>(),
  sources: async () => ({ accounts: "const VERSION = '2';", push: 'p', migrations: [{ name: '2_moi', sql: '' }], signatures: {} }),
  upgrade: async (call: () => Promise<unknown>) => { await call(); at.upgrades++; return 1; },
  setUpPush: async (call: () => Promise<unknown>) => { await call(); at.pushes++; },
}));
vi.mock('./store', async load => ({ ...await load<typeof import('./store')>(), enter: async () => { at.opened++; }, backend: Promise.resolve({ me: async () => ({ user: null, upgrade: false }), setSiteAddress: async () => {} }) }));
beforeEach(() => { localStorage.clear(); Object.assign(at, { status: 200, tokens: [], upgrades: 0, opened: 0, pushes: 0, published: 0 }); });
afterEach(() => vi.unstubAllGlobals());
/** Chờ tới khi đúng: lần đầu nạp module có thể lâu. */
async function until(ok: () => unknown) {
  for (let i = 0; i < 150 && !ok(); i++) await act(() => new Promise(r => setTimeout(r, 20)));
  assert.isOk(ok());
}
const fail = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);

test('chỉ lưu mã đã thử được, và không lưu dạng đọc được', async () => {
  assert.match(await fail(saveFullToken('linh tinh')), /sbp_/);
  for (const [status, why] of [[403, /toàn quyền/], [0, /hỏng/]] as const) {
    at.status = status;
    assert.match(await fail(saveFullToken('sbp_mot')), why);
    assert.isFalse(hasFullToken());
  }
  at.status = 200;
  await saveFullToken(' sbp_mot ');
  assert.isTrue(hasFullToken());
  assert.notInclude(localStorage.getItem(KEY), 'sbp_mot');
});

test('mã của công ty khác và mã quyền hẹp không tính là mã toàn quyền', () => {
  for (const v of [{ ref: 'x'.repeat(20), sealed: 'a', full: true }, { ref: REF, sealed: 'a' }]) { localStorage.setItem(KEY, JSON.stringify(v)); assert.isFalse(hasFullToken()); }
});

test('Supabase nói mã sai thì bỏ mã, lỗi khác thì giữ', async () => {
  await saveFullToken('sbp_mot');
  at.status = 500;
  await fail(withFullToken(call => call('GET', '/')));
  assert.isTrue(hasFullToken());
  at.status = 401;
  assert.match(await fail(withFullToken(call => call('GET', '/'))), /Dán mã mới/);
  assert.isFalse(hasFullToken());
});

test('nâng cấp database cần mã: có mã đã lưu thì tự chạy, mã hỏng thì hiện ô dán', async () => {
  await saveFullToken('sbp_mot');
  show(<Upgrade />);
  await until(() => at.opened);
  assert.deepEqual([at.upgrades, at.opened, at.tokens.at(-1)], [1, 1, 'sbp_mot']);

  document.body.replaceChildren();
  at.status = 401;
  show(<Upgrade />);
  await until(() => document.querySelector('[role=alert]'));
  assert.match(document.querySelector('[role=alert]')!.textContent, /Dán mã mới/);
  assert.exists(field('Dán mã vào đây'));
  assert.notInclude(buttons(), 'Nâng cấp bằng mã đã lưu');
});

test('không có mã đã lưu thì vẫn phải dán', async () => {
  show(<Upgrade />);
  await until(() => buttons().includes('Nâng cấp'));
  assert.deepEqual([at.upgrades, buttons().includes('Nâng cấp')], [0, true]);
});

test('thông báo đẩy: có mã đã lưu thì bấm là bật, không hỏi mã', async () => {
  await saveFullToken('sbp_mot');
  const row = { fn: 'push' as const, have: '', want: '1', ready: false };
  show(<PushSetup site row={row} lost={false} reload={async () => [{ ...row, have: '1', ready: true }]} />);
  await act(async () => { button('Bật thông báo đẩy').click(); });
  await until(() => at.pushes);
  assert.equal(at.pushes, 1);
});

const press = (name: string) => act(async () => { button(name).click(); });
const page = async () => { vi.stubGlobal('fetch', async () => Response.json({ version: '999.0.0', ready: true })); show(<WebSite />); await until(() => buttons().includes('Lưu mã Supabase')); };

test('màn hình: lưu cả hai mã thì tự cập nhật toàn bộ, xoá được từng mã', async () => {
  await page();
  assert.include(document.body.textContent, 'Chưa đủ mã');
  await press('Lưu mã Supabase');
  assert.include(document.body.textContent, 'Never');
  type(field('Dán mã vào đây'), 'sbp_mot');
  await press('Lưu');
  await until(() => hasFullToken() && buttons().includes('Xoá mã Supabase'));
  await press('Lưu khoá Cloudflare');
  type(field('Dán khoá Cloudflare vào đây'), 'khoa-cf');
  await press('Lưu');
  await until(() => buttons().includes('Xoá khoá Cloudflare'));
  assert.include(document.body.textContent, 'Chưa có bản web');
  assert.equal(await keptKey(), 'khoa-cf');
  assert.notInclude(localStorage.getItem(CF), 'khoa-cf');
  assert.include(buttons(), 'Dùng khoá đã lưu');
  await press('Xoá khoá Cloudflare');
  await press('Xoá khỏi máy');
  assert.deepEqual([localStorage.getItem(CF), hasFullToken()], [null, true]);
});

test('khoá Cloudflare: đúng tài khoản đang đặt trang mới lưu, lưu xong bản web cũ lên bản mới', async () => {
  const site = (account: string) => localStorage.setItem('quan-ly-du-an/ban-web', JSON.stringify({ ref: REF, account, script: 'gantto', subdomain: 'cu', name: 'Gantto', domain: '', version: '0.0.1' }));
  site('khac');
  assert.match(await fail(saveKey('khoa-cf')), /tài khoản Cloudflare khác/);
  assert.isNull(localStorage.getItem(CF));
  site('a');
  await saveKey('khoa-cf');
  vi.stubGlobal('fetch', async () => Response.json([]));
  await keepFresh();
  assert.equal(at.published, 1);
  assert.notEqual(JSON.parse(localStorage.getItem('quan-ly-du-an/ban-web')!).version, '0.0.1');
});
