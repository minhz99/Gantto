// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test } from 'vitest';
import type { User } from './access';
import { setPersonal } from './personal';
import { show } from './testui';
import { Lock } from './views/Lock';
import { PersonalSettings } from './views/Personal';

const LAST = 'quan-ly-du-an/dung-cuoi', ago = (minutes: number) => localStorage.setItem(LAST, String(Date.now() - minutes * 60_000));
const locked = () => !!document.querySelector('dialog.lock');
const user = { id: 'u', name: 'Trang', role: 'dieuphoi', person: '' } as unknown as User;

test('đang dùng máy mà bật tự khoá thì không bị khoá ngay, mở lại sau khi quá giờ đã chọn thì khoá', () => {
  setPersonal({ lock: 0 });
  ago(120); // lúc đăng nhập
  const draw = show(<><PersonalSettings user={user} at="dang-nhap" tabs={[]} onUpdate={() => {}} onClose={() => {}} /><Lock name="Trang" unsaved={false} /></>);
  const pick = [...document.querySelectorAll('select')].find(s => s.closest('label, .field')?.textContent?.startsWith('Tự khóa'))!;
  act(() => { pick.value = '5'; pick.dispatchEvent(new Event('change', { bubbles: true })); });
  assert.isFalse(locked());
  ago(6);
  draw(null);
  draw(<Lock name="Trang" unsaved={false} />);
  assert.isTrue(locked());
});
