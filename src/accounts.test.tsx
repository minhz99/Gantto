// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { ApiError } from './backend';
import { makeSeed } from './seed';
import { replaceAll } from './store';
import { button, click, clickAgain, field, focused, show, type } from './testui';
import { Accounts } from './views/Accounts';

/** Những lần cấp lại mật khẩu máy chủ đã nhận. */
const resets = vi.hoisted(() => [] as string[]);
/** Các lần tạo tài khoản đang chờ máy chủ, gọi thì xong. */
const lose = vi.hoisted(() => ({ now: false }));
const made = vi.hoisted(() => [] as (() => void)[]);
const asked = vi.hoisted(() => [] as { person: string }[]);
vi.mock('./store', async load => ({
  ...await load<typeof import('./store')>(),
  backend: Promise.resolve({
    openSignup: async () => false,
    users: async () => [{ id: 'tk', username: 'phuc@vi-du.vn', name: 'Lê Hữu Phúc', role: 'nhanvien', person: 'kt2', active: true, mustChange: false }],
    resetPassword: async (id: string) => { resets.push(id); return 'Abcdefgh123456'; },
    createUser: (u: { person: string }) => (asked.push(u), lose.now ? Promise.reject(new ApiError(0, 'Mất mạng.')) : new Promise<string>(done => { made.push(() => done('Matkhau123456')); })),
  }),
}));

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

test('cấp mật khẩu tạm mới: phải bấm đồng ý mới cấp, bấm đúp hoặc Giữ lại thì không', async () => {
  await act(async () => { show(<Accounts />); });
  click(button('Lê Hữu Phúc'));
  click(button('Cấp mật khẩu tạm mới'));
  const sure = 'Cấp mới, mọi máy bị đăng xuất';
  clickAgain(button(sure));
  assert.deepEqual(resets, [], 'cú thứ hai của bấm đúp');
  click(button('Giữ lại'));
  assert.deepEqual([resets, focused()], [[], 'Cấp mật khẩu tạm mới']);
  click(button('Cấp mật khẩu tạm mới'));
  await act(async () => { button(sure).click(); });
  assert.deepEqual([resets, document.querySelector('dialog h2')!.textContent], [['tk'], 'Mật khẩu tạm']);
});

test('cấp mật khẩu tạm lúc đang sửa dở: lời mời theo tên đang lưu, xem xong thì về lại phần đang sửa', async () => {
  await act(async () => { show(<Accounts />); });
  click(button('Lê Hữu Phúc'));
  type(field('Họ tên'), 'Phúc mới');
  click(button('Cấp mật khẩu tạm mới'));
  await act(async () => { button('Cấp mới, mọi máy bị đăng xuất').click(); });
  assert.include(document.querySelector('dialog')!.textContent, 'Gửi cho Lê Hữu Phúc');
  click(button('Đóng'));
  assert.deepEqual([document.querySelector('dialog h2')!.textContent, field('Họ tên').value], ['Sửa tài khoản', 'Phúc mới']);
  click(button('Đóng'));
  assert.equal(document.querySelector('dialog h2')!.textContent, 'Chưa lưu thay đổi');
});

test('đang tạo tài khoản thì chưa đóng được hộp thoại, nếu không mật khẩu tạm mất luôn', async () => {
  await act(async () => { show(<Accounts />); });
  click(button('Thêm tài khoản'));
  type(field('Họ tên'), 'Lan');
  type(field('Email'), 'lan@vi-du.vn');
  await act(async () => { document.querySelector('form')!.requestSubmit(); });
  assert.isTrue(button('Đóng').disabled);
  const key = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  act(() => { document.body.dispatchEvent(key); });
  assert.isTrue(key.defaultPrevented, 'con trỏ đã ra ngoài hộp thoại, không chặn thì trình duyệt tự đóng');
  act(() => { document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true })); });
  await act(async () => { made[0](); });
  assert.include(document.querySelector('dialog')!.textContent, 'Matkhau123456');
  assert.isFalse(button('Đóng').disabled);
});

test('mở hộp thêm tài khoản thì con trỏ ở ô Họ tên, không ở nút Đóng', async () => {
  act(() => replaceAll(makeSeed('2026-12-30')));
  show(<Accounts />);
  click(button('Thêm tài khoản'));
  assert.strictEqual(document.activeElement, field('Họ tên'));
});

test('máy chủ tạo xong mà câu trả lời bị mất: nói là đã tạo, chỉ cách lấy mật khẩu', async () => {
  show(<Accounts />);
  click(button('Thêm tài khoản'));
  type(field('Họ tên'), 'Lê Hữu Phúc');
  type(field('Email'), 'Phuc@vi-du.vn'); // máy chủ giả đã có email này
  lose.now = true;
  await act(async () => { document.querySelector('dialog form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  lose.now = false;
  assert.match(document.querySelector('dialog [role=alert]')!.textContent!, /Tài khoản đã được tạo/);
});

test('người đang gắn bị nơi khác xoá: ô ghi không gắn với ai thì cũng gửi như vậy', async () => {
  act(() => replaceAll(makeSeed('2026-12-30')));
  show(<Accounts />);
  click(button('Thêm tài khoản'));
  pick('Trần Gia Bảo');
  act(() => replaceAll({ ...makeSeed('2026-12-30'), people: makeSeed('2026-12-30').people.filter(p => p.name !== 'Trần Gia Bảo') }));
  await act(async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  assert.equal(asked.at(-1)?.person, '');
});
