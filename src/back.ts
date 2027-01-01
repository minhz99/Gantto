// Bấm lùi trang lúc đang mở hộp thoại hoặc menu thì ở lại trang, chỗ đó làm như khi bấm Escape: đóng lại, hoặc hỏi nếu có phần chưa lưu.

/** Mỗi trang đã qua mang số thứ tự, nhờ vậy phân biệt được lùi hoặc tiến với mở một trang mới. */
let here = 0;
const number = () => (history.state as { at?: number } | null)?.at;
const mark = (at: number) => { here = at; history.replaceState({ at }, ''); };

export function keepPage(e: HashChangeEvent) {
  const at = number(), by = here - (at ?? here), open = document.querySelector('[role=menu]') ?? document.querySelector<HTMLDialogElement>('dialog.lock[open]') ?? [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
  if (at === undefined) return mark(here + 1);
  if (by && !open) { here = at; return; }
  // Còn lại là vừa quay về trang cũ, hoặc đang rời trang mà hộp thoại còn mở.
  e.stopImmediatePropagation();
  if (!by || !open) return;
  history.go(by);
  if (open.dispatchEvent(new Event('cancel', { cancelable: true })) && open instanceof HTMLDialogElement) open.close();
}
/** Gọi một lần lúc mở phần mềm. Nghe trước mọi nơi khác, để không nơi nào kịp đổi trang. */
export function watchBack() {
  mark(number() ?? 0);
  addEventListener('hashchange', keepPage, true);
}
