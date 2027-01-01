// Nút vừa bấm biến mất thì trình duyệt bỏ con trỏ về đầu trang, trình đọc màn hình mất chỗ. Đưa con trỏ về phần ngay sau chỗ đó, không có thì về khung gần nhất còn lại.
const AFTER_MS = 80; // chờ các chỗ tự đặt con trỏ làm xong trước

export function watchFoothold() {
  let at: Element | null = null, around: Element[] = [], held: HTMLElement | null = null;
  const release = () => { held?.removeAttribute('tabindex'); held?.removeAttribute('data-held'); held = null; };
  addEventListener('focusin', e => {
    if (e.target === held) return;
    release();
    at = e.target as Element;
    around = [];
    for (let p = at.parentElement; p && p !== document.body; p = p.parentElement) around.push(p);
  });
  // Bấm chuột ra chỗ khác là người dùng tự rời đi.
  addEventListener('pointerdown', e => { if (!at?.contains(e.target as Node)) at = null; }, true);
  new MutationObserver(list => {
    const was = at;
    if (!was || was.isConnected) return;
    const cut = list.find(r => [...r.removedNodes].some(x => x.contains(was)));
    // Không đặt thẳng vào một nút khác: đang giữ phím Enter thì nút đó bị bấm theo.
    const beside = [cut?.nextSibling, cut?.previousSibling].filter((x): x is HTMLElement => x instanceof HTMLElement && !x.matches('button, a, input, select, textarea, summary, label'));
    setTimeout(() => {
      if (at !== was) return;
      at = null;
      if (document.activeElement && document.activeElement !== document.body) return;
      const open = [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1);
      const near = [...beside, ...around].find(x => x.isConnected && (!open || open.contains(x)) && x.matches('main *, dialog, dialog *'));
      const to = (near ?? open ?? document.querySelector('main')) as HTMLElement | null;
      if (!to) return;
      if (!to.hasAttribute('tabindex')) { to.tabIndex = -1; to.dataset.held = ''; held = to; }
      to.focus({ preventScroll: true });
    }, AFTER_MS);
  }).observe(document, { childList: true, subtree: true });
}
