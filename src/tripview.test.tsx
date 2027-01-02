// @vitest-environment happy-dom
// Nhân viên đang xem một chuyến mà người quản lý sửa hoặc xoá chuyến đó.
import { act, useEffect } from 'react';
import { assert, test, vi } from 'vitest';
import { MenuHost } from './menu';
import { makeSeed } from './seed';
import { replaceAll, update, useStore } from './store';
import { show } from './testui';
import { visitsOf } from './trips';
import type { Db } from './types';
import { openTrip } from './views/TripForm';

vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => ({ ...real.useAccess(), edit: false }) };
});

let db: Db;
const Peek = () => { const now = useStore(); useEffect(() => { db = now.db; }, [now]); return null; };
const text = () => document.querySelector('dialog')!.textContent!;

test('xem chuyến: nơi khác sửa thì hiện bản mới, xoá thì báo và giữ bản thấy lần cuối', () => {
  act(() => replaceAll(makeSeed('2026-12-30')));
  show(<><Peek /><MenuHost /></>);
  const v = visitsOf(db).find(x => x.source === 'trip' && x.from)!, GONE = 'Người khác vừa xoá mục này.';
  act(() => openTrip(v));
  assert.include(text(), v.place);
  act(() => update(d => ({ ...d, trips: d.trips.map(t => (t.id === v.id ? { ...t, place: 'Cà Mau' } : t)) })));
  assert.include(text(), 'Cà Mau');
  assert.notInclude(text(), GONE);
  act(() => update(d => ({ ...d, trips: d.trips.filter(t => t.id !== v.id) })));
  assert.include(text(), GONE);
  assert.include(text(), 'Cà Mau');
});
