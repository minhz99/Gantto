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
export function linkOf(code: string): Link | null {
  const m = /^QLDA-([a-z0-9]{20})\.([\w-]+)$/.exec(code.trim());
  const link = m && { url: `https://${m[1]}.supabase.co`, key: `sb_publishable_${m[2]}` };
  return good(link) ? link : null;
}
