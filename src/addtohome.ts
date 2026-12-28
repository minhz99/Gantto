// Đưa bản web ra màn hình chính như một ứng dụng.
import { useSyncExternalStore } from 'react';

interface Offer extends Event { prompt(): Promise<{ outcome: string }> }
let offer: Offer | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(f => f());
/** Trình duyệt chỉ báo một lần lúc mở trang, nên phải nghe từ đầu. */
export function watchInstall() {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e as Offer; tell(); });
  addEventListener('appinstalled', () => { offer = null; tell(); });
}
export const useOffer = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => offer);
export async function install(o: Offer) {
  await o.prompt();
  offer = null; // mỗi lời mời chỉ dùng được một lần
  tell();
}
/** Đang chạy như ứng dụng rồi. */
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
type Way = 'ios' | 'android' | 'inside' | 'desktop';
/** `inside` là đang mở trong Zalo, Facebook: ở đó không tạo ứng dụng được. */
/** iPad tự nhận là máy Mac, chỉ khác ở chỗ có màn cảm ứng nhiều điểm. */
const isPad = (agent: string, touches: number) => /Macintosh/.test(agent) && touches > 1;
export const wayOf = (agent: string, touches = navigator.maxTouchPoints ?? 0): Way => (/Zalo|FBAN|FBAV|Messenger/i.test(agent) ? 'inside' : /iPhone|iPad/.test(agent) || isPad(agent, touches) ? 'ios' : /Android/.test(agent) ? 'android' : 'desktop');
