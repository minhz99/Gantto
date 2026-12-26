// Chạy đúng mã của hàm accounts, với Supabase được giả lập.
import { assert, beforeAll, beforeEach, test, vi } from 'vitest';

const ADMIN = 'id-admin', STAFF = 'id-nv';
let calls: string[], broken: string, caller: string;
const client = (secret: boolean) => ({
  rpc: async () => ({ data: caller === ADMIN ? 'admin' : 'nhanvien' }),
  from: (table: string) => ({
    select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => {
      if (table === 'people') assert.isFalse(secret, 'khoá bí mật không được cấp quyền đọc bảng people');
      return { data: (table === 'people' ? ['n1'] : [ADMIN, STAFF]).includes(id) ? { id } : null };
    } }) }),
    update: (row: { must_change: boolean }) => ({ eq: async (_: string, id: string) => { calls.push(`khoá ${id} ${row.must_change}`); return { error: broken === `khoá ${calls.length}` ? {} : null }; } }),
    insert: async (row: { username: string; person: string }) => { calls.push(`ghi ${row.username} ${row.person}`); return { error: broken === 'ghi' ? {} : null }; },
  }),
  auth: {
    getUser: async (token: string) => ({ data: { user: token === 'tk' ? { id: caller } : null } }),
    admin: {
      updateUserById: async (id: string) => { calls.push(`mật khẩu ${id}`); return { error: broken === 'mật khẩu' ? {} : null }; },
      createUser: async ({ email }: { email: string }) => { calls.push(`tạo ${email}`); return { data: { user: { id: 'moi' } }, error: null }; },
      deleteUser: async (id: string) => { calls.push(`xoá ${id}`); },
    },
  },
});
vi.mock('npm:@supabase/supabase-js@2', () => ({ createClient: (_: string, key: string) => client(key === 'bi-mat') }));

let serve: (r: Request) => Promise<Response>;
beforeAll(async () => {
  vi.stubGlobal('Deno', {
    env: { get: (k: string) => (k === 'SUPABASE_URL' ? 'https://x' : JSON.stringify({ default: k === 'SUPABASE_SECRET_KEYS' ? 'bi-mat' : 'cong-khai' })) },
    serve: (f: typeof serve) => { serve = f; },
  });
  const file = './functions/accounts/index.ts';
  await import(/* @vite-ignore */ file);
});
beforeEach(() => { calls = []; broken = ''; caller = ADMIN; });
async function ask(body: object) {
  const r = await serve(new Request('https://x', { method: 'POST', headers: { Authorization: 'Bearer tk' }, body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) as { password?: string; error?: string } };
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
