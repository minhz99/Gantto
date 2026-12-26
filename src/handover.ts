// Chuyển máy quản trị từ Gantto sang Gantto Admin: cài đặt trên máy và phiên đăng nhập đi qua file, phần đọc ghi ở src-tauri/src/handover.rs.
// Chạy trước mọi phần khác (xem main.tsx) nên không được dùng tới backend.ts hay store.ts.
const OWN = 'quan-ly-du-an/', LINK = `${OWN}ket-noi`, HUB = `${OWN}may-luu-ho-so`, BACK = `${OWN}chay-nen`;
const DONE = `${OWN}da-ban-giao`, SESSION = /^sb-[a-z0-9]+-auth-token$/;
/** Chỉ có nghĩa với riêng từng ứng dụng, không mang theo. */
const STAY = [DONE, `${OWN}tu-cap-nhat`, `${OWN}tu-cai-admin`];

/** Gantto gửi. `session` là dấu của phiên đăng nhập đi kèm, rỗng là chỉ gửi cài đặt. */
export interface Offer { at: string; items: Record<string, string>; session: string; autostart: boolean }
/** Gantto Admin trả lời. */
export interface Taken { at: string; session: string; /** Đã nhận cài đặt của máy. */ used?: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { keys(): string[] };
const local: Store = { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k), keys: () => Object.keys(localStorage) };

const markOf = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
const parse = <T,>(text: string | null): T | null => { try { return JSON.parse(text ?? 'null') as T | null; } catch { return null; } };

export async function pack(session: boolean, autostart: boolean, at: string, s: Store = local): Promise<Offer> {
  const items: Record<string, string> = {};
  let mark = '';
  for (const k of s.keys()) {
    const v = s.getItem(k);
    if (v === null) continue;
    if (session && SESSION.test(k)) { items[k] = v; mark = await markOf(v); } else if (k.startsWith(OWN) && !STAY.includes(k)) items[k] = v;
  }
  return { at, items, session: mark, autostart };
}

/** Gantto Admin nhận. Không ghi đè thứ đã có, và máy đang quản trị công ty khác thì không trộn vào. Trả về có dùng gói này không. */
export function unpack(o: Offer, s: Store = local): boolean {
  const link = s.getItem(LINK);
  if (link !== null && o.items[LINK] !== link) return false;
  for (const [k, v] of Object.entries(o.items)) if ((k.startsWith(OWN) || SESSION.test(k)) && s.getItem(k) === null) s.setItem(k, v);
  return true;
}

/** Gantto bỏ phiên đã giao, vì hai ứng dụng dùng chung một phiên thì Supabase đóng cả hai. Không báo cho Supabase, kẻo Gantto Admin cũng bị đăng xuất.
    Trả về true khi vừa thôi làm máy lưu hồ sơ. */
export async function settleStaff(given: Taken | null, s: Store = local): Promise<boolean> {
  if (!given) return false;
  if (given.session) for (const k of s.keys()) if (SESSION.test(k) && await markOf(s.getItem(k) ?? '') === given.session) s.removeItem(k);
  if (!given.used || s.getItem(DONE) === given.at) return false;
  s.setItem(DONE, given.at);
  const hub = s.getItem(HUB) !== null;
  if (hub) { s.setItem(`${OWN}da-chon-mo-cung`, '1'); s.removeItem(HUB); s.removeItem(BACK); }
  return hub;
}

// ---------- Trong ứng dụng .exe ----------

interface State { /** Gantto Admin đang có trên máy. */ admin: boolean; offer: string | null; taken: string | null }
const call = async <T,>(name: string, args?: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(name, args);
const state = () => call<State>('handover');
const autostart = () => import('@tauri-apps/plugin-autostart');

/** Gọi một lần trước khi phần mềm nạp. */
export async function prepare() {
  if (!('__TAURI_INTERNALS__' in window)) return;
  if (__EDITION__ === 'admin') {
    const o = parse<Offer>((await state()).offer);
    if (!o?.items) return;
    const used = unpack(o);
    // Bộ nhớ của trang chỉ xuống đĩa sau vài giây. Xoá gói sớm mà mất điện thì mất cả hai nơi.
    setTimeout(() => void call('accept', { text: JSON.stringify({ at: o.at, session: used ? o.session : '', used } satisfies Taken) }).catch(() => {}), 10_000);
    if (used && o.autostart) await (await autostart()).enable().catch(() => {});
  }
  if (__EDITION__ === 'staff') {
    const s = await state(), taken = parse<Taken>(s.taken), offer = parse<Offer>(s.offer);
    // Gói đã gửi mà Gantto Admin vừa cài xong chưa kịp trả lời thì phiên trong đó cũng coi như đã giao.
    if (s.admin && offer?.session) await settleStaff({ at: offer.at, session: offer.session });
    if (await settleStaff(taken)) { const a = await autostart(); if (await a.isEnabled()) await a.disable(); }
  }
}

export const hasAdmin = async () => (await state()).admin;
export const openAdmin = () => call<void>('open_admin');
let installing = false, last: Promise<void> = Promise.resolve();
/** Lần lượt từng gói, kẻo gói chỉ có cài đặt ghi đè gói có phiên. */
const send = (session: boolean) => (last = last.catch(() => {}).then(() => write(session)));
async function write(session: boolean) {
  const auto = await (await autostart()).isEnabled().catch(() => false);
  await call('offer', { text: JSON.stringify(await pack(session, auto, new Date().toISOString())) });
}
/** Để sẵn cài đặt, phòng khi người dùng tự cài Gantto Admin. Gói đang chờ có kèm phiên, hoặc đã giao rồi, thì để yên. */
export async function leaveSettings() {
  const s = await state();
  if (!installing && !(s.admin && (s.taken || parse<Offer>(s.offer)?.session))) await send(false);
}
export async function fetchAdmin(progress: (part: number) => void) {
  const { Channel, invoke } = await import('@tauri-apps/api/core'), on = new Channel<number>();
  on.onmessage = progress;
  await invoke('fetch_admin', { on });
}
/** Thành công thì Gantto đóng ngay trong lúc gọi, bộ cài mở Gantto Admin lên. */
export async function installAdmin(session: boolean) {
  installing = true;
  try {
    await send(session);
    await call('install_admin');
  } catch (e) { await send(false).catch(() => {}); throw e; } finally { installing = false; }
}
