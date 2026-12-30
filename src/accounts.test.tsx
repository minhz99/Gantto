// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test } from 'vitest';
import { makeSeed } from './seed';
import { replaceAll } from './store';
import { button, click, field, show, type } from './testui';
import { Accounts } from './views/Accounts';

const pick = (name: string) => {
  const el = field('Là ai trong Nhân sự') as unknown as HTMLSelectElement;
  act(() => { el.value = [...el.options].find(o => o.text === name)!.value; el.dispatchEvent(new Event('change', { bubbles: true })); });
};

test('thêm tài khoản: chọn nhầm người rồi chọn lại thì họ tên đổi theo, tên tự gõ thì giữ', () => {
  act(() => replaceAll(makeSeed('2026-12-30')));
  show(<Accounts />);
  click(button('Thêm tài khoản'));
  pick('Trần Gia Bảo');
  assert.equal(field('Họ tên').value, 'Trần Gia Bảo');
  pick('Đỗ Khánh Lâm');
  assert.equal(field('Họ tên').value, 'Đỗ Khánh Lâm');
  pick('Không gắn với ai');
  assert.equal(field('Họ tên').value, 'Đỗ Khánh Lâm', 'bỏ gắn thì không xoá tên');
  pick('Trần Gia Bảo');
  assert.equal(field('Họ tên').value, 'Trần Gia Bảo');
  type(field('Họ tên'), 'Bảo kỹ thuật');
  pick('Đỗ Khánh Lâm');
  assert.equal(field('Họ tên').value, 'Bảo kỹ thuật');
});
