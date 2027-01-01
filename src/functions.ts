// Ba hàm chạy trên Supabase: đang chạy bản nào, và tự đưa bản mới lên bằng mã quyền hẹp mà quản trị dán một lần. Xem docs/supabase.md, mục "Hàm trên Supabase".
// Database tự nâng cấp bằng chữ ký nên không cần mã. Hàm bản cũ vẫn chạy được với database mới, nên chưa cập nhật thì không ai bị chặn.
import { CLOUD, DESKTOP } from './backend';
import { refOf } from './connection';
import { caller } from './external';
import { deploy, InstallError, sources, type Call, type Fn, type Sources } from './install';
import { store, stored, useStored } from './personal';
import { hold } from './quiet';
import { seal, unseal } from './secret';

export const FNS: Record<Fn, string> = { accounts: 'Quản lý tài khoản', mcp: 'Kết nối MCP', push: 'Thông báo đẩy' };
const ALL = Object.keys(FNS) as Fn[];
/** `have` rỗng là chưa cài, hoặc bản cũ tới mức chưa biết tự khai. `ready` chỉ dùng cho thông báo đẩy: đã bật chưa. */
export interface Row { fn: Fn; have: string; want: string; ready: boolean }

const nums = (v: string) => v.split('.').map(Number);
/** Không bao giờ thay bản mới bằng bản cũ hơn. */
export function older(have: string, want: string): boolean {
  if (!have) return true;
  const a = nums(have), b = nums(want);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
}
/** Lần đầu bật thông báo đẩy phải tạo khoá và đặt lịch, việc đó cần mã toàn quyền, nên không tính ở đây. */
export const isOld = (r: Row) => (r.fn !== 'push' || r.ready) && older(r.have, r.want);
/** Số bản ghi trong mã của hàm accounts, đổi mã thì tăng. */
export const versionIn = (source: string) => /^const VERSION = '(\d+)';/m.exec(source)?.[1] ?? '';

const PATH: Record<Fn, string> = { accounts: 'accounts', mcp: 'mcp/version', push: 'push/version' };
export async function look(url: string, want: Record<Fn, string>, send: typeof fetch): Promise<Row[]> {
  return Promise.all(ALL.map(async fn => {
    const r = await send(`${url}/functions/v1/${PATH[fn]}`).catch(() => null);
    if (!r) throw new Error('Không kết nối được Supabase.');
    // Chỉ hai mã này nói lên điều gì về hàm: 404 là chưa cài, 405 là bản cũ chưa biết tự khai. Supabase đang bận, tạm dừng hay hỏng thì chưa biết hàm bản nào,
    // coi là bản cũ thì sẽ đưa hàm lên vô cớ, có khi đè lên bản mới hơn.
    if (!r.ok && ![404, 405].includes(r.status)) throw new Error('Supabase đang bận hoặc tạm dừng. Thử lại sau ít phút.');
    const v = r.ok ? await r.json().catch(() => null) as { version?: unknown; ready?: unknown } | null : null;
    return { fn, have: typeof v?.version === 'string' ? v.version : '', want: want[fn], ready: fn !== 'push' || v?.ready === true };
  }));
}

/** Mã giới hạn theo dự án và quyền của Supabase bắt đầu như vậy. Mã cũ có toàn quyền trên cả tài khoản. */
const SCOPED = 'sbp_fc';
const REFUSED = 'Mã này không sửa được hàm của công ty. Tạo mã mới: chọn đúng dự án của công ty, mục Edge Functions chọn Read and write.';
const clear = (e: unknown) => (e instanceof InstallError && [403, 404].includes(e.status) ? new InstallError(e.status, REFUSED) : e);
/** Đưa các hàm lên. Hỏng ở hàm nào thì dừng ở đó, hàm chưa tới lượt vẫn chạy bản cũ. */
export async function send(call: Call, ref: string, src: Sources, fns: Fn[]) {
  try { for (const fn of fns) { const code = src[fn]; if (code) await deploy(call, ref, fn, code); } } catch (e) { throw clear(e); }
}
/** Những việc nguy hiểm mà mã sửa hàm không được làm. Đều chỉ đọc, không đổi gì. */
const PROBES: [method: string, path: string, body?: object][] = [['GET', '/config/auth'], ['GET', '/api-keys'], ['GET', '/secrets'], ['POST', '/database/query', { query: 'select 1' }]];
/** Chỉ giữ mã quyền hẹp: mọi việc ở trên đều phải bị từ chối. Rỗng là chưa biết, vì mất mạng hoặc Supabase đang bận. */
export async function mayKeep(call: Call, ref: string, token: string): Promise<boolean | null> {
  if (!token.trim().startsWith(SCOPED)) return false;
  const refused = await Promise.all(PROBES.map(([method, path, body]) => call(method, `/v1/projects/${ref}${path}`, body).then(() => false, e => (e instanceof InstallError && [403, 404].includes(e.status) ? true : null))));
  return refused.includes(false) ? false : refused.includes(null) ? null : true;
}

// ---------- Trên máy quản trị ----------

const KEY = 'quan-ly-du-an/ma-supabase', FAILED = 'quan-ly-du-an/ma-supabase-loi';
const url = () => CLOUD?.url ?? '', ref = () => refOf(url());
/** Máy đã đổi sang công ty khác thì mã của công ty cũ không tính. */
const mine = (text: string | null): string => {
  try { const v = JSON.parse(text ?? 'null') as { ref?: string; sealed?: string } | null; return v?.ref === ref() && typeof v.sealed === 'string' ? v.sealed : ''; } catch { return ''; }
};
export const useKeeping = () => !!mine(useStored(KEY));
export const useFunctionsError = () => useStored(FAILED) ?? '';
export const forgetToken = () => { store(KEY, null); store(FAILED, null); };

const carried = (): Promise<Sources> => (__DEMO__ ? Promise.resolve({ migrations: [], accounts: "const VERSION = '2';", mcp: 'mau', push: 'mau' }) : sources());
const wanted = (src: Sources): Record<Fn, string> => ({ accounts: versionIn(src.accounts), mcp: __VERSION__, push: __VERSION__ });
/** Bản xem thử không gọi tới Supabase. */
let sample = false;
export async function rows(): Promise<Row[]> {
  const want = wanted(await carried());
  if (__DEMO__) return [{ fn: 'accounts', have: sample ? want.accounts : '', want: want.accounts, ready: true }, { fn: 'mcp', have: sample ? want.mcp : '1.8.16', want: want.mcp, ready: true }, { fn: 'push', have: '', want: want.push, ready: false }];
  return look(url(), want, (...a) => fetch(...a));
}
let last: Promise<unknown> = Promise.resolve();
/** Lần lượt từng việc, để lần tự cập nhật không chen vào lúc quản trị đang bấm. */
const once = <T>(job: () => Promise<T>): Promise<T> => { const p = hold(last.catch(() => {}).then(job)); last = p; return p; };

/** Dùng mã vừa dán. Trả về có giữ lại mã không. Đưa hàm lên được thì mã mới được giữ, nên mã đã giữ là mã chắc chắn dùng được. */
export const applyToken = (token: string) => once(async (): Promise<boolean> => {
  if (__DEMO__) { sample = true; store(KEY, JSON.stringify({ ref: ref(), sealed: 'mau' })); return true; }
  const call = await caller(token), src = await carried(), old = (await rows()).filter(isOld).map(r => r.fn);
  await send(call, ref(), src, old.length ? old : ['accounts']);
  const keep = DESKTOP && await mayKeep(call, ref(), token);
  if (keep === null) throw new Error('Đã cập nhật, nhưng chưa kiểm tra được quyền của mã nên chưa giữ lại. Kiểm tra mạng rồi bấm Bật lần nữa.');
  if (keep) store(KEY, JSON.stringify({ ref: ref(), sealed: await seal(token) }));
  store(FAILED, null);
  return keep;
});
/** Dùng mã đang giữ, nếu còn hàm bản cũ. Supabase nói mã sai thì bỏ mã. Lỗi khác, kể cả bị từ chối quyền, có thể chỉ là nhất thời nên giữ lại để thử tiếp. */
export const refresh = () => once(async () => {
  const sealed = mine(stored(KEY));
  if (!sealed) return;
  if (__DEMO__) { sample = true; return; }
  const old = (await rows()).filter(isOld).map(r => r.fn);
  if (!old.length) return store(FAILED, null);
  const token = await unseal(sealed);
  try {
    if (!token) throw new InstallError(401, '');
    await send(await caller(token), ref(), await carried(), old);
    store(FAILED, null);
  } catch (e) {
    const gone = e instanceof InstallError && e.status === 401;
    if (gone) store(KEY, null);
    store(FAILED, gone ? 'Mã Supabase đã hết hạn hoặc không còn dùng được. Dán mã mới để tiếp tục tự cập nhật.' : (e as Error).message);
    throw e;
  }
});
