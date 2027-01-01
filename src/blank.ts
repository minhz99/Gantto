// Câu báo ở ô nhập của trình duyệt theo ngôn ngữ của Windows. Đổi sang tiếng Việt, kèm `title` nếu ô đó đã ghi cần gì.
const told = new Set<Control>();
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function sayOf(el: Control): string {
  const v = el.validity, n = (x: string) => x.replace('.', ',');
  if (v.valueMissing) return el instanceof HTMLSelectElement ? 'Chọn một mục trong danh sách.' : 'Nhập ô này.';
  if (v.badInput) return 'Nhập một số.';
  if (v.typeMismatch) return el.type === 'email' ? 'Email chưa đúng.' : 'Chưa đúng dạng.';
  if (v.patternMismatch) return el.title ? `${el.title}.` : 'Chưa đúng dạng.';
  if (el instanceof HTMLInputElement) {
    if (v.rangeUnderflow) return `Nhỏ nhất là ${n(el.min)}.`;
    if (v.rangeOverflow) return `Lớn nhất là ${n(el.max)}.`;
    if (v.stepMismatch) return 'Nhập số nguyên.';
  }
  if (v.tooShort) return `Cần ít nhất ${(el as HTMLInputElement).minLength} ký tự.`;
  return '';
}
export function watchBlank() {
  // Câu đã đặt phải gỡ trước lần kiểm kế tiếp, kẻo ô đúng rồi vẫn bị coi là sai.
  const clear = () => { for (const el of told) el.setCustomValidity(''); told.clear(); };
  addEventListener('invalid', e => {
    const el = e.target as Control;
    if (el.validity.customError) return; // ô tự có câu báo riêng
    const say = sayOf(el);
    if (!say) return;
    el.setCustomValidity(say);
    told.add(el);
  }, true);
  for (const on of ['input', 'change', 'click', 'keydown', 'submit']) addEventListener(on, clear, true);
}
