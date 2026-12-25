// Phần chỉ có trong ứng dụng .exe: thông báo của Windows và chạy nền ở khay hệ thống.
import { DESKTOP } from './backend';

const KEY = 'quan-ly-du-an/chay-nen', TRAY = 'chinh';
/** Đóng cửa sổ thì ẩn xuống khay thay vì thoát. Đặt theo máy vì khay có từ trước khi đăng nhập. */
export const inBackground = () => localStorage.getItem(KEY) === '1';

async function show() {
  const w = (await import('@tauri-apps/api/window')).getCurrentWindow();
  await w.show();
  await w.unminimize();
  await w.setFocus();
}

let stop: (() => void) | null = null;
async function start() {
  if (stop) return;
  const [{ getCurrentWindow }, { TrayIcon }, { Menu }, { defaultWindowIcon }] = await Promise.all([
    import('@tauri-apps/api/window'), import('@tauri-apps/api/tray'), import('@tauri-apps/api/menu'), import('@tauri-apps/api/app')]);
  const w = getCurrentWindow();
  await TrayIcon.removeById(TRAY).catch(() => {}); // trang vừa tải lại thì biểu tượng cũ còn đó
  await TrayIcon.new({
    id: TRAY, tooltip: 'Quản lý dự án', icon: (await defaultWindowIcon()) ?? undefined, showMenuOnLeftClick: false,
    menu: await Menu.new({ items: [{ id: 'mo', text: 'Mở', action: () => void show() }, { id: 'thoat', text: 'Thoát', action: () => void w.destroy() }] }),
    action: e => { if (e.type === 'Click' && e.button === 'Left' && e.buttonState === 'Up') void show(); },
  });
  // Chỉ chặn nút đóng khi đã có biểu tượng ở khay, để không bao giờ có cửa sổ ẩn mà không mở lại được.
  stop = await w.onCloseRequested(e => { e.preventDefault(); void w.hide(); });
}

/** Gọi một lần lúc mở ứng dụng. */
export async function startDesktop() {
  if (!DESKTOP) return;
  const { onAction } = await import('@tauri-apps/plugin-notification');
  await onAction(() => void show()).catch(() => {});
  if (inBackground()) await start();
}

export async function setBackground(on: boolean) {
  const auto = await import('@tauri-apps/plugin-autostart');
  if (on) { await start(); await auto.enable(); localStorage.setItem(KEY, '1'); return; }
  localStorage.removeItem(KEY);
  stop?.();
  stop = null;
  await (await import('@tauri-apps/api/tray')).TrayIcon.removeById(TRAY).catch(() => {});
  if (await auto.isEnabled()) await auto.disable();
}

export async function notifyDesktop(m: { title: string; body: string }) {
  if (DESKTOP) (await import('@tauri-apps/plugin-notification')).sendNotification(m);
}
