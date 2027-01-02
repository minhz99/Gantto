// Vẽ giao diện lên một trang giả để kiểm thử. File dùng tới phải mở đầu bằng dòng `// @vitest-environment happy-dom`.
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, assert } from 'vitest';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// Trang thật đóng thì hẹn giờ của nó cũng dừng. Ở đây trang giả bị dọn mà hẹn giờ còn chạy thì báo lỗi lúc mọi test đã đạt.
const plain = globalThis.setTimeout, timers = new Set<ReturnType<typeof setTimeout>>();
globalThis.setTimeout = Object.assign((...a: Parameters<typeof plain>) => { const t = plain(...a); timers.add(t); return t; }, plain);
afterAll(() => timers.forEach(t => clearTimeout(t)));

const roots: Root[] = [];
afterEach(() => { act(() => roots.splice(0).forEach(r => r.unmount())); document.body.replaceChildren(); });

/** Trả về hàm vẽ lại với nội dung khác. */
export function show(ui: ReactNode): (next: ReactNode) => void {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at);
  roots.push(root);
  const draw = (x: ReactNode) => act(() => root.render(x));
  draw(ui);
  return draw;
}
const said = (el: Element) => el.getAttribute('aria-label') ?? el.textContent ?? '';
export const buttons = () => [...document.querySelectorAll('button')].map(said);
export function button(name: string): HTMLButtonElement {
  const all = [...document.querySelectorAll('button')].filter(b => said(b) === name);
  assert.equal(all.length, 1, `cần đúng một nút "${name}", đang có: ${buttons().join(', ')}`);
  return all[0];
}
/** Ô nhập theo nhãn. */
export function field(name: string): HTMLInputElement {
  const all = [...document.querySelectorAll('input, select, textarea')].filter(x => (x.getAttribute('aria-label') ?? x.closest('label, .field')?.textContent ?? '').startsWith(name));
  assert.equal(all.length, 1, `cần đúng một ô "${name}"`);
  return all[0] as HTMLInputElement;
}
/** Bấm chuột: con trỏ vào nút rồi mới bấm, như trình duyệt. */
export const click = (el: HTMLElement) => act(() => { el.focus(); el.click(); });
/** Cú thứ hai của bấm đúp, trúng nút vừa hiện ra ở đúng chỗ đó. */
export const clickAgain = (el: HTMLElement) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 })); });
export const press = (key: string) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
/** Gõ thay cho nội dung đang có. Ghi qua hàm gốc của ô nhập, nếu không React tưởng là chưa đổi. */
export const type = (el: HTMLInputElement, text: string) => act(() => {
  el.focus();
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, text);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
export const focused = () => { const el = document.activeElement; return !el || el === document.body ? 'trang' : said(el) || el.tagName; };
