// Thông báo đẩy trên bản web: đăng ký với trình duyệt, gửi đăng ký lên Supabase. Phần gửi nằm ở src/push, xem docs/thong-bao.md.
import { installed, wayOf } from './addtohome';
import type { PushPrefs } from './backend';
import { b64url, unb64url } from './push/webpush';
import { backend } from './store';

/** Service worker giúp mở trang lúc mất mạng và nhận thông báo, xem src/sw.js. */
export function startWorker() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const start = () => void navigator.serviceWorker.register('./sw.js').catch(() => {});
  // root.tsx được nạp sau main.tsx nên trang thường đã tải xong trước khi tới đây.
  if (document.readyState === 'complete') start(); else addEventListener('load', start);
}

/** Vì sao chưa nhận thông báo được trên máy này. `ok` là được. */
export type Can = 'ok' | 'inside' | 'ios-home' | 'old' | 'denied';
export function canPush(agent = navigator.userAgent): Can {
  const way = wayOf(agent);
  if (way === 'inside') return 'inside';
  if (way === 'ios' && !installed()) return 'ios-home';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'old';
  return Notification.permission === 'denied' ? 'denied' : 'ok';
}

const current = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;
/** Mạng yếu lúc mở trang thì service worker chưa cài xong, và `ready` không bao giờ trả lời. Đăng ký lại rồi chờ có hạn. */
async function worker() {
  const late = new Error('Trang chưa tải xong phần nhận thông báo. Kiểm tra mạng rồi thử lại.');
  if (!await navigator.serviceWorker.register('./sw.js').catch(() => navigator.serviceWorker.getRegistration())) throw late;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = new Promise<never>((_, no) => { timer = setTimeout(() => no(late), 15_000); });
  return Promise.race([navigator.serviceWorker.ready, wait]).finally(() => clearTimeout(timer));
}
/** Trình duyệt trả về base64 có thể kèm dấu "=", database chỉ nhận dạng không có. */
const clean = (s: string | undefined) => b64url(unb64url(s ?? ''));
function partsOf(sub: PushSubscription) {
  const j = sub.toJSON();
  return { endpoint: sub.endpoint, p256dh: clean(j.keys?.p256dh), auth: clean(j.keys?.auth) };
}

/** Phải gọi ngay trong lúc người dùng bấm, vì trình duyệt chỉ hỏi quyền khi đó. */
export async function turnOn(key: string, prefs: PushPrefs) {
  const asked = Notification.requestPermission();
  if (await asked !== 'granted') throw new Error('Chưa được phép hiện thông báo. Bấm Cho phép khi trình duyệt hỏi, hoặc mở cài đặt trang web để cho phép.');
  const reg = await worker();
  let sub = await reg.pushManager.getSubscription();
  // Đăng ký theo khoá cũ thì không nhận được nữa.
  if (sub && clean(b64url(new Uint8Array(sub.options.applicationServerKey ?? new ArrayBuffer(0)))) !== key) { await sub.unsubscribe().catch(() => {}); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64url(key) }).catch(() => { throw new Error('Trình duyệt không đăng ký được thông báo. Kiểm tra mạng rồi thử lại.'); });
  await (await backend).pushJoin(partsOf(sub), prefs);
}
export async function turnOff() {
  await (await backend).pushLeave();
  await (await current())?.unsubscribe().catch(() => {});
}
/** Mỗi lần mở trang: trình duyệt tự đổi đăng ký thì gửi lại, giữ nguyên giờ báo. Không bao giờ tự hỏi quyền. */
export async function keepUp() {
  if (canPush() !== 'ok' || Notification.permission !== 'granted') return;
  const b = await backend, [mine, sub] = await Promise.all([b.pushMine(), current()]);
  if (mine && sub && sub.endpoint !== mine.endpoint) await b.pushJoin(partsOf(sub), mine);
}
