// Ứng dụng .exe dùng chung cho mọi công ty, nên địa chỉ Supabase nằm trên từng máy chứ không gắn vào bộ cài.
// Khoá ở đây là khoá công khai, quyền đọc dữ liệu do Postgres quyết định.
export interface Link { url: string; key: string }

const SAVED = 'quan-ly-du-an/ket-noi', PREFIX = 'QLDA-';
const HOSTED = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/;
export const refOf = (url: string) => HOSTED.exec(url)?.[1] ?? '';
const good = (v: unknown): v is Link => !!v && typeof v === 'object' && !!refOf(String((v as Link).url)) && /^sb_publishable_[\w-]{10,}$/.test(String((v as Link).key));

/** `built`: địa chỉ gắn sẵn lúc dựng. Máy đã đăng nhập bằng bản cũ thì giữ kết nối đó, máy mới thì chưa nối tới đâu. */
export function savedLink(built: Link, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Link | null {
  try {
    const v: unknown = JSON.parse(store.getItem(SAVED) ?? 'null');
    if (good(v)) return { url: v.url, key: v.key };
    if (good(built) && store.getItem(`sb-${refOf(built.url)}-auth-token`)) { store.setItem(SAVED, JSON.stringify(built)); return built; }
  } catch { /* bộ nhớ của máy bị chặn hoặc hỏng thì coi như chưa nối */ }
  return null;
}
export const saveLink = (link: Link) => localStorage.setItem(SAVED, JSON.stringify(link));
export const forgetLink = () => localStorage.removeItem(SAVED);

/** Mã để máy khác vào cùng công ty: địa chỉ và khoá công khai. */
export const codeOf = ({ url, key }: Link) => `${PREFIX}${refOf(url)}.${key.slice('sb_publishable_'.length)}`;
/** Nhận mã trần, hoặc cả tin nhắn mời có mã ở trong. */
export function linkOf(code: string): Link | null {
  const m = /(?:^|\s)QLDA-([a-z0-9]{20})\.([\w-]+)(?=\s|$)/.exec(code);
  const link = m && { url: `https://${m[1]}.supabase.co`, key: `sb_publishable_${m[2]}` };
  return good(link) ? link : null;
}

/** Email và mật khẩu tạm trong lời mời, xem src/invite.ts. Tin nhắn chép qua Zalo có thể mất xuống dòng. */
export interface Invite { email: string; password: string }
export function inviteIn(text: string): Invite | null {
  const email = /email\s+([^\s@,]+@[^\s@,]+\.[^\s@,]+)/i.exec(text)?.[1].replace(/\.+$/, ''), password = /mật khẩu tạm\s+([a-zA-Z0-9]{14})(?![a-zA-Z0-9])/i.exec(text.normalize('NFC'))?.[1];
  return email && password ? { email: email.toLowerCase(), password } : null;
}
/** Trang phải mở lại để nối vào công ty, nên lời mời được giữ qua đúng một lần mở rồi xoá. */
const INVITE = 'quan-ly-du-an/loi-moi';
export const keepInvite = (i: Invite) => sessionStorage.setItem(INVITE, JSON.stringify(i));
export function takeInvite(): Invite | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(INVITE) ?? 'null') as Invite | null;
    sessionStorage.removeItem(INVITE);
    return v && typeof v.email === 'string' && typeof v.password === 'string' ? v : null;
  } catch { return null; }
}
