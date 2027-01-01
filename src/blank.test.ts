// @vitest-environment happy-dom
import { assert, beforeEach, test } from 'vitest';
import { sayOf, watchBlank } from './blank';

watchBlank();
beforeEach(() => { document.body.innerHTML = '<form><input id="a" required><input id="b" type="number" max="0.5" value="2"><input id="c" required pattern=".*\\S.*" title="Tên phải có ít nhất một chữ" value=" "><select id="d" required><option value=""></option></select></form>'; });
const at = (id: string) => document.getElementById(id) as HTMLInputElement;

test('ô bỏ trống, số quá lớn, chưa đúng dạng: câu báo bằng tiếng Việt', () => {
  assert.deepEqual(['a', 'b', 'c', 'd'].map(id => sayOf(at(id))), ['Nhập ô này.', 'Lớn nhất là 0,5.', 'Tên phải có ít nhất một chữ.', 'Chọn một mục trong danh sách.']);
});

test('câu đã đặt được gỡ khi gõ tiếp hoặc bấm lại, ô có câu báo riêng thì giữ nguyên', () => {
  const a = at('a'), b = at('b');
  assert.isFalse(a.checkValidity());
  assert.equal(a.validationMessage, 'Nhập ô này.');
  a.value = 'Khảo sát';
  a.dispatchEvent(new Event('input', { bubbles: true }));
  assert.isTrue(a.checkValidity());
  b.setCustomValidity('Ngày không đúng');
  b.checkValidity();
  b.dispatchEvent(new Event('click', { bubbles: true }));
  assert.equal(b.validationMessage, 'Ngày không đúng');
});
