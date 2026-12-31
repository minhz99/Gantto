// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { assert, test } from 'vitest';
import { update, useStore } from './store';
import { button, click, field, show, type } from './testui';
import type { Db, Project } from './types';
import { Bell } from './views/Bell';

let db: Db;
const Peek = () => { const now = useStore().db; useEffect(() => { db = now; }, [now]); return null; };
/** Thay đổi tới từ máy khác. */
const other = (change: (list: Project[]) => Project[]) => act(() => update(d => ({ ...d, projects: change(d.projects) })));

test('mở dự án từ Thông báo: phần người khác vừa sửa được giữ, dự án bị xoá thì phần đang gõ không tự mất', () => {
  show(<><Peek /><Bell user={{ id: 'u', name: 'A', role: 'dieuphoi', person: 'kt2', username: 'a', mustChange: false }} onSettings={() => {}} /></>);
  click(document.querySelector<HTMLElement>('.bell')!);
  const first = () => document.querySelector<HTMLElement>('.notices .due-line .link')!, id = db.projects.find(p => p.company === first().textContent)!.id;
  const now = () => db.projects.find(p => p.id === id);
  click(first());
  type(field('Ghi chú'), 'Đã gọi khách');
  other(list => list.map(p => (p.id === id ? { ...p, deadline: '2030-11-11' } : p)));
  click(button('Lưu'));
  assert.deepEqual([now()?.note, now()?.deadline], ['Đã gọi khách', '2030-11-11']);
  click(first());
  type(field('Ghi chú'), 'Đang gõ dở');
  other(() => []);
  assert.equal(field('Ghi chú').value, 'Đang gõ dở');
});
