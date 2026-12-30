// @vitest-environment happy-dom
import { act, useState, type ReactNode } from 'react';
import { afterEach, assert, test, vi } from 'vitest';
import { useToday } from './day';
import { button, buttons, click, field, focused, press, show, type } from './testui';
import { DateInput, DeleteButton, Modal } from './ui';

afterEach(() => { vi.useRealTimers(); });

/** Một nút mở hộp thoại có một ô chữ, một ô ngày. */
function Page({ guard, dirty, onClosed = () => {} }: { guard?: boolean; dirty?: boolean; onClosed?: () => void }) {
  const [open, setOpen] = useState(false), [day, setDay] = useState('2026-12-30');
  return <>
    <button type="button" onClick={() => setOpen(true)}>Mở</button>
    {open && <Modal title="Thử" guard={guard} dirty={dirty} onClose={() => { setOpen(false); onClosed(); }}>
      <input aria-label="Ghi chú" />
      <DateInput label="Ngày" value={day} onChange={setDay} />
    </Modal>}
  </>;
}
const open = () => !!document.querySelector('dialog');

test('đóng hộp thoại thì con trỏ về nút đã mở nó', () => {
  show(<Page guard />);
  click(button('Mở'));
  field('Ghi chú').focus();
  press('Escape');
  assert.deepEqual([open(), focused()], [false, 'Mở']);
  click(button('Mở'));
  click(button('Đóng'));
  assert.deepEqual([open(), focused()], [false, 'Mở']);
});

test('hộp thoại đóng mà con trỏ đã đi chỗ khác thì không kéo về', () => {
  const other = document.body.appendChild(document.createElement('input'));
  other.setAttribute('aria-label', 'Ô khác');
  show(<Page onClosed={() => other.focus()} />);
  click(button('Mở'));
  click(button('Đóng'));
  assert.equal(focused(), 'Ô khác');
});

test('đã gõ mà đóng thì hỏi lại, sửa tiếp thì về đúng ô đang gõ', () => {
  const closed = vi.fn();
  show(<Page guard onClosed={closed} />);
  click(button('Mở'));
  type(field('Ghi chú'), 'abc');
  press('Escape');
  assert.deepEqual([open(), focused()], [true, 'Sửa tiếp']);
  click(button('Sửa tiếp'));
  assert.deepEqual([focused(), field('Ghi chú').value], ['Ghi chú', 'abc']);
  click(button('Đóng'));
  click(button('Sửa tiếp'));
  assert.equal(focused(), 'Đóng', 'hỏi từ nút Đóng thì về nút Đóng');
  assert.equal(closed.mock.calls.length, 0);
  click(button('Đóng'));
  click(button('Bỏ thay đổi'));
  assert.deepEqual([open(), closed.mock.calls.length], [false, 1]);
});

test('thay đổi không qua ô nhập cũng được hỏi lại, chưa đổi gì hoặc không có gì để mất thì đóng luôn', () => {
  const kept = (ui: ReactNode, before = () => {}) => {
    const draw = show(ui);
    click(button('Mở'));
    before();
    click(button('Đóng'));
    const still = open();
    draw(null);
    return still;
  };
  assert.equal(kept(<Page guard dirty />), true);
  assert.equal(kept(<Page guard />), false);
  assert.equal(kept(<Page />, () => type(field('Ghi chú'), 'abc')), false);
});

test('Esc trên lịch chỉ đóng lịch, không đóng hộp thoại', () => {
  show(<Page guard />);
  click(button('Mở'));
  click(button('Chọn trên lịch'));
  assert.ok(document.querySelector('.cal'));
  press('Escape');
  assert.deepEqual([!!document.querySelector('.cal'), open(), focused()], [false, true, 'Ngày']);
  press('Escape');
  assert.equal(open(), false);
});

test('chọn ngày trên lịch thì ghi đúng ngày và về lại ô ngày', () => {
  show(<Page guard />);
  click(button('Mở'));
  click(button('Chọn trên lịch'));
  click(button('Tháng sau'));
  assert.equal(document.querySelector('.cal b')!.textContent, 'Tháng 1/2027');
  click(button('5'));
  assert.deepEqual([field('Ngày').value, !!document.querySelector('.cal'), focused()], ['05/01/2027', false, 'Ngày']);
  press('Escape');
});

test('ô ngày: gõ đủ năm thì ghi ngay, sai ngày hoặc trước mốc cho phép thì báo tại ô', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9) });
  const set = vi.fn();
  show(<DateInput label="Ngày" value="" min="2026-12-01" onChange={set} />);
  const at = field('Ngày');
  type(at, '31/12/2026');
  assert.deepEqual([set.mock.calls, at.validationMessage, at.getAttribute('aria-invalid')], [[['2026-12-31']], '', null]);
  type(at, '31/02/2026');
  assert.deepEqual([set.mock.calls.length, at.validationMessage, at.getAttribute('aria-invalid')], [1, 'Ngày không đúng', 'true']);
  type(at, '30/11/2026');
  assert.equal(at.validationMessage, 'Phải từ 01/12/2026');
});

test('ô ngày có ngày muộn nhất: gõ quá thì báo, trên lịch thì không bấm được', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9) });
  show(<DateInput label="Ngày" value="2026-12-29" max="2026-12-30" onChange={() => {}} />);
  click(button('Chọn trên lịch'));
  assert.deepEqual([button('29').disabled, button('30').disabled, button('31').disabled], [false, false, true]);
  type(field('Ngày'), '31/12/2026');
  assert.equal(field('Ngày').validationMessage, 'Không được sau 30/12/2026');
  type(field('Ngày'), '30/12/2026');
  assert.equal(field('Ngày').validationMessage, '');
});

test('nút xoá hỏi lại tại chỗ, con trỏ không rơi mất', () => {
  const drop = vi.fn();
  show(<DeleteButton label="Xoá" sure="Xoá hẳn" onDelete={drop} />);
  assert.equal(focused(), 'trang', 'mới hiện ra thì không giành con trỏ');
  click(button('Xoá'));
  assert.deepEqual([buttons(), focused()], [['Xoá hẳn', 'Giữ lại'], 'Giữ lại']);
  click(button('Giữ lại'));
  assert.deepEqual([focused(), drop.mock.calls.length], ['Xoá', 0]);
  click(button('Xoá'));
  click(button('Xoá hẳn'));
  assert.equal(drop.mock.calls.length, 1);
});

test('để mở qua nửa đêm thì màn hình tự vẽ lại theo ngày mới', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 23, 59, 30) });
  const Day = () => <p>{useToday()}</p>;
  show(<Day />);
  assert.equal(document.body.textContent, '2026-12-30');
  act(() => { vi.advanceTimersByTime(60_000); });
  assert.equal(document.body.textContent, '2026-12-31');
});
