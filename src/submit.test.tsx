// @vitest-environment happy-dom
// Biểu mẫu chờ máy chủ: con trỏ phải ở đúng chỗ người dùng sắp gõ hoặc sắp bấm lại.
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { button, click, field, focused, press, show, type } from './testui';
import { PasswordForm, useSubmit } from './views/Gate';
import { PersonalSettings } from './views/Personal';
import { Phones } from './views/Phones';

const answers = vi.hoisted(() => [] as unknown[][]);
const sent = vi.hoisted(() => ({ end: (_: string) => {} }));
vi.mock('./store', async load => ({
  ...await load<typeof import('./store')>(),
  backend: Promise.resolve({
    password: () => new Promise<void>((ok, no) => { sent.end = why => (why ? no(new Error(why)) : ok()); }),
    phones: async () => [], pairStart: async () => 'ma', pairState: async () => ({ device: 'iPhone', number: '482', allowed: false }),
    pairAnswer: async (...a: unknown[]) => { answers.push(a); },
  }),
}));

function Form({ send }: { send: () => Promise<void> }) {
  const { submit, busy, error } = useSubmit(send);
  return <form onSubmit={submit}><input aria-label="Email" />{error}<button disabled={busy}>Gửi</button></form>;
}
/** Trình duyệt bỏ con trỏ khỏi nút vừa bị khoá, trang giả thì không, và cũng không cho bỏ khi nút đang khoá. */
const lock = () => act(() => { const at = document.activeElement as HTMLButtonElement; if (!at.disabled) return; at.disabled = false; at.blur(); at.disabled = true; });

test('máy chủ báo lỗi thì con trỏ về lại nút vừa bấm', async () => {
  let fail = () => {};
  show(<Form send={() => new Promise((_, no) => { fail = () => no(new Error('Sai mật khẩu')); })} />);
  click(button('Gửi'));
  lock();
  assert.equal(focused(), 'trang');
  await act(async () => fail());
  assert.deepEqual([document.querySelector('[role=alert]')!.textContent, focused()], ['Sai mật khẩu', 'Gửi']);
});

test('trong lúc chờ mà đã sang ô khác thì không kéo con trỏ về', async () => {
  let fail = () => {};
  show(<Form send={() => new Promise((_, no) => { fail = () => no(new Error('Sai mật khẩu')); })} />);
  click(button('Gửi'));
  lock();
  act(() => document.querySelector('input')!.focus());
  await act(async () => fail());
  assert.equal(focused(), 'Email');
});

test('điện thoại xin vào thì gõ số được ngay, bấm Enter là cho vào chứ không đóng hộp thoại', async () => {
  const close = vi.fn();
  await act(async () => { show(<Phones site="https://vi-du.workers.dev/" onClose={close} />); });
  await vi.waitFor(() => assert.exists(document.querySelector('.pair-type')));
  const box = document.querySelector<HTMLInputElement>('.pair-type input')!;
  assert.equal(document.activeElement, box);
  type(box, '482');
  press('Enter');
  await act(async () => { document.querySelector('form')!.requestSubmit(); });
  assert.deepEqual([answers.map(a => a.slice(1)), close.mock.calls.length], [[['482', true]], 0]);
});

test('đặt mật khẩu mới: gõ được ngay, đã biết mật khẩu tạm thì đứng ở ô mật khẩu mới', () => {
  for (const [known, name] of [['', 'Mật khẩu hiện tại'], ['tam1234', 'Mật khẩu mới']]) {
    document.body.replaceChildren();
    show(<PasswordForm known={known} onDone={() => {}} />);
    assert.strictEqual(document.activeElement, field(name));
  }
});

test('đang đổi mật khẩu thì chưa đóng hộp và chưa sang thẻ khác được, có kết quả rồi mới được', async () => {
  const close = vi.fn(), user = { id: 'u', username: 'a@vi-du.test', name: 'Trang', role: 'dieuphoi', person: '', mustChange: false } as const;
  await act(async () => { show(<PersonalSettings user={user} at="dang-nhap" tabs={[]} onUpdate={() => {}} onClose={close} />); });
  click(button('Đổi mật khẩu'));
  for (const [name, text] of [['Mật khẩu hiện tại', 'cu-12345'], ['Mật khẩu mới', 'moi-6789'], ['Nhập lại', 'moi-6789']]) type(field(name), text);
  const send = () => act(async () => { document.querySelector('form')!.requestSubmit(); }), can = () => [button('Đóng').disabled, button('Màn hình').disabled];
  await send();
  assert.deepEqual(can(), [true, true]);
  await act(async () => sent.end('Mật khẩu hiện tại không đúng.'));
  assert.deepEqual([can(), document.querySelector('[role=alert]')!.textContent], [[false, false], 'Mật khẩu hiện tại không đúng.']);
  await send();
  await act(async () => sent.end(''));
  assert.deepEqual(can(), [false, false]);
  assert.match(document.querySelector('[role=status]')!.textContent!, /^Đã đổi mật khẩu/);
  assert.equal(close.mock.calls.length, 0);
});
