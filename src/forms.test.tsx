// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import * as L from './logic';
import { update, useStore } from './store';
import { button, click, field, press, show, type } from './testui';
import type { Db } from './types';
import { AssignForm } from './views/AssignForm';
import { GroupsForm } from './views/GroupsForm';
import { StepForm } from './views/StepForm';

const NOW = '2026-12-30';
let db: Db;
const Peek = () => { const now = useStore().db; useEffect(() => { db = now; }, [now]); return null; };
beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] }); show(<Peek />); });
afterEach(() => { vi.useRealTimers(); });

const asked = () => document.querySelector('dialog h2')?.textContent === 'Chưa lưu thay đổi';
/** Mốc chưa xong đầu tiên có ngày, trên một dự án đang mở. */
function someStep() {
  const p = db.projects.find(x => L.isOpen(x) && x.milestones.some(m => m.plan && !m.done))!, m = p.milestones.find(x => x.plan && !x.done)!;
  return { id: p.id, key: m.key, step: { ...m, state: 'todo' } as unknown as L.Step, now: () => db.projects.find(x => x.id === p.id)!.milestones.find(x => x.key === m.key)! };
}

test('mốc: chọn ngày trên lịch rồi đóng thì hỏi lại, chưa đổi gì thì đóng luôn', () => {
  const { id, step, now } = someStep(), before = now().plan, close = vi.fn();
  const draw = show(<StepForm project={id} step={step} onClose={close} />);
  click(button('Đóng'));
  assert.deepEqual([asked(), close.mock.calls.length], [false, 1]);
  draw(<StepForm key="2" project={id} step={step} onClose={close} />);
  const cal = document.querySelectorAll<HTMLButtonElement>('[aria-label="Chọn trên lịch"]')[1];
  click(cal);
  click(button('Tháng sau'));
  click(button('15'));
  click(button('Đóng'));
  assert.deepEqual([asked(), close.mock.calls.length], [true, 1]);
  click(button('Bỏ thay đổi'));
  assert.deepEqual([close.mock.calls.length, now().plan], [2, before], 'bỏ thì mốc giữ nguyên');
});

test('mốc: không ghi được ngày xong sau hôm nay, mốc đã lỡ ghi thì vẫn sửa được phần khác', () => {
  const { id, key, step, now } = someStep(), close = vi.fn();
  const draw = show(<StepForm project={id} step={step} onClose={close} />);
  click(field('Đã xong'));
  type(field('Ngày xong'), '01/01/2030');
  click(button('Lưu'));
  assert.deepEqual([field('Ngày xong').validationMessage, close.mock.calls.length, now().done], ['Không được sau 30/12/2026', 0, '']);
  type(field('Ngày xong'), '29/12/2026');
  click(button('Lưu'));
  assert.deepEqual([close.mock.calls.length, now().done], [1, '2026-12-29']);
  act(() => update(d => ({ ...d, projects: d.projects.map(p => (p.id === id ? { ...p, milestones: p.milestones.map(m => (m.key === key ? { ...m, done: '2027-02-01' } : m)) } : p)) })));
  draw(<StepForm key="2" project={id} step={step} onClose={close} />);
  assert.equal(field('Ngày xong').validationMessage, '');
  click(button('Lưu'));
  assert.equal(close.mock.calls.length, 2);
});

test('phân công: đổi ngày bằng lịch rồi đóng thì hỏi lại', () => {
  const close = vi.fn();
  show(<AssignForm draft={{ people: [], from: NOW, to: NOW }} onClose={close} />);
  click(document.querySelector<HTMLButtonElement>('[aria-label="Chọn trên lịch"]')!);
  click(button('31'));
  assert.equal(field('Từ ngày').value, '31/12/2026');
  press('Escape');
  assert.deepEqual([asked(), close.mock.calls.length], [true, 0]);
});

test('nhóm người xem: xoá một nhóm rồi đóng thì hỏi lại, và chưa mất nhóm nào', () => {
  const close = vi.fn();
  update(d => ({ ...d, groups: [{ id: 'g1', name: 'Tổ 1', members: [] }, { id: 'g2', name: 'Tổ 2', members: [] }] }));
  show(<Peek />);
  show(<GroupsForm picked={[]} onClose={close} />);
  click([...document.querySelectorAll('button')].filter(b => b.textContent === 'Xoá')[0]);
  click(button('Đóng'));
  assert.deepEqual([asked(), close.mock.calls.length, db.groups.length], [true, 0, 2]);
});
