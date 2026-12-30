// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { punched } from './attendance';
import { useStore } from './store';
import { click, show } from './testui';
import type { Db } from './types';
import { Punch } from './views/Punch';

// Bản web lúc nào cũng có người đăng nhập, còn ở chế độ kiểm thử thì không có ai.
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>(), user = { id: 'u', username: 'a@vi-du.vn', name: 'Lê Hữu Phúc', role: 'nhanvien', person: 'kt2', mustChange: false };
  return { ...real, useStore: () => ({ ...real.useStore(), user }) };
});

let db: Db;
const Peek = () => { const now = useStore().db; useEffect(() => { db = now; }, [now]); return null; };
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); show(<Peek />); });
afterEach(() => { vi.useRealTimers(); });
const today = () => punched(db.duties).filter(d => d.person === 'kt2' && d.date === '2026-12-30').map(d => `${d.shift} ${d.place}`).sort();
/** Nút loại công buổi sáng của hôm nay, vì thẻ hôm nay nằm trên cùng. */
const morning = (name: string) => [...document.querySelector('[aria-label="Chấm buổi sáng"]')!.querySelectorAll('button')].find(b => b.textContent === name)!;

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
