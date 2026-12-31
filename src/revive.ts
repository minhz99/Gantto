// Dựng lại công ty từ file sao lưu trên một dự án Supabase vừa cài: đưa dữ liệu vào, rồi tạo lại tài khoản với mật khẩu tạm.
// Chạy lại được khi hỏng giữa chừng: phần đã có thì bỏ qua.
import type { Restored, Staff } from './backup';
import { diff, type Change } from './changes';
import type { Link } from './connection';
import type { Db } from './types';

export interface Invited { staff: Staff; /** Rỗng khi không tạo được. */ password: string; error: string }
const BATCH = 400;

type Boss = { email: string; password: string };
type Ask = (path: string, body?: unknown) => Promise<any>;
const rest = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Đăng nhập bằng quản trị vừa tạo, trả về hàm gọi Supabase dưới quyền người đó. */
async function signIn(link: Link, admin: Boss, send: typeof fetch, wait: typeof rest): Promise<Ask> {
  let token = '';
  const call: Ask = async (path, body) => {
    // Dự án mới tạo cần một lúc mới thấy bảng và hàm mới.
    for (let i = 0; ; i++) {
      const r = await send(`${link.url}${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: link.key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }).catch(() => null);
      const data = await r?.json().catch(() => null) as any;
      if (r?.ok) return data;
      if (i < 6 && (!r || r.status === 404 || r.status === 429 || r.status >= 500)) { await wait(3000); continue; }
      throw new Error(data?.error ?? data?.message ?? data?.msg ?? 'Không kết nối được Supabase. Kiểm tra mạng rồi thử lại.');
    }
  };
  token = (await call('/auth/v1/token?grant_type=password', { email: admin.email.trim().toLowerCase(), password: admin.password })).access_token;
  return call;
}

export async function revive(link: Link, admin: Boss, { db, staff, key }: Restored, send: typeof fetch, on: (step: 'data' | 'staff') => void, wait = rest): Promise<Invited[]> {
  const call = await signIn(link, admin, send, wait);
  on('data');
  if (key) await call('/rest/v1/rpc/set_backup_key', key); // làm trước, lúc vừa đăng nhập xong
  const { rows } = await call('/rest/v1/rpc/pull', {}) as { rows: Omit<Db, 'version'> };
  const changes: Change[] = diff({ version: 2, ...rows }, db).filter(c => c.after);
  for (let i = 0; i < changes.length; i += BATCH) await call('/rest/v1/rpc/save', { changes: changes.slice(i, i + BATCH) });

  on('staff');
  return inviteAll(call, staff);
}
/** Thử lại cho riêng những người chưa tạo được. Không đưa dữ liệu vào lần nữa, vì lúc này có thể đã có người vào làm. */
export const inviteAgain = async (link: Link, admin: Boss, staff: Staff[], send: typeof fetch, wait = rest) => inviteAll(await signIn(link, admin, send, wait), staff);

async function inviteAll(call: Ask, staff: Staff[]): Promise<Invited[]> {
  const accounts = async () => await call('/rest/v1/accounts?select=id,username,role') as { id: string; username: string; role: string }[];
  const have = await accounts();
  /** Hỏng tới mức hỏi danh sách cũng không được, như mất mạng: thôi, khỏi chờ lần lượt từng người, đã có nút Thử lại. Chỉ hỏng một người thì vẫn làm tiếp người sau. */
  let stuck = '';
  const out: Invited[] = [];
  for (const s of staff) {
    const old = have.find(a => a.username === s.username);
    if (s.role === 'admin' || old?.role === 'admin') continue; // quản trị mới đã tạo lúc cài
    if (stuck) { out.push({ staff: s, password: '', error: stuck }); continue; }
    try {
      const { password } = await call('/functions/v1/accounts', old ? { reset: old.id } : s).catch(async e => {
        // Lần gọi trước có thể đã tạo xong mà câu trả lời không về tới nơi: cấp mật khẩu tạm mới cho đúng người đó.
        const made = (await accounts().catch(e => { stuck = (e as Error).message; throw e; })).find(a => a.username === s.username.toLowerCase());
        if (old || !made) throw e;
        return call('/functions/v1/accounts', { reset: made.id });
      });
      out.push({ staff: s, password, error: '' });
    } catch (e) { out.push({ staff: s, password: '', error: (e as Error).message }); }
  }
  return out;
}
