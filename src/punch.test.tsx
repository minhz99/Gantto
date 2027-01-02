// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { punched } from './attendance';
import { makeSeed } from './seed';
import { settingsOf } from './settings';
import { replaceAll, update, useStore } from './store';
import { click, show } from './testui';
import type { Db } from './types';
import { Punch } from './views/Punch';

const as = vi.hoisted(() => ({ role: 'nhanvien' }));
// Bản web lúc nào cũng có người đăng nhập, còn ở chế độ kiểm thử thì không có ai.
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>(), user = { id: 'u', username: 'a@vi-du.vn', name: 'Lê Hữu Phúc', person: 'kt2', mustChange: false };
  return { ...real, useStore: () => ({ ...real.useStore(), user: { ...user, role: as.role } }) };
});

let db: Db;
const Peek = () => { const now = useStore().db; useEffect(() => { db = now; }, [now]); return null; };
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); act(() => replaceAll(makeSeed('2026-12-30'))); show(<Peek />); });
afterEach(() => { vi.useRealTimers(); });
const today = () => punched(db.duties).filter(d => d.person === 'kt2' && d.date === '2026-12-30').map(d => `${d.shift} ${d.place}`).sort();
/** Nút loại công của hôm nay, vì thẻ hôm nay nằm trên cùng. */
const mark = (shift: string, name: string) => [...document.querySelector(`[aria-label="Chấm buổi ${shift}"]`)!.querySelectorAll('button')].find(b => b.textContent === name)!;
const morning = (name: string) => mark('sáng', name);

const later = (ms: number) => act(() => { vi.setSystemTime(Date.now() + ms); });

test('nút chấm cả ngày gọi đúng tên loại công theo lịch của ngày đó', () => {
  show(<Punch />);
  assert.equal(document.querySelector('.punch-all')!.textContent, 'Công tác cả ngày');
});

test('chạm đúp nút chấm cả ngày hoặc nút xoá thì cú thứ hai không ghi thêm gì', () => {
  show(<Punch />);
  click(document.querySelector<HTMLElement>('.punch-all')!);
  const first = today();
  assert.equal(first.length, 2);
  click(morning('Nghỉ'));
  assert.deepEqual(today(), first, 'hàng dưới dồn lên đúng chỗ vừa chạm');
  later(1000);
  click(morning('Nghỉ'));
  assert.notDeepEqual(today(), first, 'một giây sau thì sửa được như thường');
  click(morning('Xoá'));
  click(morning('Nghỉ'));
  assert.equal(today().length, 1, 'nút Xoá biến mất, nút bên cạnh giãn ra đúng chỗ đó');
});

test('chạm đúp một loại công lúc buổi đó còn trống thì công vừa ghi còn nguyên', () => {
  show(<Punch />);
  for (const shift of ['sáng', 'chiều']) if (mark(shift, 'Xoá')) { click(mark(shift, 'Xoá')); later(1000); }
  let had = today();
  assert.deepEqual(had, []);
  for (const shift of ['sáng', 'chiều']) {
    click(mark(shift, 'Công tác'));
    const now = today();
    assert.equal(now.length, had.length + 1);
    click(mark(shift, 'Xoá'));
    click(mark('sáng', 'Nghỉ'));
    assert.deepEqual(today(), now, `buổi ${shift}: nút Xoá hiện ra, hàng xê dịch vào đúng chỗ vừa chạm`);
    later(1000);
    had = now;
  }
  click(mark('chiều', 'Xoá'));
  assert.equal(today().length, 1, 'một giây sau thì xoá được như thường');
});

test('công ty tắt quyền tự chấm công thì trang nói ra, không chỉ còn bảng tháng', () => {
  act(() => update(d => { const s = settingsOf(d); return { ...d, settings: [{ ...s, rules: { ...s.rules, deny: ['cong'] } }] }; }));
  show(<Punch />);
  assert.include(document.body.textContent, 'Công ty chưa cho nhân viên tự chấm công.');
});

test('quản lý chấm cho người khác mà người đó vừa bị nơi khác xoá: ô chọn ghi ai thì chấm cho người đó', () => {
  as.role = 'dieuphoi';
  show(<Punch />);
  const who = () => document.querySelector<HTMLSelectElement>('.punch-who select')!;
  act(() => { who().value = 'kt1'; who().dispatchEvent(new Event('change', { bubbles: true })); });
  act(() => update(d => ({ ...d, people: d.people.filter(p => p.id !== 'kt1'), duties: [] })));
  click(document.querySelector<HTMLElement>('.punch-all')!);
  assert.deepEqual([who().value, ...new Set(db.duties.map(d => d.person))], ['kt2', 'kt2']);
  as.role = 'nhanvien';
});
