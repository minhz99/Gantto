import { assert, test } from 'vitest';
import { ApiError, rest } from './api';

test('tải dữ liệu bằng claude_pull, database chưa nâng cấp thì dùng pull, lỗi khác thì báo', async () => {
  const asked: string[] = [];
  const api = (reply: (name: string) => Response) => rest('https://x.supabase.co', 'k', 'jwt', (async (u: string) => { const name = u.split('/').at(-1)!; asked.push(name); return reply(name); }) as unknown as typeof fetch);
  assert.deepEqual(await api(() => Response.json({ seq: 1 })).pull(), { seq: 1 });
  assert.deepEqual(asked.splice(0), ['claude_pull']);
  const old = api(name => (name === 'pull' ? Response.json({ seq: 2 }) : Response.json({ code: 'PGRST202', message: 'Could not find the function' }, { status: 404 })));
  assert.deepEqual(await old.pull(), { seq: 2 });
  assert.deepEqual(asked.splice(0), ['claude_pull', 'pull']);
  const e = await api(() => Response.json({ code: '42501', message: 'Không có quyền.' }, { status: 403 })).pull().then(() => null, (x: ApiError) => x);
  assert.equal(e?.code, '42501');
  assert.deepEqual(asked, ['claude_pull']);
});
