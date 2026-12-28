// Một Supabase riêng cho bộ thử, chạy bằng Docker: Postgres, máy chủ đăng nhập và PostgREST đúng ảnh Supabase dùng.
// Không bao giờ nối tới Supabase của công ty nào.
import { execFile, spawn } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { promisify } from 'node:util';

const IMAGES = { db: 'supabase/postgres:17.6.1.052', auth: 'supabase/gotrue:v2.183.0', rest: 'postgrest/postgrest:v14.1' };
const PASSWORD = 'bo-thu', SECRET = 'khoa-ky-chi-dung-trong-bo-thu-tu-dong-0123456789';
const run = promisify(execFile), docker = async (...args: string[]) => (await run('docker', args, { maxBuffer: 1 << 28 })).stdout.trim();
export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
/** Chờ tới khi `ready` trả về đúng, quá giờ thì báo đang chờ gì. */
export async function until(what: string, ready: () => unknown, ms = 60_000) {
  for (const end = Date.now() + ms; ;) {
    if (await Promise.resolve().then(ready).catch(() => false)) return;
    if (Date.now() > end) throw new Error(`Quá giờ khi chờ: ${what}`);
    await sleep(50);
  }
}

const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
function sign(claims: object) {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: Math.floor(Date.now() / 1000) + 86_400, ...claims })}`;
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}
const SERVICE = sign({ role: 'service_role' });

/** Giá trị đưa vào câu SQL. */
export const quote = (v: unknown): string => (v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : typeof v === 'string' ? `'${v.replaceAll("'", "''")}'` : `${quote(JSON.stringify(v))}::jsonb`);

export interface Stack {
  auth: string; rest: string;
  /** Chạy bằng quyền chủ database, bỏ qua phân quyền. Trả về các dòng của câu lệnh cuối. */
  sql<T = Record<string, unknown>>(query: string): Promise<T[]>;
  exec(query: string): Promise<void>;
  /** Tạo tài khoản đăng nhập được ngay. */
  account(a: { email: string; name: string; role: string; person: string }): Promise<string>;
  /** Mã vào bằng điện thoại, thay cho hàm accounts. */
  ticket(email: string): Promise<string>;
  /** Database khởi động lại giữa lúc đang dùng. */
  restart(): Promise<void>;
  /** Giữ khoá ghi, như khi một lần lưu khác chạy rất lâu. */
  busy(seconds: number): Promise<void>;
  stop(): Promise<void>;
}
export const USER_PASSWORD = 'mat-khau-thu-123';

export async function startStack(): Promise<Stack> {
  const name = `gantto-thu-${randomBytes(4).toString('hex')}`, on = (part: string) => `${name}-${part}`;
  const stop = async () => { await docker('rm', '-fv', on('db'), on('auth'), on('rest')).catch(() => {}); await docker('network', 'rm', name).catch(() => {}); };
  const psql = (user: string, query: string) => new Promise<string>((done, fail) => {
    const p = spawn('docker', ['exec', '-i', '-e', `PGPASSWORD=${PASSWORD}`, on('db'), 'psql', '-h', '127.0.0.1', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-XqAt']);
    let out = '', err = '';
    p.stdout.setEncoding('utf8').on('data', x => { out += x; });
    p.stderr.setEncoding('utf8').on('data', x => { err += x; });
    p.on('error', fail).on('close', code => (code ? fail(new Error(err || `psql dừng với mã ${code}`)) : done(out)));
    p.stdin.on('error', () => {}).end(query);
  });
  const port = async (part: string, inside: number) => `http://127.0.0.1:${(await docker('port', on(part), String(inside))).split('\n')[0].split(':').at(-1)}`;
  try {
    await docker('network', 'create', name);
    await docker('run', '-d', '--name', on('db'), '--network', name, '-e', `POSTGRES_PASSWORD=${PASSWORD}`, IMAGES.db);
    // Ảnh này khởi động Postgres hai lần, lần đầu chưa nghe cổng mạng.
    await until('Postgres', async () => (await psql('supabase_admin', 'select 1')).trim() === '1');
    await psql('supabase_admin', ['supabase_auth_admin', 'authenticator', 'postgres'].map(r => `alter role ${r} with password '${PASSWORD}';`).join('\n'));
    const at = (user: string) => `postgres://${user}:${PASSWORD}@${on('db')}:5432/postgres`;
    const env = (o: Record<string, string>) => Object.entries(o).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
    await docker('run', '-d', '--name', on('auth'), '--network', name, '-p', '127.0.0.1::9999', ...env({
      GOTRUE_API_HOST: '0.0.0.0', GOTRUE_API_PORT: '9999', API_EXTERNAL_URL: 'http://localhost', GOTRUE_DB_DRIVER: 'postgres', GOTRUE_DB_DATABASE_URL: at('supabase_auth_admin'),
      GOTRUE_SITE_URL: 'http://localhost', GOTRUE_JWT_SECRET: SECRET, GOTRUE_JWT_EXP: '3600', GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_ADMIN_ROLES: 'service_role', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated',
      GOTRUE_DISABLE_SIGNUP: 'true', GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true', GOTRUE_PASSWORD_MIN_LENGTH: '6',
      GOTRUE_RATE_LIMIT_TOKEN_REFRESH: '100000', GOTRUE_RATE_LIMIT_VERIFY: '100000', GOTRUE_RATE_LIMIT_OTP: '100000',
    }), IMAGES.auth);
    const auth = await port('auth', 9999);
    await until('máy chủ đăng nhập', async () => (await fetch(`${auth}/health`)).ok);
    // Trên Supabase thật, máy chủ lưu file thêm các cột này. Bộ thử không chạy máy chủ đó.
    await psql('supabase_admin', 'alter table storage.buckets add column if not exists public boolean, add column if not exists file_size_limit bigint;');
    // Các file SQL thật, chạy lần lượt như lúc cài cho công ty mới.
    const dir = new URL('../supabase/migrations/', import.meta.url), files = fs.readdirSync(dir).sort();
    for (const f of files) await psql('postgres', `begin;\n${fs.readFileSync(new URL(f, dir), 'utf8')}\ncommit;`).catch(e => { throw new Error(`${f}: ${e.message}`); });
    await psql('postgres', `insert into private.migrations (name) select unnest(array[${files.map(f => quote(f.replace('.sql', ''))).join(', ')}]) on conflict do nothing;`);
    await docker('run', '-d', '--name', on('rest'), '--network', name, '-p', '127.0.0.1::3000', ...env({
      PGRST_DB_URI: at('authenticator'), PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_DB_EXTRA_SEARCH_PATH: 'public,extensions', PGRST_DB_POOL: '20',
    }), IMAGES.rest);
    const rest = await port('rest', 3000);
    await until('PostgREST', async () => (await fetch(rest)).ok);
    const admin = async (path: string, body: object) => {
      const r = await fetch(`${auth}/admin/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
      return await r.json() as Record<string, string>;
    };
    const exec = async (query: string) => { await psql('postgres', query); };
    return {
      auth, rest, stop, exec,
      async sql<T>(query: string) {
        const out = await psql('postgres', `select coalesce(json_agg(x), '[]')::text from (${query}) x;`);
        return JSON.parse(out) as T[];
      },
      async account({ email, name: who, role, person }) {
        const { id } = await admin('users', { email, password: USER_PASSWORD, email_confirm: true });
        await exec(`insert into public.accounts (id, username, name, role, person, active, must_change) values (${[id, email, who, role, person].map(quote).join(', ')}, true, false);
          update public.accounts set must_change = false, temp_until = null where id = ${quote(id)}; delete from private.temporary where true;`);
        return id;
      },
      async restart() {
        await docker('restart', '-t', '5', on('db'));
        await until('Postgres mở lại', async () => (await psql('postgres', 'select 1')).trim() === '1');
        await until('PostgREST nối lại', async () => (await fetch(rest)).ok);
      },
      busy: seconds => exec(`begin; select pg_advisory_xact_lock(7131); select pg_sleep(${seconds}); commit;`),
      ticket: async email => (await admin('generate_link', { type: 'magiclink', email })).hashed_token,
    };
  } catch (e) {
    const logs = await Promise.all(['db', 'auth', 'rest'].map(p => run('docker', ['logs', '--tail', '15', on(p)]).then(r => `${p}:\n${r.stdout}${r.stderr}`, () => '')));
    await stop();
    throw new Error(`${(e as Error).message}\n${logs.join('\n')}`);
  }
}
