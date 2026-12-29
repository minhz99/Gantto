// Phần chỉ có trong ứng dụng .exe: thông báo của Windows, mở cùng Windows và chạy nền ở khay hệ thống.
// Bản xem thử không có Windows nên chỉ nhớ lựa chọn.
import { APP, DESKTOP } from './backend';
import { store, stored, useWindowZoom } from './personal';

const BACK = 'quan-ly-du-an/chay-nen', SMALL = 'quan-ly-du-an/mo-thu-nho', AFTER = 'quan-ly-du-an/hien-sau-cap-nhat', INSTALLED = 'quan-ly-du-an/vua-cap-nhat', DEMO_AUTO = 'quan-ly-du-an/xem-thu-mo-cung', CHOSEN = 'quan-ly-du-an/da-chon-mo-cung', TRAY = 'chinh';
/** Đóng cửa sổ thì ẩn xuống khay thay vì thoát. Đặt theo máy vì khay có từ trước khi đăng nhập. */
export const inBackground = () => stored(BACK) === '1';
/** Mở cùng Windows thì nằm sẵn ở khay, không bật cửa sổ. */
export const startsSmall = () => stored(SMALL) !== '0';
const autostart = () => import('@tauri-apps/plugin-autostart');
export const opensWithWindows = async () => (DESKTOP ? (await autostart()).isEnabled() : stored(DEMO_AUTO) === '1');

async function show() {
  const w = (await import('@tauri-apps/api/window')).getCurrentWindow();
  await w.show();
  await w.unminimize();
  await w.setFocus();
}

let tray = false, stop: (() => void) | null = null;
/** Biểu tượng ở khay có khi cửa sổ có thể bị ẩn, để luôn mở lại được. */
async function arrange() {
  if (!DESKTOP) return;
  const back = inBackground(), need = back || (startsSmall() && await opensWithWindows());
  const [{ getCurrentWindow }, { TrayIcon }] = await Promise.all([import('@tauri-apps/api/window'), import('@tauri-apps/api/tray')]);
  const w = getCurrentWindow();
  if (need && !tray) {
    const [{ Menu }, { defaultWindowIcon }] = await Promise.all([import('@tauri-apps/api/menu'), import('@tauri-apps/api/app')]);
    await TrayIcon.removeById(TRAY).catch(() => {}); // trang vừa tải lại thì biểu tượng cũ còn đó
    await TrayIcon.new({
      id: TRAY, tooltip: APP, icon: (await defaultWindowIcon()) ?? undefined, showMenuOnLeftClick: false,
      menu: await Menu.new({ items: [{ id: 'mo', text: 'Mở', action: () => void show() }, { id: 'thoat', text: 'Thoát', action: () => void w.destroy() }] }),
      action: e => { if (e.type === 'Click' && e.button === 'Left' && e.buttonState === 'Up') void show(); },
    });
    tray = true;
  }
  // Chỉ chặn nút đóng khi đã có biểu tượng ở khay, để không bao giờ có cửa sổ ẩn mà không mở lại được.
  if (back && !stop) stop = await w.onCloseRequested(e => { e.preventDefault(); void w.hide(); });
  if (!back) { stop?.(); stop = null; }
  if (!need && tray) { tray = false; await TrayIcon.removeById(TRAY).catch(() => {}); }
}

/** Gọi một lần lúc mở ứng dụng. */
export async function startDesktop() {
  if (!DESKTOP) return;
  const [{ getCurrentWebview }, { getCurrentWindow }] = await Promise.all([import('@tauri-apps/api/webview'), import('@tauri-apps/api/window')]);
  useWindowZoom(f => void getCurrentWebview().setZoom(f).catch(() => {}));
  const { onAction } = await import('@tauri-apps/plugin-notification');
  await onAction(() => void show()).catch(() => {});
  await arrange().catch(() => {});
  // Windows luôn mở ở dạng ẩn. Người dùng không chọn thu nhỏ, hoặc khay hỏng, thì hiện cửa sổ lên.
  if (!tray || (!startsSmall() && !sessionStorage.getItem(SMALL))) await show();
  // Bộ cài mở lại ứng dụng với tham số của lần mở trước, có thể khác với lúc sắp cập nhật.
  const after = stored(AFTER);
  store(AFTER, null);
  if (after === '1') await show(); else if (after === '0' && tray) await getCurrentWindow().hide();
  sessionStorage.setItem(SMALL, '1'); // tải lại trang lúc đang ở khay thì không bật cửa sổ
}

/** Phần mềm vừa tự mở lại sau khi cài bản mới, chưa chắc có ai ngồi trước máy. */
export const justUpdated = (now = Date.now()) => { const gap = now - Number(stored(INSTALLED)); return gap >= 0 && gap < 15 * 60_000; };
/** Gọi ngay trước khi cài bản mới: cửa sổ đang hiện thì mở lại vẫn hiện, đang ở khay thì vẫn ở khay. */
export async function rememberWindow() {
  store(INSTALLED, String(Date.now()));
  const w = (await import('@tauri-apps/api/window')).getCurrentWindow();
  store(AFTER, await w.isVisible() && !await w.isMinimized() ? '1' : '0');
}

export async function setBackground(on: boolean) {
  store(BACK, on ? '1' : null);
  try { await arrange(); } catch (e) { store(BACK, on ? null : '1'); throw e; }
}
export async function setOpensWithWindows(on: boolean) {
  if (!DESKTOP) return store(DEMO_AUTO, on ? '1' : null);
  const auto = await autostart();
  if (on) await auto.enable(); else if (await auto.isEnabled()) await auto.disable();
  store(CHOSEN, '1');
  await arrange();
}
/** Gantto mở cùng Windows ngay từ đầu, để ngày nào cũng có máy nối tới Supabase. Chỉ đặt một lần, và không bật lại cho người đã tự tắt. */
export async function openByDefault() {
  if (!DESKTOP || __EDITION__ !== 'staff' || stored(CHOSEN)) return;
  if (await (await import('@tauri-apps/api/core')).invoke<boolean>('never_started')) await setOpensWithWindows(true);
  else store(CHOSEN, '1');
}
export async function setStartsSmall(on: boolean) {
  store(SMALL, on ? null : '0');
  await arrange();
}

export async function notifyDesktop(m: { title: string; body: string }) {
  if (DESKTOP) (await import('@tauri-apps/plugin-notification')).sendNotification(m);
}
