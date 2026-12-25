// Những gì store.ts cần từ nơi lưu dùng chung. Có hai bản: http.ts (máy chủ trong server/) và cloud.ts (Supabase).
import type { User } from './access';
import type { Change } from './changes';
import type { Notices } from './notices';
import type { Db } from './types';

declare global {
  /** Khác null khi bản này được dựng để nối Supabase, xem vite.config.ts. */
  const __VERSION__: string;
  const __CLOUD__: { target: 'app' | 'web'; url: string; key: string } | null;
}
export const CLOUD = __CLOUD__;
/** Ứng dụng .exe, không phải trang web. */
export const DESKTOP = CLOUD?.target === 'app' && '__TAURI_INTERNALS__' in window;

export interface Account extends User { active: boolean }

export interface Listener {
  version(seq: number): void;
  /** Quyền của tài khoản này vừa đổi. Chuỗi rỗng là không rõ của ai. */
  account(id: string): void;
  down(): void;
}
export interface Backend {
  me(): Promise<{ user: User | null; setup: '' | 'here' | 'elsewhere' }>;
  /** `since` và `base` là bản đang có, để chỉ phải tải phần mới. */
  load(since: number, base: Db): Promise<{ seq: number; db: Db }>;
  save(changes: Change[]): Promise<{ from: number; seq: number; saved: Change[] }>;
  /** Trả về hàm ngừng nghe. */
  listen(on: Listener): () => void;
  setup(name: string, username: string, password: string): Promise<void>;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  password(current: string, next: string): Promise<void>;
  users(): Promise<Account[]>;
  /** Trả về mật khẩu tạm. */
  createUser(u: Account): Promise<string>;
  updateUser(u: Account): Promise<void>;
  resetPassword(id: string): Promise<string>;
  /** Người khác vừa đổi gì ở dự án của mình, và đã xem tới đâu. */
  notices(): Promise<Notices>;
  seen(upto: number): Promise<void>;
  /** Người lạ có tự đăng ký được không. */
  openSignup(): Promise<boolean>;
}

/** status 0 nghĩa là không tới được nơi lưu. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
