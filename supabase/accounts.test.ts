// Chạy đúng mã của hàm accounts, với Supabase được giả lập.
import fs from 'node:fs';
import { assert, beforeAll, beforeEach, test, vi } from 'vitest';

const ADMIN = 'id-admin', STAFF = 'id-nv';
let calls: string[], broken: string, caller: string, pairing: unknown, had: Record<string, unknown> | null;
const client = (secret: boolean) => ({
  rpc: async (name: string, args?: object) => {
    if (name === 'my_role') return { data: caller === ADMIN ? 'admin' : 'nhanvien' };
    if (name === 'hand_over') {
      assert.isFalse(secret, 'phải hỏi bằng quyền của người gọi');
      calls.push(`mời ${(args as { heir: string }).heir}`);
      return { error: broken === name ? { message: 'Nhập lại mật khẩu rồi chuyển quyền.' } : null };
    }
    assert.isTrue(secret, 'chỉ khoá bí mật mới gọi được hàm nối điện thoại');
    calls.push(`${name} ${Object.keys(args ?? {}).join()}`);
    return broken === name ? { data: null, error: {} } : { data: pairing, error: null };
  },
  from: (table: string) => ({
    select: () => ({ eq: (by: string, id: string) => ({ maybeSingle: async () => {
      if (by === 'username') return { data: had };
      if (table === 'people') assert.isFalse(secret, 'khoá bí mật không được cấp quyền đọc bảng people');
      return { data: (table === 'people' ? ['n1'] : [ADMIN, STAFF]).includes(id) ? { id } : null };
    } }) }),
    update: (row: { must_change?: boolean; role?: string; active?: boolean }) => ({ eq: async (_: string, id: string) => { calls.push(row.role ? `sửa ${id} ${row.role} ${row.active}` : `khoá ${id} ${row.must_change}`); return { error: broken === `khoá ${calls.length}` ? {} : null }; } }),
    insert: async (row: { username: string; person: string }) => { calls.push(`ghi ${row.username} ${row.person}`); return { error: broken === 'ghi' ? {} : null }; },
  }),
  auth: {
    getUser: async (token: string) => ({ data: { user: token === 'tk' ? { id: caller } : null } }),
    admin: {
      updateUserById: async (id: string) => { calls.push(`mật khẩu ${id}`); return { error: broken === 'mật khẩu' ? {} : null }; },
      createUser: async ({ email }: { email: string }) => { calls.push(`tạo ${email}`); return { data: { user: { id: 'moi' } }, error: null }; },
      generateLink: async ({ type, email }: { type: string; email: string }) => { calls.push(`vé ${type} ${email}`); return broken === 'vé' ? { data: {}, error: {} } : { data: { properties: { hashed_token: 've' } }, error: null }; },
      deleteUser: async (id: string) => { calls.push(`xoá ${id}`); },
    },
  },
});
vi.mock('npm:@supabase/supabase-js@2.121.0', () => ({ createClient: (_: string, key: string) => client(key === 'bi-mat') }));

let serve: (r: Request) => Promise<Response>;
beforeAll(async () => {
  vi.stubGlobal('Deno', {
    env: { get: (k: string) => (k === 'SUPABASE_URL' ? 'https://x' : JSON.stringify({ default: k === 'SUPABASE_SECRET_KEYS' ? 'bi-mat' : 'cong-khai' })) },
    serve: (f: typeof serve) => { serve = f; },
  });
  const file = './functions/accounts/index.ts';
  await import(/* @vite-ignore */ file);
});
let said: string[] = [];
beforeEach(() => { said = []; vi.spyOn(console, 'error').mockImplementation((...a) => { said.push(a.join(' ')); }); calls = []; broken = ''; caller = ADMIN; had = null; });
async function ask(body: object) {
  const r = await serve(new Request('https://x', { method: 'POST', headers: { Authorization: 'Bearer tk' }, body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) as { password?: string; error?: string; number?: string; state?: string; ticket?: string } };
}

test('cấp lại mật khẩu: khoá trước, đổi, rồi khoá lại theo mật khẩu mới; hỏng ở đâu cũng không để ngỏ', async () => {
  const r = await ask({ reset: STAFF });
  assert.equal(r.status, 200);
  assert.match(r.password!, /^[a-zA-Z2-9]{14}$/);
  assert.deepEqual(calls, [`khoá ${STAFF} true`, `mật khẩu ${STAFF}`, `khoá ${STAFF} true`]);
  for (const [where, status, n] of [['khoá 1', 500, 1], ['mật khẩu', 422, 2], ['khoá 3', 500, 3]] as const) {
    calls = []; broken = where;
    const bad = await ask({ reset: STAFF });
    assert.deepEqual([bad.status, bad.password, calls.length], [status, undefined, n], where);
  }
});

test('chỉ quản trị gọi được, không tự cấp cho chính mình, không cấp cho người lạ', async () => {
  assert.equal((await ask({ reset: ADMIN })).status, 422);
  assert.equal((await ask({ reset: 'la' })).status, 404);
  caller = STAFF;
  assert.equal((await ask({ reset: STAFF })).status, 403);
  assert.deepEqual(calls, []);
});

test('tạo tài khoản: kiểm tra trước khi tạo, hỏng thì không để lại tài khoản dở dang', async () => {
  const good = { username: ' A@Vi-Du.vn ', name: 'A', role: 'nhanvien', person: 'n1' };
  assert.equal((await ask(good)).status, 200);
  assert.deepEqual(calls, ['tạo a@vi-du.vn', 'ghi a@vi-du.vn n1']);
  calls = [];
  for (const over of [{ username: 'a' }, { username: `${'a'.repeat(250)}@vi-du.vn` }, { name: '' }, { name: 'a'.repeat(201) }, { role: 'admin' }, { person: 'khong-co' }]) assert.equal((await ask({ ...good, ...over })).status, 422, JSON.stringify(over).slice(0, 60));
  assert.deepEqual(calls, []);
  broken = 'ghi';
  assert.equal((await ask({ ...good, person: '' })).status, 422);
  assert.deepEqual(calls.at(-1), 'xoá moi');
});

test('mời quản trị mới: luôn là tài khoản mới, database từ chối thì dọn lại như trước', async () => {
  const to = { heir: true, username: ' Moi@Vi-Du.vn ', name: 'Mới' };
  assert.match((await ask(to)).password!, /^[a-zA-Z2-9]{14}$/);
  assert.deepEqual(calls, ['tạo moi@vi-du.vn', 'ghi moi@vi-du.vn ', 'mời moi']);
  calls = []; broken = 'hand_over';
  const no = await ask(to);
  assert.deepEqual([no.status, no.error, no.password, calls.at(-1)], [422, 'Nhập lại mật khẩu rồi chuyển quyền.', undefined, 'xoá moi']);
  // Email của tài khoản đang có thì không, trừ quản trị cũ đã khoá.
  broken = '';
  for (const old of [{ id: 'x', role: 'nhanvien', active: true }, { id: 'x', role: 'nhanvien', active: false }, { id: 'x', role: 'admin', active: true }]) { calls = []; had = old; assert.equal((await ask(to)).status, 422); assert.deepEqual(calls, []); }
  had = { id: 'cu', role: 'admin', active: false };
  assert.equal((await ask(to)).status, 200);
  assert.deepEqual(calls, ['mật khẩu cu', 'sửa cu nhanvien true', 'mời cu']);
  calls = []; broken = 'hand_over';
  assert.equal((await ask(to)).status, 422);
  assert.equal(calls.at(-1), 'sửa cu admin false', 'khoá lại, không xoá');
  calls = []; caller = STAFF;
  assert.equal((await ask(to)).status, 403);
  assert.deepEqual(calls, []);
});

test('điện thoại: chỉ được cấp vé sau khi database nói đã cho vào', async () => {
  const pair = 'm'.repeat(43), phone = 'k'.repeat(43);
  caller = 'la';
  pairing = '123';
  assert.equal((await ask({ pair, phone, device: 'iPhone' })).number, '123');
  assert.deepEqual(calls, ['pair_scan code,phone,device']);
  pairing = null;
  assert.equal((await ask({ pair, phone, device: 'iPhone' })).status, 410);
  for (const state of ['wait', 'gone']) {
    calls = []; pairing = { state };
    const r = await ask({ pair, phone });
    assert.deepEqual([r.state, r.ticket, calls], [state, undefined, ['pair_claim code,phone']]);
  }
  calls = []; pairing = { state: 'in', email: 'nv@vi-du.vn' };
  const r = await ask({ pair, phone });
  assert.deepEqual([r.state, r.ticket, Object.keys(r).sort()], ['in', 've', ['state', 'status', 'ticket']]);
  assert.deepEqual(calls, ['pair_claim code,phone', 'vé magiclink nv@vi-du.vn']);
  for (const where of ['pair_claim', 'vé']) { broken = where; const bad = await ask({ pair, phone }); assert.deepEqual([bad.status, bad.ticket], [500, undefined], where); }
  broken = ''; calls = [];
  for (const over of [{ pair: 'm'.repeat(101) }, { phone: 'ngan' }, { phone: 'k'.repeat(101) }]) assert.equal((await ask({ pair, phone, ...over })).status, 422);
  assert.deepEqual(calls, []);
});

test('bước hỏng được ghi log, không kèm email hay mật khẩu', async () => {
  for (const [where, body] of [['mật khẩu', { reset: STAFF }], ['ghi', { username: 'nv.moi@vi-du.vn', name: 'Nhân viên mới', role: 'nhanvien' }]] as const) {
    said = []; broken = where;
    assert.equal((await ask(body)).status, 422, where);
    assert.lengthOf(said, 1);
    assert.match(said[0], /^accounts: .+ không rõ$/);
    assert.notMatch(said[0], /@|nv\.moi|Nhân viên mới/);
  }
  said = []; broken = '';
  assert.equal((await ask({ reset: STAFF })).status, 200);
  assert.deepEqual(said, []);
});

test('hàm accounts dùng đúng phiên bản thư viện mà ứng dụng đang dùng', () => {
  const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  const pinned = /npm:@supabase\/supabase-js@(\d+\.\d+\.\d+)'/.exec(read('./functions/accounts/index.ts'))?.[1];
  assert.equal(pinned, JSON.parse(read('../package-lock.json')).packages['node_modules/@supabase/supabase-js'].version);
});

test('hỏi số bản thì trả lời ngay, không cần đăng nhập và không gọi gì', async () => {
  const r = await serve(new Request('https://x'));
  assert.deepEqual([r.status, await r.json(), r.headers.get('access-control-allow-origin'), calls], [200, { version: '2' }, '*', []]);
  assert.equal((await serve(new Request('https://x', { method: 'PUT' }))).status, 405);
});
