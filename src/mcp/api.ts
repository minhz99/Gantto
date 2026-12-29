// Cách hàm mcp đọc và ghi dữ liệu: gọi đúng các hàm mà Gantto gọi (pull, save), bằng token của người đang dùng Claude.
// Mọi quyền vẫn do RLS trong database quyết định, giống hệt khi người đó mở Gantto.
import type { Change } from '../changes';
import type { Settings } from '../types';
import type { Company } from './tools';

export interface Me { name: string; person: string; role: string }
export interface Api {
  /** null là không dùng được nữa: phiên đã bị ngắt, tài khoản bị khoá, hoặc phải đổi mật khẩu tạm. */
  me(): Promise<Me | null>;
  /** Ghi phiên đang dùng là phiên của Claude, để người dùng tự ngắt được trong Gantto. */
  begin(): Promise<void>;
  pull(): Promise<unknown>;
  save(changes: Change[]): Promise<unknown>;
  /** Hai hàm dưới chỉ dành cho quản trị. Phiên MCP của quản trị không gọi được pull và save. */
  company(): Promise<Company>;
  /** `types` là các dự án đổi tên loại hình theo. */
  saveCompany(before: Settings | null, after: Settings, types: { id: string; before: string; after: string }[]): Promise<unknown>;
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
    if (code === 'PT409' || message === 'conflict') return 'Mục này vừa được người khác sửa. Hãy đọc lại rồi làm lại.';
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
    me: async () => (await rpc('claude_me') as Me | null) ?? null,
    async begin() { await rpc('claude_begin'); },
    // Không tải chấm công vì không công cụ nào dùng. Database chưa nâng cấp thì chưa có hàm này, tải như cũ.
    pull: () => rpc('claude_pull').catch(e => { if (e instanceof ApiError && e.code === 'PGRST202') return rpc('pull'); throw e; }),
    save: changes => rpc('save', { changes }),
    company: () => rpc('claude_company') as Promise<Company>,
    saveCompany: (before, after, types) => rpc('claude_settings', { before, after, types }),
  };
}
