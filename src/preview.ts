// Supabase giả cho bản xem thử trên web: đi hết các bước cài mà không gửi gì ra ngoài.
import { InstallError, type Call } from './install';

export const SAMPLE_TOKEN = 'sbp_xem_thu';
const REF = 'xemthuxemthuxemthuxe';
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export function fakeCall(token: string): Call {
  let looks = 0;
  return async (method, path) => {
    await pause(500);
    if (token.trim() !== SAMPLE_TOKEN) throw new InstallError(401, 'Mã truy cập không đúng hoặc đã hết hạn. Quay lại trang Supabase, tạo mã mới rồi dán lại.');
    if (path.startsWith('/v1/organizations')) return method === 'POST' ? { slug: 'cong-ty-thu', name: '' } : [];
    if (path === '/v1/projects') return method === 'POST' ? { ref: REF } : [];
    if (path.includes('/health')) return [{ status: ++looks > 2 ? 'ACTIVE_HEALTHY' : 'COMING_UP' }];
    if (path.endsWith('/api-keys')) return [{ type: 'publishable', api_key: 'sb_publishable_xem_thu_khong_that' }];
    if (path.endsWith('/database/query')) return [{ ledger: false, taken: false, there: false, known: true }];
    return {};
  };
}
/** Máy chủ đăng nhập giả. Gọi `fetch` thật thì email và mật khẩu người xem gõ vào sẽ đi ra ngoài. */
export const fakeSend: typeof fetch = async () => { await pause(500); return Response.json({}); };
export const quickWait = () => pause(700);
