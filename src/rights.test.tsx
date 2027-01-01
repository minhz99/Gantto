// @vitest-environment happy-dom
// Sửa dự án khi công ty đã nối máy chủ: thẻ Quyền, và quyền vừa bị rút lúc đang gõ.
import { act, useEffect, type ReactNode } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { replaceAll, update, useStore } from './store';
import { field, show, type } from './testui';
import type { Db, Project } from './types';
import { ProjectForm } from './views/ProjectForm';

const at = vi.hoisted(() => ({ cloud: false, can: (_: string): boolean => true }));
// Kho dữ liệu nạp lúc chưa nối máy chủ nên sửa được ngay trên máy, còn màn hình thì thấy công ty đã nối.
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), get CLOUD() { return at.cloud ? { url: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co', key: 'k', target: 'app' } : null; } }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => { const a = real.useAccess(); return { ...a, can: (p: never, r: never) => at.can(r) && a.can(p, r) }; } };
});
const text = () => document.body.textContent!;
const draw = (ui: ReactNode) => act(async () => { show(ui); });
beforeEach(() => { localStorage.clear(); Object.assign(at, { cloud: true, can: () => true }); act(() => replaceAll(makeSeed(L.today()))); });

const project = (part: Partial<Project>): Project => ({ ...L.blankProject(), id: 'p', company: 'Dệt Sông Xanh', ...part });
test('thêm cả nhóm: mọi người đã xem được hoặc nhóm rỗng thì nói ra, có người mới thì thôi', async () => {
  const p = project({ tech: 'kt2' });
  act(() => update(d => ({ ...d, projects: [...d.projects, p], groups: [{ id: 'a', name: 'Tổ A', members: ['kt2'] }, { id: 'r', name: 'Tổ rỗng', members: [] }, { id: 'm', name: 'Tổ mới', members: ['kt3'] }] as Db['groups'] })));
  await draw(<ProjectForm initial={p} onClose={() => {}} />);
  const add = (name: string) => act(() => {
    const el = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.text.startsWith('Tổ A')))!;
    el.value = [...el.options].find(o => o.text.startsWith(name))!.value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  add('Tổ A');
  assert.include(text(), 'Mọi người trong nhóm Tổ A đã xem được.');
  add('Tổ rỗng');
  assert.include(text(), 'Nhóm Tổ rỗng chưa có ai.');
  add('Tổ mới');
  assert.notInclude(text(), 'chưa có ai.');
});

test('đang gõ mà bị rút quyền sửa thông tin liên hệ: phần đó về như cũ, phần còn quyền vẫn lưu', async () => {
  const p = project({ contact: 'Anh Cũ', note: '' });
  act(() => update(d => ({ ...d, projects: [...d.projects, p] })));
  const now = vi.fn();
  const Peek = () => { const { db } = useStore(); useEffect(() => { now(db); }, [db]); return null; };
  await draw(<><Peek /><ProjectForm initial={p} onClose={() => {}} /></>);
  type(field('Người liên hệ'), 'Chị Mới');
  at.can = r => r !== 'khach';
  type(field('Ghi chú'), 'Đã gọi khách');
  await act(async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  const got = (now.mock.lastCall![0] as Db).projects.find(x => x.id === 'p')!;
  assert.deepEqual([got.contact, got.note], ['Anh Cũ', 'Đã gọi khách']);
});
