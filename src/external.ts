import { CLOUD, DESKTOP } from './backend';
import { refOf } from './connection';
import { apiCall, type Call } from './install';

export const TOKENS = 'https://supabase.com/dashboard/account/tokens', SIGN_UP = 'https://supabase.com/dashboard/sign-up';
const DASHBOARD = 'https://supabase.com/dashboard';
/** Nơi tải bộ cài, để gửi kèm lời mời nhân viên. */
export const RELEASES = 'https://github.com/minhz99/Gantto/releases/latest';

/** Trang của đúng dự án công ty đang dùng, nơi có nút Resume project. */
export const projectPage = () => `${DASHBOARD}/project/${refOf(CLOUD?.url ?? '')}`;

export const browse = async (url: string) => { if (DESKTOP) await (await import('@tauri-apps/plugin-opener')).openUrl(url); else window.open(url, '_blank', 'noopener'); };
/** Trong ứng dụng .exe phải gọi qua Rust, vì API quản lý không cho trang web gọi thẳng. */
export const caller = async (token: string): Promise<Call> => apiCall(token.trim(), DESKTOP ? (await import('@tauri-apps/plugin-http')).fetch : (...a) => fetch(...a));
