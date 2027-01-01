// Những gì store.ts cần từ nơi lưu dùng chung. Bản nối Supabase nằm ở cloud.ts.
import type { User } from './access';
import type { Change } from './changes';
import type { Staff } from './backup';
import { linkOf, savedLink } from './connection';
import type { Health } from './health';
import type { HistoryApi } from './history';
import type { BackupKey } from './vault';
import type { Notices } from './notices';
import type { Use } from './storage';
import type { DocsApi } from './transfer';
import type { Db, Site } from './types';

declare global {
  /** Khác null khi bản này được dựng để nối Supabase, xem vite.config.ts. */
  const __VERSION__: string;
  /** `fixed`: luôn dùng địa chỉ gắn sẵn. Ứng dụng .exe thì đọc địa chỉ đã lưu trên máy, xem connection.ts. */
  const __CLOUD__: { target: 'app' | 'web'; url: string; key: string; fixed: boolean } | null;
  /** 'staff' là Gantto, 'admin' là Gantto Admin, 'all' là các bản xem thử có đủ cả hai phần. So sánh thẳng với hằng này thì phần thừa không vào bản dựng. */
  const __EDITION__: 'staff' | 'admin' | 'all';
  /** Bản nâng cấp database mới nhất mà ứng dụng này cần. */
  const __SCHEMA__: string;
  /** Bản xem thử trên web, dữ liệu giả, không nối tới đâu. */
  const __PREVIEW__: boolean;
  /** Bản xem thử theo tài khoản, xem demo.ts. */
  const __DEMO__: boolean;
  /** Bản web. Dùng chung phần của nhân viên nên __EDITION__ là 'staff'. */
  const __WEB__: boolean;
}
export const APP = __EDITION__ === 'admin' ? 'Gantto Admin' : 'Gantto';
/** Bản web đọc mã công ty mà Gantto Admin đã điền vào trang, xem site.ts. */
const inPage = () => linkOf(document.querySelector<HTMLMetaElement>('meta[name=cong-ty]')?.content ?? '');
const link = __CLOUD__ && (__CLOUD__.fixed ? __CLOUD__ : (__WEB__ ? inPage() : null) ?? savedLink());
export const CLOUD = __CLOUD__ && { target: __CLOUD__.target, url: link?.url ?? '', key: link?.key ?? '' };
/** Ứng dụng .exe, không phải trang web. */
export const DESKTOP = CLOUD?.target === 'app' && '__TAURI_INTERNALS__' in window;

export interface Account extends User { active: boolean; /** Mật khẩu tạm đã quá hạn. */ expired?: boolean }

export interface Snapshot { id: number; at: string; kind: 'auto' | 'manual' | 'before'; projects: number; people: number }

/** Mã QR đang hiện: điện thoại nào vừa quét, số để so hai màn hình. */
export interface Pairing { device: string; number: string; allowed: boolean }
export interface Phone { id: string; device: string; at: string }
/** `morning` là giờ báo mốc cần lo, `remind` là nhắc lúc 17:30 nếu chưa chấm công. */
export interface PushPrefs { morning: number; remind: boolean }

interface Listener {
  version(seq: number): void;
  /** Quyền của tài khoản này vừa đổi. Chuỗi rỗng là không rõ của ai. */
  account(id: string): void;
  /** Có máy gọi máy lưu hồ sơ hoặc có câu trả lời, hoặc danh sách hồ sơ vừa đổi. */
  files(kind: 'goi' | 'ho-so'): void;
  down(): void;
}
export interface Backend extends DocsApi, HistoryApi {
  /** `other`: tên máy khác đang giữ tài khoản quản trị. Kèm `user` là máy này đang bị chặn, không kèm là vừa bị máy đó thay. */
  me(): Promise<{ user: User | null; upgrade: boolean; other?: string }>;
  /** Tên máy vừa thay máy này ở tài khoản quản trị, rỗng là không có. Còn nhớ tới lần đăng nhập kế tiếp, vì lời gọi biết tên có thể về sau lời gọi báo hết phiên. */
  takenBy?(): string;
  /** Chuyển tài khoản quản trị sang máy này, mọi máy khác bị đăng xuất. */
  takeSeat(): Promise<void>;
  /** `since` và `base` là bản đang có, để chỉ phải tải phần mới. */
  load(since: number, base: Db): Promise<{ seq: number; db: Db; whole?: boolean }>;
  /** Mốc khảo sát của mọi dự án, kể cả dự án tài khoản này không được xem. */
  surveys(): Promise<Site[]>;
  save(changes: Change[]): Promise<{ from: number; seq: number; saved: Change[] }>;
  /** `me` là tài khoản màn hình đang theo, máy chủ có khác thì báo `account`. Trả về hàm ngừng nghe. */
  listen(on: Listener, me: User): () => void;
  /** Không tới được nơi lưu là vì dự án Supabase đang tạm dừng. */
  asleep(): Promise<boolean>;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  password(current: string, next: string): Promise<void>;
  /** Báo lỗi nếu không đúng mật khẩu của người đang đăng nhập. */
  check(password: string): Promise<void>;
  /** Đăng xuất tài khoản này ở mọi máy khác. */
  leaveOthers(): Promise<void>;
  /** Hỏi lại mật khẩu, để máy bỏ quên đang mở không chuyển được. */
  /** Mời người sẽ làm quản trị bằng một tài khoản mới, trả về mật khẩu tạm. `password` là của quản trị hiện tại. */
  handOver(to: { name: string; username: string }, password: string): Promise<string>;
  cancelHandOver(): Promise<void>;
  users(): Promise<Account[]>;
  /** Trả về mật khẩu tạm. */
  createUser(u: Account): Promise<string>;
  updateUser(u: Account): Promise<void>;
  resetPassword(id: string): Promise<string>;
  /** Người khác vừa đổi gì ở dự án của mình, và đã xem tới đâu. */
  notices(): Promise<Notices>;
  seen(upto: number): Promise<void>;
  /** Các bản sao lưu nằm trong database, mới nhất ở trên. */
  snapshots(): Promise<Snapshot[]>;
  /** `before`: chụp ngay trước khi khôi phục. */
  takeSnapshot(before: boolean): Promise<void>;
  readSnapshot(id: number): Promise<unknown>;
  /** Khoá của công ty để mã hoá file sao lưu, null là chưa tạo. */
  backupKey(): Promise<BackupKey | null>;
  /** Đổi khoá đang có thì phải kèm mật khẩu của quản trị. */
  setBackupKey(k: BackupKey, password?: string): Promise<void>;
  /** Tài khoản đang dùng, đi kèm file sao lưu. */
  backupStaff(): Promise<Staff[]>;
  /** Dung lượng database, chỉ quản trị xem được. */
  storageUse(): Promise<Use>;
  /** Sao lưu đêm và thông báo đẩy còn chạy không, chỉ quản trị xem được. */
  health(): Promise<Health>;
  /** Địa chỉ bản web của công ty, rỗng là chưa có. */
  siteAddress(): Promise<string>;
  setSiteAddress(url: string): Promise<void>;
  /** Trên Gantto: mở mã QR, xem ai quét, trả lời. null là mã hết hạn hoặc đã dùng xong. */
  pairStart(code: string): Promise<string>;
  pairState(pair: string): Promise<Pairing | null>;
  pairAnswer(pair: string, number: string, allow: boolean): Promise<void>;
  phones(): Promise<Phone[]>;
  dropPhone(id: string): Promise<void>;
  /** Số kết nối Claude đang mở của chính mình, và ngắt tất cả. Xem docs/mcp.md. */
  claudeCount(): Promise<number>;
  dropClaude(): Promise<void>;
  /** Trên điện thoại: báo đã quét, rồi hỏi tới khi được cho vào. `phone` là khoá riêng của lần nối này. */
  pairScan(code: string, phone: string, device: string): Promise<string>;
  pairEnter(code: string, phone: string): Promise<'wait' | 'gone' | 'in'>;
  setQuota(bytes: number): Promise<void>;
  /** Thông báo đẩy, chỉ trên điện thoại đã nối. Khoá rỗng là quản trị chưa bật. Xem docs/thong-bao.md. */
  pushKey(): Promise<string>;
  pushMine(): Promise<PushPrefs & { endpoint: string } | null>;
  pushJoin(t: { endpoint: string; p256dh: string; auth: string }, prefs: PushPrefs): Promise<void>;
  pushLeave(): Promise<void>;
  /** Gửi thử một thông báo về chính điện thoại này. */
  pushTest(): Promise<void>;
  /** Người lạ có tự đăng ký được không. */
  openSignup(): Promise<boolean>;
}

export const WRONG_PASSWORD = 'Mật khẩu hiện tại không đúng.';
/** status 0 nghĩa là không tới được nơi lưu. */
export class ApiError extends Error {
  status: number;
  /** Mã lỗi của Postgres khi cần phân biệt: 57014 là câu lệnh chạy quá lâu, 25006 là database đang chỉ cho đọc. */
  code: string;
  constructor(status: number, message: string, code = '') { super(message); this.status = status; this.code = code; }
}
/** Database đầy gần hết chỗ thì Supabase chỉ cho đọc. */
export const FULL = 'Database của công ty gần đầy nên Supabase chỉ cho xem, chưa lưu được thay đổi. Thay đổi vẫn giữ trên máy này và tự gửi khi có chỗ. Báo quản trị mở trang Lưu trữ trong Gantto Admin để dọn chỗ hoặc nâng gói Supabase.';
/** Một lần lưu chạy quá giới hạn thời gian của Supabase. */
export const SLOW = 'Supabase dừng lần lưu này vì chạy quá lâu, thay đổi này chưa được lưu. Hãy thử lại sau ít phút.';
