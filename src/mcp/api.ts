// Cách hàm mcp đọc và ghi dữ liệu: gọi đúng các hàm mà Gantto gọi (pull, save), bằng token của người đang dùng Claude.
// Mọi quyền vẫn do RLS trong database quyết định, giống hệt khi người đó mở Gantto.
import type { Change } from '../changes';

export interface Me { name: string; person: string; role: string }
export interface Api {
  /** null là tài khoản không dùng được: bị khoá, chưa đổi mật khẩu tạm, hoặc không có dòng tài khoản. */
  me(): Promise<Me | null>;
  pull(): Promise<unknown>;
  save(changes: Change[]): Promise<unknown>;
}

/** Token hết hạn hoặc phiên đã bị đóng: Claude phải lấy token mới. */
export class AuthError extends Error {}
export class ApiError extends Error {
  code: string;
  constructor(message: string, code = '') { super(message); this.code = code; }
}

/** Lỗi từ database có câu tiếng Việt thì đưa nguyên câu đó, không thì nói chung chung. */
export function explain(e: unknown): string {
  if (e instanceof ApiError || (e && typeof e === 'object' && 'code' in e)) {
    const { code = '', message = '' } = e as { code?: string; message?: string };
    if (code === 'PT409' || message === 'conflict') return 'Mục này vừa được người khác sửa. Hãy đọc lại dự án rồi làm lại.';
    if (/[à-ỹ]/i.test(message)) return message;
    if (code === '42501') return 'Tài khoản của bạn không có quyền làm việc này.';
    if (code === '23514' || code === '23503' || code === '22023') return 'Dữ liệu không hợp lệ, database không nhận.';
  }
  return 'Gantto chưa lưu được. Hãy thử lại.';
}

/** Gọi API của Supabase (PostgREST) như ứng dụng Gantto. */
export function rest(url: string, key: string, jwt: string, send: typeof fetch = fetch): Api {
  const headers = { apikey: key, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' };
  async function call(path: string, init: RequestInit = {}) {
    const r = await send(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...init.headers } }).catch(() => null);
    if (!r) throw new ApiError('Không kết nối được máy chủ của Gantto.');
    const body = await r.json().catch(() => null) as any;
    if (r.status === 401) throw new AuthError('Phiên đăng nhập đã hết.');
    if (!r.ok) {
      if (body?.code === 'PGRST301' || body?.code === 'PGRST303') throw new AuthError('Phiên đăng nhập đã hết.');
      throw new ApiError(String(body?.message ?? `Lỗi ${r.status}`), String(body?.code ?? ''));
    }
    return body;
  }
  const rpc = (name: string, args: object = {}) => call(`rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });
  return {
    async me() {
      const role = await rpc('my_role') as string | null;
      if (!role) return null;
      const sub = JSON.parse(atob(jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).sub as string;
      const [row] = await call(`accounts?select=name,person&id=eq.${encodeURIComponent(sub)}`) as { name: string; person: string }[];
      return { name: row?.name ?? '', person: row?.person ?? '', role };
    },
    pull: () => rpc('pull'),
    save: changes => rpc('save', { changes }),
  };
}
