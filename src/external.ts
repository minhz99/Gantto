import { DESKTOP } from './backend';
import { apiCall, type Call } from './install';

export const TOKENS = 'https://supabase.com/dashboard/account/tokens', SIGN_UP = 'https://supabase.com/dashboard/sign-up', DASHBOARD = 'https://supabase.com/dashboard';
/** Nơi tải bộ cài, để gửi kèm lời mời nhân viên. */
export const RELEASES = 'https://github.com/minhz99/quan-ly-du-an-cai-dat';
/** Bấm là tải ngay. Tên file không có số phiên bản nên lời mời cũ vẫn tải được bản mới nhất, xem scripts/publish.sh. */
export const DOWNLOAD = 'https://raw.githubusercontent.com/minhz99/quan-ly-du-an-cai-dat/main/quan-ly-du-an-setup.exe';

export const browse = async (url: string) => { if (DESKTOP) await (await import('@tauri-apps/plugin-opener')).openUrl(url); else window.open(url, '_blank', 'noopener'); };
/** Trong ứng dụng .exe phải gọi qua Rust, vì API quản lý không cho trang web gọi thẳng. */
export const caller = async (token: string): Promise<Call> => apiCall(token.trim(), DESKTOP ? (await import('@tauri-apps/plugin-http')).fetch : (...a) => fetch(...a));
