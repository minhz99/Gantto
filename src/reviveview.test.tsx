// @vitest-environment happy-dom
// Dựng lại công ty từ file: người chưa tạo được tài khoản thì thử lại được, không đụng tới người đã xong và dữ liệu đang có.
import { act } from 'react';
import { afterEach, assert, test, vi } from 'vitest';
import type { Restored } from './backup';
import { inviteAgain } from './revive';
import { button, buttons, click, field, show, type } from './testui';
import { NewCompany } from './views/NewCompany';

const LINK = { url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_x' };
vi.mock('./external', async load => ({ ...await load<typeof import('./external')>(), caller: async () => async () => ({}) }));
vi.mock('./install', async load => ({ ...await load<typeof import('./install')>(), projects: async () => [], organizations: async () => [], sources: async () => ({}), setUp: async () => LINK }));
afterEach(() => vi.unstubAllGlobals());

const person = (username: string, role: 'admin' | 'nhanvien' = 'nhanvien') => ({ username, name: username.split('@')[0], role, person: '' });
const EMPTY = { people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };
const from: Restored = { db: { version: 2, ...EMPTY }, key: null, staff: [person('sep@vi-du.vn', 'admin'), person('an@vi-du.vn'), person('binh@vi-du.vn'), person('chi@vi-du.vn')] };

/** `down` trả lời thay cho hàm accounts khi đang hỏng. */
function server(down: (username: string) => Response | null) {
  const made = new Map<string, string>(), asked: string[] = [];
  let n = 0;
  const send = (async (url: string, init: { body?: string }) => {
    const path = url.replace(LINK.url, ''), body = JSON.parse(init.body ?? '{}');
    if (path.startsWith('/auth/v1/token')) return Response.json({ access_token: 't' });
    if (path.startsWith('/rest/v1/accounts')) return Response.json([...made].map(([username, id]) => ({ id, username, role: 'nhanvien' })));
    asked.push(path.split('/').at(-1)! + (body.username ? ` ${body.username}` : body.reset ? ` ${body.reset}` : ''));
    if (path.endsWith('/rpc/pull')) return Response.json({ rows: EMPTY });
    const bad = body.username && down(body.username);
    if (bad) return bad;
    if (body.username) made.set(body.username, `id-${body.username}`);
    return Response.json({ password: `tam-${++n}` });
  }) as unknown as typeof fetch;
  return { send, asked, made };
}
const next = () => act(async () => { document.querySelector('form')!.requestSubmit(); });
const cells = () => [...document.querySelectorAll('tbody tr')].map(r => [...r.querySelectorAll('td')].slice(1, 3).map(c => c.textContent));

test('người chưa tạo được có nút Thử lại, mật khẩu tạm đã cấp cho người khác giữ nguyên', async () => {
  let broken = true;
  const s = server(u => (broken && u !== 'an@vi-du.vn' ? Response.json({ error: 'Không tạo được tài khoản.' }, { status: 422 }) : null));
  vi.stubGlobal('fetch', s.send);
  show(<NewCompany from={from} onBack={() => {}} onDone={() => {}} />);
  click(button('Tôi đã có tài khoản, tiếp tục'));
  type(field('Dán mã vào đây'), 'sbp_mot');
  await next();
  for (const [name, value] of [['Tên công ty', 'A'], ['Mật khẩu, ít nhất', 'matkhau123'], ['Nhập lại mật khẩu', 'matkhau123']]) type(field(name), value);
  await next();
  await vi.waitFor(() => assert.lengthOf(cells(), 3));
  assert.deepEqual(cells(), [['an@vi-du.vn', 'tam-1'], ['binh@vi-du.vn', 'Không tạo được tài khoản.'], ['chi@vi-du.vn', 'Không tạo được tài khoản.']]);
  broken = false;
  s.asked.length = 0;
  await act(async () => { button('Thử lại').click(); });
  await vi.waitFor(() => assert.notInclude(buttons(), 'Đang thử lại'));
  assert.deepEqual(cells(), [['an@vi-du.vn', 'tam-1'], ['binh@vi-du.vn', 'tam-2'], ['chi@vi-du.vn', 'tam-3']]);
  assert.deepEqual(s.asked, ['accounts binh@vi-du.vn', 'accounts chi@vi-du.vn'], 'không gửi lại dữ liệu, không cấp lại cho người đã xong');
  assert.notInclude(buttons(), 'Thử lại');
});

test('mất mạng: máy chủ đã tạo mà chưa trả lời thì lần thử lại cấp mật khẩu cho đúng tài khoản đó', async () => {
  let online = false;
  const s = server(() => null), wait = async () => {};
  const send = (async (url: string, init: { body?: string }) => {
    const r = await s.send(url, init);
    if (!online && s.made.size) throw new TypeError('mất mạng');
    return r;
  }) as typeof fetch;
  const admin = { email: 'sep@vi-du.vn', password: 'p' }, left = [person('binh@vi-du.vn')];
  const [lost, after] = await inviteAgain(LINK, admin, [...left, person('chi@vi-du.vn')], send, wait);
  assert.deepEqual([lost.password, [...s.made.keys()]], ['', ['binh@vi-du.vn']], 'đang mất mạng thì không chờ lần lượt hết từng người');
  assert.equal(after.error, lost.error);
  assert.match(lost.error, /Không kết nối được Supabase/);
  online = true;
  s.asked.length = 0;
  const [done] = await inviteAgain(LINK, admin, left, send, wait);
  assert.match(done.password, /^tam-/);
  assert.deepEqual([done.error, s.asked], ['', ['accounts id-binh@vi-du.vn']]);
});

test('hỏng riêng một người mà không rõ vì sao: vẫn tạo cho những người sau', async () => {
  const s = server(u => (u === 'an@vi-du.vn' ? new Response('<html>502</html>', { status: 502 }) : null)), staff = ['an', 'binh', 'chi'].map(n => person(`${n}@vi-du.vn`));
  const done = await inviteAgain(LINK, { email: 'sep@vi-du.vn', password: 'p' }, staff, s.send, async () => {});
  assert.deepEqual(done.map(x => !!x.password), [false, true, true]);
});
