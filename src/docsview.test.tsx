// @vitest-environment happy-dom
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { labelOf } from './customers';
import { MenuHost } from './menu';
import { makeSeed } from './seed';
import { replaceAll } from './store';
import { click, show } from './testui';
import type { Shown } from './transfer';
import { Docs } from './views/Docs';

const at = vi.hoisted(() => ({ now: null as unknown, got: [] as string[], staff: false }));
vi.mock('./docs', async load => ({ ...await load<typeof import('./docs')>(), useDocs: () => at.now, reveal: async () => { throw new Error('không có file'); }, docs: () => ({ fetchDoc: async (x: { id: string }) => { at.got.push(x.id); if (x.id === 'hong') throw new Error('Ổ đĩa đầy.'); }, drop: (id: string) => { at.got.push(`go ${id}`); return at.got.length > 1 ? Promise.reject(new Error('Bạn không gỡ được file này')) : new Promise<void>(() => {}); } }) }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => ({ ...real.useAccess(), admin: false, ...(at.staff ? { edit: false } : {}), can: () => true }) };
});

test('khách có nhiều dự án thì hộp hồ sơ, nút nộp và dòng đang chuyển đều ghi rõ dự án nào', () => {
  const db = makeSeed('2026-12-30'), same = db.projects.filter(p => p.company === 'Gạch men Bình Minh');
  assert.isAbove(same.length, 1);
  const names = same.map(p => labelOf(db, p));
  assert.equal(new Set(names).size, same.length);
  at.now = { docs: { hub: { name: 'Máy', on: true, device: '' }, list: [] }, error: '', live: {}, hubError: '', lost: false,
    jobs: same.map(p => ({ id: p.id, op: 'gui', project: p.id, company: p.company, name: 'a.pdf', size: 1, local: '', saved: '' })) } satisfies Shown;
  act(() => replaceAll(db));
  show(<><Docs /><MenuHost /></>);
  for (const [i, p] of same.entries()) {
    const row = document.querySelector(`[data-project="${p.id}"]`)!;
    assert.equal(row.querySelector('.docs-add button')!.getAttribute('aria-label'), `Nộp hồ sơ ${names[i]}`);
    assert.include(document.querySelector('section.panel')!.textContent, `${names[i]}. `);
    click(row.querySelector<HTMLElement>('.link')!);
    assert.equal(document.querySelector('dialog h2')!.textContent, `Hồ sơ ${names[i]}`);
    click(document.querySelector<HTMLElement>('dialog header button')!);
  }
});

test('nộp hồ sơ từ trong hộp thoại: danh sách nằm trong hộp, chọn được, Escape chỉ đóng danh sách', () => {
  const db = makeSeed('2026-12-30'), p = db.projects[0];
  at.now = { docs: { hub: { name: 'Máy', on: true, device: '' }, list: [] }, error: '', live: {}, hubError: '', lost: false, jobs: [] } satisfies Shown;
  act(() => replaceAll(db));
  show(<><Docs /><MenuHost /></>);
  const items = () => [...document.querySelectorAll<HTMLElement>('[role=menuitem]')];
  click(document.querySelector<HTMLElement>(`[data-project="${p.id}"] .link`)!);
  const box = document.querySelector('dialog')!, open = () => click(box.querySelector<HTMLElement>('.docs-add button')!);
  open();
  assert.deepEqual(items().map(x => [x.textContent, box.contains(x)]), [['Nộp thư mục', true], ['Nộp file', true]], 'ngoài hộp thoại thì bị che và khoá');
  act(() => { items()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
  assert.deepEqual([items().length, box.isConnected && box.open], [0, true]);
  click(box.querySelector<HTMLElement>('header button')!);
  click(document.querySelector<HTMLElement>(`[data-project="${p.id}"] .docs-add button`)!);
  assert.equal(items().length, 2, 'nút ở bảng ngoài vẫn mở như cũ');
});

test('nén hỏng lúc máy lưu hồ sơ đang tắt: vẫn thấy lý do và nút Thử lại, không ghi là đang chờ', () => {
  const db = makeSeed('2026-12-30'), p = db.projects[0], job = (id: string) => ({ id, op: 'gui' as const, project: p.id, company: p.company, name: `${id}.pdf`, size: 1, local: '', saved: '' });
  const bad = { state: 'loi' as const, done: 0, total: 0, error: 'File đang mở trong phần mềm khác.' };
  at.now = { docs: { hub: { name: 'Máy', on: false, device: '' }, list: [] }, error: '', hubError: '', lost: false, jobs: [job('moi-1'), job('f1')], live: { 'moi-1': bad, f1: bad } } satisfies Shown;
  act(() => replaceAll(db));
  show(<Docs />);
  const rows = [...document.querySelectorAll('section.panel .docs li')].map(li => [li.querySelector('small')!.textContent!.split('. ').at(-1), [...li.querySelectorAll('button')].map(b => b.textContent)]);
  assert.deepEqual(rows, [['File đang mở trong phần mềm khác.', ['Thử lại', 'Huỷ']], ['Chờ máy lưu hồ sơ', ['Huỷ']]]);
});

test('file đã tải về mà bị dời hoặc xoá: bấm Mở thư mục thì nói ra và cho tải lại', async () => {
  const db = makeSeed('2026-12-30'), p = db.projects[0];
  at.now = { docs: { hub: { name: 'Máy', on: true, device: '' }, list: [{ id: 'f1', project: p.id, name: 'a.pdf', kind: 'file', size: 1, who: 'A', at: '2026-12-30T01:00:00Z', ready: true, path: '' }] }, error: '', hubError: '', lost: false, live: {},
    jobs: [{ id: 'f1', op: 'tai', project: p.id, company: p.company, name: 'a.pdf', size: 1, local: '', saved: 'D:/Tai/a.pdf' }] } as unknown as Shown;
  act(() => replaceAll(db));
  show(<Docs />);
  const box = document.querySelector(`[data-project="${p.id}"]`)!, named = (x: string) => [...box.querySelectorAll('button')].filter(b => b.textContent === x);
  for (const b of named('Mở thư mục')) await act(async () => { b.click(); });
  assert.include(box.textContent, 'Không thấy D:/Tai/a.pdf');
  await act(async () => { named('Tải về')[0].click(); });
  assert.deepEqual(at.got, ['f1']);
});

test('mạng chậm, bấm Gỡ hai lần thì chỉ gửi một lần', () => {
  const db = makeSeed('2026-12-30'), p = db.projects[0];
  at.got.length = 0;
  at.now = { docs: { hub: { name: 'Máy', on: true, device: '' }, list: [{ id: 'f1', project: p.id, name: 'a.pdf', kind: 'file', size: 1, who: 'A', at: '2026-12-30T01:00:00Z', ready: true, path: '' }] }, error: '', hubError: '', lost: false, live: {}, jobs: [] } as unknown as Shown;
  act(() => replaceAll(db));
  show(<Docs />);
  const box = document.querySelector(`[data-project="${p.id}"]`)!, press = (x: string) => { const b = [...box.querySelectorAll('button')].find(y => y.textContent === x); if (b) click(b); };
  for (let i = 0; i < 2; i++) { press('Gỡ'); press('Gỡ khỏi dự án'); }
  assert.deepEqual(at.got, ['go f1']);
});

test('nhân viên gỡ được file mình nộp dở từ máy khác, tải về không được thì nói ra', async () => {
  const db = makeSeed('2026-12-30'), p = db.projects[0], doc = (id: string, x: object) => ({ id, project: p.id, name: `${id}.pdf`, kind: 'nop', size: 1, who: 'A', at: '2026-12-30T01:00:00Z', ready: true, path: '', mine: true, ...x });
  Object.assign(at, { got: [], staff: true, now: { docs: { hub: { name: 'Máy', on: true, device: '' }, list: [doc('do', { ready: false }), doc('nguoi-khac', { ready: false, mine: false }), doc('hong', {})] }, error: '', hubError: '', lost: false, live: {}, jobs: [] } });
  act(() => replaceAll(db));
  show(<Docs />);
  const box = document.querySelector(`[data-project="${p.id}"]`)!;
  assert.deepEqual([...box.querySelectorAll('.docs li')].map(li => [...li.querySelectorAll('button')].map(b => b.textContent)), [['Gỡ'], [], ['Tải về']]);
  await act(async () => { [...box.querySelectorAll('button')].find(b => b.textContent === 'Tải về')!.click(); });
  assert.include(box.textContent, 'Chưa tải được: Ổ đĩa đầy.');
  at.staff = false;
});
