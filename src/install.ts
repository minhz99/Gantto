// Cài và nâng cấp Supabase của một công ty bằng Management API. File này không ghi mã truy cập ra đâu, quản trị chọn lưu thì xem functions.ts.
import type { Link } from './connection';
import { newVapid } from './push/webpush';

/** Gọi https://api.supabase.com, trả về nội dung JSON. Ném InstallError khi hỏng. */
export type Call = (method: string, path: string, body?: unknown) => Promise<any>;
export class InstallError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export interface Sources { migrations: { name: string; sql: string }[]; accounts: string; /** Hàm mcp cho Claude đã gói thành một file, xem scripts/mcp-build.mjs. Không có thì bỏ qua. */ mcp?: string; /** Hàm push gửi thông báo tới điện thoại, gói như hàm mcp. */ push?: string; /** Chữ ký của từng file nâng cấp, chỉ có trong bản phát hành, xem scripts/sign-db.mjs. */ signatures?: Record<string, string> }
export interface Admin { name: string; email: string; password: string }
export interface Remote { ref: string; name: string; status: string }

export const STEPS = { project: 'Tạo dự án Supabase', health: 'Chờ Supabase sẵn sàng', tables: 'Tạo bảng và phân quyền', accounts: 'Cài phần quản lý tài khoản', admin: 'Tạo tài khoản quản trị', lock: 'Khoá đăng ký tự do', data: 'Đưa dữ liệu vào', staff: 'Tạo lại tài khoản nhân viên' };
export type StepName = keyof typeof STEPS;

export function apiCall(token: string, send: typeof fetch): Call {
  return async (method, path, body) => {
    // Chữ có dấu hay dấu cách thì không gửi đi được, và chắc chắn không phải mã.
    if (/[^\x21-\x7e]/.test(token)) throw new InstallError(401, 'Đây chưa phải mã truy cập. Quay lại trang Supabase, bấm Copy rồi dán lại.');
    const form = body instanceof FormData;
    let r: Response;
    try {
      r = await send(`https://api.supabase.com${path}`, {
        method, headers: { Authorization: `Bearer ${token}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
      });
    } catch { throw new InstallError(0, 'Không kết nối được Supabase. Kiểm tra mạng rồi thử lại.'); }
    const text = await r.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* không phải JSON */ }
    if (r.ok) return data;
    const why = typeof data?.message === 'string' ? data.message.slice(0, 300) : '';
    throw new InstallError(r.status, r.status === 401 ? 'Mã truy cập không đúng hoặc đã hết hạn. Quay lại trang Supabase, tạo mã mới rồi dán lại.' : r.status === 403 ? 'Mã truy cập này bị giới hạn quyền. Tạo mã mới và nhớ bấm Create legacy token, rồi dán lại.'
      : /limit/i.test(why) && /free/i.test(why) ? 'Tài khoản Supabase này đã dùng hết số dự án miễn phí. Vào trang Supabase tạm dừng một dự án không dùng nữa, hoặc đăng ký bằng email khác.'
      : r.status === 429 ? 'Supabase đang giới hạn số lần gọi. Đợi một phút rồi thử lại.' : `Supabase báo lỗi${why ? `: ${why}` : '.'}`);
  };
}

export const projects = async (call: Call): Promise<Remote[]> => ((await call('GET', '/v1/projects')) as any[]).map(p => ({ ref: p.ref ?? p.id, name: p.name, status: p.status }));
export const organizations = async (call: Call): Promise<{ slug: string; name: string }[]> => ((await call('GET', '/v1/organizations')) as any[]).map(o => ({ slug: o.slug ?? o.id, name: o.name }));

async function newOrganization(call: Call, name: string): Promise<string> {
  const o = await call('POST', '/v1/organizations', { name });
  return o.slug ?? o.id;
}

/** Mật khẩu tạm, bỏ các ký tự dễ nhầm như 0/O, 1/l. */
export function temporary(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  while (out.length < 14) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 220 && out.length < 14) out += letters[b % 55];
  return out;
}

const query = (call: Call, ref: string, sql: string): Promise<any[]> => call('POST', `/v1/projects/${ref}/database/query`, { query: sql });
const quote = (s: string) => `'${s.replaceAll("'", "''")}'`;

/** Tên các bản nâng cấp đã có. */
async function applied(call: Call, ref: string): Promise<Set<string>> {
  const [{ ledger }] = await query(call, ref, "select to_regclass('private.migrations') is not null as ledger");
  return new Set(ledger ? (await query(call, ref, 'select name from private.migrations')).map(r => r.name as string) : []);
}

/** Chụp lại mọi dòng đang có, trong cùng một lượt với các file nâng cấp. */
const REMEMBER = `create temp table qlda_truoc (tbl text, id text, row jsonb) on commit drop;
do $qlda$ declare t text; begin
  if to_regprocedure('private.snapshot(text)') is not null then perform private.snapshot('before'); end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers', 'accounts'] loop
    if to_regclass('public.' || t) is not null then execute format('insert into qlda_truoc select %L, x.id::text, to_jsonb(x) from public.%I x', t, t); end if;
  end loop;
end $qlda$;`;
/** Mất một dòng hoặc đổi một giá trị cũ là huỷ cả lượt nâng cấp. */
const COMPARE = `do $qlda$ declare t text; n int; bad int := 0; begin
  for t in select distinct tbl from qlda_truoc loop
    execute format('select count(*) from qlda_truoc o left join public.%I x on x.id::text = o.id where o.tbl = %L and (x.id is null or exists (select from jsonb_each(o.row) e where to_jsonb(x) -> e.key is distinct from e.value))', t, t) into n;
    bad := bad + n;
  end loop;
  if bad > 0 then raise exception 'Đã dừng nâng cấp vì sẽ làm đổi % dòng dữ liệu đang có. Dữ liệu vẫn nguyên như trước.', bad; end if;
end $qlda$;`;

/** Chạy phần còn thiếu trong một lượt: được cả, hoặc database trở lại nguyên như trước. */
async function migrate(call: Call, ref: string, all: Sources['migrations']): Promise<number> {
  const have = await applied(call, ref);
  if (!have.size) {
    const [{ taken }] = await query(call, ref, "select exists (select 1 from pg_tables where schemaname = 'public') as taken");
    if (taken) throw new InstallError(409, 'Dự án Supabase này đang chứa dữ liệu của phần mềm khác. Hãy chọn hoặc tạo dự án khác.');
  } else if (!have.has(all[0].name)) throw new InstallError(409, 'Cơ sở dữ liệu này còn ở bản 1.7.0 trở xuống, hoặc lần cài trước dừng giữa chừng. Cài Gantto Admin 1.8.18, nâng cấp xong rồi cập nhật lên bản này.');
  const missing = all.filter(m => !have.has(m.name));
  const parts = missing.map(m => `${m.sql}\ninsert into private.migrations (name) values (${quote(m.name)});`);
  if (!have.size) for (const p of parts) await query(call, ref, `${p}\nnotify pgrst, 'reload schema';`); // cài mới, hỏng thì chạy tiếp
  else if (parts.length) await query(call, ref, [REMEMBER, ...parts, COMPARE, "notify pgrst, 'reload schema';"].join('\n'));
  return missing.length;
}

export type Fn = 'accounts' | 'mcp' | 'push';
/** Đưa một hàm lên Supabase. Hàm tự kiểm người gọi nên tắt bước kiểm JWT của Supabase. Chỉ cần quyền sửa hàm (Edge Functions). */
export async function deploy(call: Call, ref: string, fn: Fn, source: string) {
  const [file, type] = fn === 'accounts' ? ['index.ts', 'application/typescript'] : ['index.js', 'application/javascript'], form = new FormData();
  form.append('metadata', JSON.stringify({ name: fn, entrypoint_path: file, verify_jwt: false }));
  form.append('file', new Blob([source], { type }), file);
  await call('POST', `/v1/projects/${ref}/functions/deploy?slug=${fn}`, form);
}

/** Thông báo đẩy tới điện thoại, xem docs/thong-bao.md: đưa hàm push lên, tạo khoá VAPID nếu chưa có, đặt lịch chạy mỗi 15 phút.
    Khoá riêng chỉ nằm trong biến bí mật của Supabase. Mã cho lịch chạy được tạo mới mỗi lần, nên chạy lại bao nhiêu lần cũng được. */
export async function setUpPush(call: Call, ref: string, source: string) {
  await deploy(call, ref, 'push', source);
  const names = new Set(((await call('GET', `/v1/projects/${ref}/secrets`)) as { name: string }[] ?? []).map(x => x.name));
  const [{ have }] = await query(call, ref, 'select exists (select from private.push_key) as have');
  const cron = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (have && names.has('GANTTO_PUSH_KEY')) await call('POST', `/v1/projects/${ref}/secrets`, [{ name: 'GANTTO_PUSH_CRON', value: cron }]);
  else {
    // Khoá mới thì đăng ký cũ không dùng được nữa. Bỏ khoá cũ trước, để hỏng giữa chừng thì lần sau tạo lại từ đầu, không bao giờ lệch hai nửa.
    const v = await newVapid();
    await query(call, ref, 'delete from private.push_subs; delete from private.push_key;');
    await call('POST', `/v1/projects/${ref}/secrets`, [{ name: 'GANTTO_PUSH_KEY', value: v.secret }, { name: 'GANTTO_PUSH_CRON', value: cron }]);
    await query(call, ref, `insert into private.push_key (public) values (${quote(v.public)});`);
  }
  await query(call, ref, `create extension if not exists pg_cron; create extension if not exists pg_net;
select cron.schedule('gantto-push', '*/15 * * * *', $gantto$ select net.http_post(url := 'https://${ref}.supabase.co/functions/v1/push/run', headers := jsonb_build_object('x-gantto-cron', '${cron}'), body := '{}'::jsonb) $gantto$);`);
}

async function publicLink(call: Call, ref: string): Promise<Link> {
  const find = (list: any[]) => list.find(k => k.type === 'publishable')?.api_key as string | undefined;
  const key = find(await call('GET', `/v1/projects/${ref}/api-keys`)) ?? (await call('POST', `/v1/projects/${ref}/api-keys`, { type: 'publishable', name: 'default' }))?.api_key;
  if (!/^sb_publishable_/.test(key ?? '')) throw new InstallError(422, 'Không lấy được khoá công khai của dự án.');
  return { url: `https://${ref}.supabase.co`, key };
}

export const MIN_PASSWORD = 6;
const PASSWORDS = { password_min_length: MIN_PASSWORD };
async function lock(call: Call, ref: string, wait: (ms: number) => Promise<void>) {
  // Mạng chập chờn đúng lúc này thì đăng ký tự do còn mở, nên cố thêm vài lần.
  for (let i = 0; ; i++) {
    try { return await call('PATCH', `/v1/projects/${ref}/config/auth`, { disable_signup: true, mailer_autoconfirm: false, ...PASSWORDS }); }
    catch (e) { if (i >= 4 || (e instanceof InstallError && [401, 403].includes(e.status))) throw e; }
    await wait(3000);
  }
}

/** Quản trị quên mật khẩu: đặt mật khẩu tạm, đóng mọi phiên cũ. Trả về email của quản trị. */
export async function recover(call: Call, ref: string, password: string): Promise<string> {
  const [row] = await query(call, ref, "select a.id, a.username from public.accounts a where a.role = 'admin' and a.active order by a.id limit 1");
  if (!row) throw new InstallError(404, 'Công ty này chưa có quản trị.');
  await query(call, ref, `update auth.users set encrypted_password = extensions.crypt(${quote(password)}, extensions.gen_salt('bf', 10)) where id = ${quote(row.id)};
update public.accounts set must_change = true where id = ${quote(row.id)};`);
  return row.username;
}

/** Lần tạo dự án chưa rõ kết quả: tên và nhóm đã gửi, và mã những dự án có ngay trước đó. */
export interface Tried { name: string; organization: string; known: string[] }
interface Plan {
  /** Dự án có sẵn, hoặc tên và tổ chức để tạo mới. Tài khoản Supabase vừa đăng ký chưa có tổ chức nào thì để rỗng. `tried` giữ giữa các lần bấm Cài đặt. */
  target: { ref: string } | { name: string; organization: string; tried?: { current: Tried | null } };
  admin: Admin;
}
interface Tools { call: Call; sources: Sources; send: typeof fetch; on: (step: StepName) => void; wait?: (ms: number) => Promise<void> }

async function hasAdmin(call: Call, ref: string): Promise<boolean> {
  const [{ there }] = await query(call, ref, "select to_regclass('public.accounts') is not null as there");
  return !!there && (await query(call, ref, "select exists (select 1 from public.accounts where role = 'admin' and active) as some"))[0].some;
}

/** Tìm lại công ty đã cài khi không còn máy nào đăng nhập. Dự án của phần mềm khác thì bỏ qua. */
export async function findCompanies(call: Call): Promise<{ name: string; link: Link }[]> {
  const all = await projects(call), out: { name: string; link: Link }[] = [];
  let asleep = '', broken: unknown = null;
  for (const p of all) {
    if (p.status === 'INACTIVE') { asleep ||= p.name; continue; }
    try { if (await hasAdmin(call, p.ref)) out.push({ name: p.name, link: await publicLink(call, p.ref) }); } catch (e) { broken = e; }
  }
  if (out.length) return out;
  if (broken) throw broken;
  throw new InstallError(404, asleep ? `Dự án "${asleep}" đang tạm dừng. Vào trang Supabase, chọn dự án đó, bấm Resume project, đợi vài phút rồi thử lại.`
    : 'Tài khoản Supabase này chưa có công ty nào. Hãy tạo mã bằng đúng tài khoản Supabase đã dùng lúc cài đặt.');
}

/** Máy chủ có thể đã làm xong mà câu trả lời không về tới nơi. */
const unheard = (e: unknown) => !(e instanceof InstallError) || e.status === 0 || e.status >= 500;

/** Tạo dự án. Mất câu trả lời thì hỏi lại danh sách và nhận dự án vừa sinh ra, không tạo thêm. Dự án trùng tên có từ trước, hoặc nằm ở nhóm khác nhóm đang chọn, thì không nhận. */
async function newProject(call: Call, { name, organization }: { name: string; organization: string }, tried: { current: Tried | null }, wait: (ms: number) => Promise<void>): Promise<{ ref: string; name: string }> {
  const born = async () => { const t = tried.current; return t && (await projects(call)).find(p => p.name === t.name && !t.known.includes(p.ref) && !['INIT_FAILED', 'GOING_DOWN', 'REMOVED'].includes(p.status)); };
  const was = tried.current, same = !!was && (!organization || organization === was.organization);
  let made = same ? await born() : null; // chưa hỏi được thì dừng ở đây, chưa tạo thêm
  if (!made) {
    // Ứng dụng không cần mật khẩu database, ai cần thì đặt lại trên trang Supabase.
    const secret = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
    const slug = organization || (await organizations(call))[0]?.slug || await newOrganization(call, name);
    const known = await projects(call).then(list => list.map(p => p.ref), e => { if (unheard(e)) throw e; return null; });
    tried.current = known && { name, organization: slug, known };
    try {
      const r = await call('POST', '/v1/projects', { name, organization_slug: slug, db_pass: secret, region_selection: { type: 'smartGroup', code: 'apac' } });
      made = { ref: r.ref ?? r.id, name, status: '' };
    } catch (e) {
      if (!unheard(e)) tried.current = null;
      for (let i = 0; tried.current && !made && i < 4; i++) { await wait(3000); made = await born().catch(() => null); }
      if (!made) throw e;
    }
  }
  tried.current = null;
  return made;
}

/** Cài trọn một công ty. Hỏng giữa chừng thì chạy lại được, phần đã xong được bỏ qua. `created` giữ dự án vừa tạo để lần sau không tạo thêm, kèm tên thật của nó trên Supabase. */
export async function setUp(plan: Plan, { call, sources, send, on, wait = ms => new Promise(r => setTimeout(r, ms)) }: Tools, created: (ref: string, name: string) => void): Promise<Link> {
  let ref: string;
  if ('ref' in plan.target) ref = plan.target.ref;
  else {
    on('project');
    const made = await newProject(call, plan.target, plan.target.tried ?? { current: null }, wait);
    ref = made.ref;
    created(ref, made.name);
  }
  if (!/^[a-z0-9]{20}$/.test(ref)) throw new InstallError(422, 'Supabase trả về mã dự án lạ.');

  on('health');
  for (let i = 0; ; i++) {
    const list = await call('GET', `/v1/projects/${ref}/health?services=db,rest,auth,storage`).catch((e: InstallError) => { if ([401, 403].includes(e.status) || (i >= 60 && !e.status)) throw e; return []; }) as { status: string }[];
    if (list.length && list.every(s => s.status === 'ACTIVE_HEALTHY')) break;
    if (i >= 60) throw new InstallError(504, 'Supabase chưa sẵn sàng. Nếu dự án đang tạm dừng, hãy bật lại trên trang Supabase rồi thử lại.');
    await wait(5000);
  }

  // Dự án của một công ty đang chạy: không tạo thêm quản trị, nên phải đúng là người quản trị đó.
  if ('ref' in plan.target && await hasAdmin(call, ref)) {
    const email = plan.admin.email.trim().toLowerCase(), { url, key } = await publicLink(call, ref);
    const [{ same }] = await query(call, ref, `select exists (select 1 from public.accounts where role = 'admin' and active and username = ${quote(email)}) as same`);
    if (!same) throw new InstallError(409, 'Dự án này đã có công ty với quản trị khác. Chọn dự án khác, hoặc vào công ty đó bằng lời mời.');
    const r = await send(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: plan.admin.password }) }).catch(() => null);
    if (r?.status === 400) throw new InstallError(422, 'Email này đã có tài khoản với mật khẩu khác. Nhập đúng mật khẩu đó, hoặc dùng email khác.');
  }

  on('tables');
  await migrate(call, ref, sources.migrations);
  on('accounts');
  await deploy(call, ref, 'accounts', sources.accounts);
  if (sources.mcp) await deploy(call, ref, 'mcp', sources.mcp);
  if (sources.push) await setUpPush(call, ref, sources.push).catch(() => {}); // hỏng thì trang Bản web của Gantto Admin cho bật lại
  const link = await publicLink(call, ref);

  if (!(await hasAdmin(call, ref))) {
    on('admin');
    const { name, password } = plan.admin, email = plan.admin.email.trim().toLowerCase();
    // Mở đăng ký trong chốc lát để tạo đúng một người, nhờ vậy không phải đụng tới khoá bí mật. Người khác lọt vào lúc này cũng chưa có quyền gì.
    await call('PATCH', `/v1/projects/${ref}/config/auth`, { disable_signup: false, mailer_autoconfirm: true });
    try {
      let last = '';
      for (let i = 0; i < 8; i++) {
        const [{ known }] = await query(call, ref, `select exists (select 1 from auth.users where email = ${quote(email)}) as known`);
        if (known) {
          // Người này có từ lần cài hỏng trước, có thể với mật khẩu khác. Không vào được thì tạo lại, để không ra một quản trị mà chẳng ai đăng nhập được.
          const r = await send(`${link.url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: link.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }).catch(() => null);
          if (r?.ok) { last = ''; break; }
          if (r?.status !== 400) { last = r ? String(r.status) : 'mạng'; await wait(4000); continue; }
          const gone = await query(call, ref, `delete from auth.users u where u.email = ${quote(email)} and not exists (select 1 from public.accounts a where a.id = u.id) returning u.id`);
          if (!gone.length) throw new InstallError(422, 'Email này đã có tài khoản với mật khẩu khác. Nhập đúng mật khẩu đó, hoặc dùng email khác.');
        }
        const r = await send(`${link.url}/auth/v1/signup`, { method: 'POST', headers: { apikey: link.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }).catch(() => null);
        if (r?.ok) { last = ''; break; }
        last = r ? String((await r.json().catch(() => null))?.error_code ?? r.status) : 'mạng';
        if (last === 'weak_password') throw new InstallError(422, 'Mật khẩu quá yếu, hãy đặt mật khẩu khác.');
        await wait(4000); // cấu hình mới cần vài giây mới có tác dụng
      }
      if (last) throw new InstallError(422, `Không tạo được tài khoản quản trị (${last}). Hãy thử lại.`);
      await query(call, ref, `select private.make_admin(${quote(email)}); update public.accounts set name = ${quote(name.trim())} where username = ${quote(email)};`);
    } finally { await lock(call, ref, wait); }
  }
  on('lock');
  await lock(call, ref, wait);
  await call('PATCH', `/v1/projects/${ref}/config/realtime`, { private_only: true });
  return link;
}

/** Bản ứng dụng mới cần thêm bảng hoặc cột: chạy phần còn thiếu và cài lại hàm. */
export async function upgrade(call: Call, ref: string, sources: Sources): Promise<number> {
  await call('PATCH', `/v1/projects/${ref}/config/auth`, PASSWORDS);
  const n = await migrate(call, ref, sources.migrations);
  await deploy(call, ref, 'accounts', sources.accounts);
  if (sources.mcp) await deploy(call, ref, 'mcp', sources.mcp);
  if (sources.push) await setUpPush(call, ref, sources.push).catch(() => {});
  await call('PATCH', `/v1/projects/${ref}/config/realtime`, { private_only: true }).catch(() => {});
  return n;
}

export interface Step { name: string; sql: string; sig: string }
/** Những file database còn thiếu, nếu database tự chạy được hết. Rỗng là đã đủ. null là phải dán mã truy cập. `have` là bản mới nhất đã có. */
export function selfSteps(have: string, { migrations, signatures = {} }: Sources): Step[] | null {
  const missing = migrations.filter(m => m.name > have);
  return missing.every(m => signatures[m.name]) ? missing.map(m => ({ ...m, sig: signatures[m.name] })) : null;
}

/** Nội dung cài đặt đi kèm ứng dụng, chỉ tải khi cần. */
export async function sources(): Promise<Sources> {
  const files = import.meta.glob<string>('../supabase/migrations/*.sql', { query: '?raw', import: 'default' });
  const migrations = await Promise.all(Object.keys(files).sort().map(async f => ({ name: f.split('/').at(-1)!.replace('.sql', ''), sql: (await files[f]()).replaceAll('\r\n', '\n') }))); // chữ ký tính trên bản xuống dòng kiểu này
  const signed = import.meta.glob<Record<string, string>>('../supabase/signatures.json', { import: 'default' });
  return { migrations, signatures: await Object.values(signed)[0]?.(), accounts: (await import('../supabase/functions/accounts/index.ts?raw')).default, mcp: (await import('virtual:gantto-mcp')).default, push: (await import('virtual:gantto-push')).default };
}
