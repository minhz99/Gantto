// @vitest-environment happy-dom
// Các chỗ nói cho người dùng biết vì sao không đổi gì, và các thao tác bấm, kéo nhỏ.
import { act, useEffect } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import { shiftStep, workMenu } from './actions';
import { apiCall } from './install';
import * as L from './logic';
import { dropMenu, MenuHost, type Action } from './menu';
import { makeSeed } from './seed';
import { replaceAll, update, useStore } from './store';
import { button, click, show } from './testui';
import type { Db, Milestone, Project } from './types';
import { ProjectFacts } from './views/ProjectFacts';
import { Grip } from './views/Rows';

const NOW = '2026-12-30';
let db: Db, notice: string;
const Peek = () => { const now = useStore(); useEffect(() => { db = now.db; notice = now.notice; }, [now]); return null; };
/** Thay đổi tới từ máy khác. */
const other = (change: (d: Db) => Partial<Db>) => act(() => update(d => ({ ...d, ...change(d) })));
const project = (part: Partial<Project> = {}): Project => ({ ...L.blankProject(), id: 'p', company: 'Dệt Sông Xanh', ...part });
const step = (key: string, name: string, plan: string, more: Partial<Milestone> = {}): Milestone => ({ key, name, plan, done: '', ...more });
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] });
  localStorage.clear();
  act(() => replaceAll(makeSeed(NOW)));
  show(<><Peek /><MenuHost /></>);
});
afterEach(() => { vi.useRealTimers(); });

test('kéo hạn về trước ngày ký và chép việc đã có sẵn: nói vì sao không đổi gì', () => {
  const p = project({ signed: '2026-12-01', deadline: '2026-12-20' });
  other(d => ({ projects: [...d.projects, p] }));
  act(() => shiftStep(p, { key: 'han', name: 'Thời hạn', plan: '2026-12-20', done: '', kind: 'han' } as unknown as L.Step, -60));
  assert.equal(notice, 'Thời hạn không được sớm hơn ngày ký.');
  assert.equal(db.projects.find(x => x.id === 'p')!.deadline, '2026-12-20');
});

test('chép việc sang ngày đã có đúng việc đó thì báo', () => {
  const p = db.projects.find(L.isOpen)!, a = { ...db.assignments[0], id: 'v1', project: p.id, person: 'kt2', date: '2026-12-31' };
  other(() => ({ assignments: [a, { ...a, id: 'v2', date: '2027-01-01' }], trips: [] }));
  const flat = (list: unknown[]): Action[] => list.flatMap(x => (x && typeof x === 'object' ? [x as Action, ...flat((x as Action).items ?? [])] : []));
  const copy = flat(workMenu(db, { edit: true, can: () => true, own: () => true } as never, p, '2026-12-31', [a])).find(x => /Chép.*sang/.test(x.label) && x.run)!;
  act(() => copy.run!());
  assert.equal(db.assignments.length, 2);
  assert.equal(notice, 'Ngày đó đã có sẵn việc này.');
});

test('dán chữ có dấu vào ô mã truy cập thì nói là chưa phải mã, không báo mất mạng', async () => {
  const send = vi.fn();
  const why = await apiCall('Mật khẩu tạm: Xyz', send)('GET', '/v1/projects').catch((e: Error) => e.message);
  assert.match(String(why), /chưa phải mã truy cập/);
  assert.equal(send.mock.calls.length, 0);
});

test('bấm lại nút đang mở menu thì menu đóng, nút nói được là đang mở hay đóng', () => {
  show(<button type="button" aria-expanded={false} onClick={e => dropMenu(e, 'Tài khoản', [{ label: 'Một', run: () => {} }])}>Tên</button>);
  const b = button('Tên'), open = () => !!document.querySelector('[role=menu]'), tap = () => { act(() => { b.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); }); click(b); };
  tap();
  assert.deepEqual([open(), b.getAttribute('aria-expanded')], [true, 'true']);
  tap();
  assert.deepEqual([open(), b.getAttribute('aria-expanded')], [false, 'false']);
  tap();
  assert.isTrue(open());
});

test('kéo dòng thật nhanh qua khỏi đầu danh sách thì dòng lên đầu', () => {
  const moved: string[] = [];
  show(<ul>{['a', 'b', 'c'].map(k => <li key={k} data-key={k}><Grip name={k} onMove={to => moved.push(to)} /></li>)}</ul>);
  [...document.querySelectorAll('li[data-key]')].forEach((li, i) => { li.getBoundingClientRect = () => ({ top: 100 + i * 40, bottom: 140 + i * 40, height: 40 }) as DOMRect; });
  const fire = (name: string, at: EventTarget, y: number) => act(() => { at.dispatchEvent(Object.assign(new MouseEvent(name, { bubbles: true, clientY: y, button: 0 }), { pointerId: 1 })); });
  fire('pointerdown', document.querySelectorAll('.grip')[2], 200);
  fire('pointermove', document, 5);
  fire('pointerup', document, 5);
  assert.deepEqual(moved, ['a']);
});

test('xem dự án của năm khác thì ngày có ghi năm, trong năm nay thì không', () => {
  show(<ProjectFacts initial={project({ milestones: [step('x', 'Gửi BC', '2023-01-15'), step('y', 'Nộp', '2026-12-31')] })} onClose={() => {}} />);
  assert.includeMembers([...document.querySelectorAll('.facts-steps time')].map(t => t.textContent), ['15/01/2023', '31/12']);
});

test('đang xem dự án mà nơi khác xoá: nói đã xoá và giữ bản thấy lần cuối', () => {
  const p = project({ company: 'Tên lúc mở' });
  act(() => replaceAll({ ...makeSeed('2026-12-30'), projects: [p] }));
  show(<ProjectFacts initial={p} onClose={() => {}} />);
  assert.isNull(document.querySelector('[role=alert]'));
  act(() => replaceAll({ ...makeSeed('2026-12-30'), projects: [{ ...p, company: 'Tên vừa đổi' }] }));
  act(() => replaceAll({ ...makeSeed('2026-12-30'), projects: [] }));
  assert.equal(document.querySelector('dialog h2')?.textContent, 'Tên vừa đổi');
  assert.include(document.querySelector('[role=alert]')?.textContent, 'vừa xoá mục này');
});
