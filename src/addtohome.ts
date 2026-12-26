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
export type Way = 'ios' | 'android' | 'inside' | 'desktop';
/** `inside` là đang mở trong Zalo, Facebook: ở đó không tạo ứng dụng được. */
export const wayOf = (agent: string): Way => (/Zalo|FBAN|FBAV|Messenger/i.test(agent) ? 'inside' : /iPhone|iPad/.test(agent) ? 'ios' : /Android/.test(agent) ? 'android' : 'desktop');
