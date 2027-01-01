// @vitest-environment happy-dom
// Kéo mốc trên biểu đồ Tiến độ: chỉ mốc đang kéo được đổi ngày, dù thả ở đâu.
import { act, useEffect } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { replaceAll, useStore } from './store';
import { MenuHost } from './menu';
import { button, click, show } from './testui';
import type { Db, Project } from './types';
import { Projects } from './views/Projects';

const NOW = '2026-12-30';
let now: Db;
function Seen() { const { db } = useStore(); useEffect(() => { now = db; }, [db]); return null; }
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9), toFake: ['Date'] });
  localStorage.clear();
  HTMLElement.prototype.setPointerCapture = () => {};
  return () => { vi.useRealTimers(); };
});
const open = (change: (d: Db) => Db = d => d) => { act(() => replaceAll(change(makeSeed(NOW)))); show(<><Seen /><Projects /></>); return now; };
const mark = (project: Project, text: string) => {
  const el = [...document.querySelectorAll<HTMLElement>(`[data-row="${project.id}"] [data-step]`)].find(x => x.textContent!.includes(text) || x.getAttribute('aria-label')!.includes(text));
  assert.exists(el, `không thấy mốc ${text} của ${project.company}`);
  return el!;
};
const point = (el: Element, type: string, x: number, buttons = 1) => act(() => { el.dispatchEvent(new PointerEvent(type, { clientX: x, buttons, button: 0, pointerId: 1, bubbles: true })); });
const key = (el: Element, type: 'keydown' | 'keyup', value: string, mods: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent(type, { key: value, bubbles: true, cancelable: true, ...mods });
  act(() => { el.dispatchEvent(event); });
  return event.defaultPrevented;
};
/** Những dự án khác trước. */
const changed = (before: Db) => now.projects.filter(p => p !== before.projects.find(x => x.id === p.id)).map(p => p.company);
const find = (d: Db, name: string) => d.projects.find(p => p.company.includes(name))!;

test('kéo mốc ra ngoài khung thì mốc còn trên trang, thả ra thì đổi đúng mốc đó', () => {
  const was = open(), p = find(was, 'Kính Pha Lê'), el = mark(p, 'In BC');
  point(el, 'pointerdown', 500);
  point(el, 'pointermove', 9000);
  assert.isTrue(el.isConnected, 'gỡ mốc khỏi trang là trình duyệt bỏ luôn lượt kéo');
  point(el, 'pointermove', 9000);
  point(el, 'pointerup', 9000, 0);
  assert.deepEqual(changed(was), [p.company]);
  const step = (x: Project) => x.milestones.find(m => m.name === 'In BC')!.plan;
  assert.isAbove(step(find(now, 'Kính Pha Lê')).localeCompare(step(p)), 0);
});

test('phím có Alt, Ctrl hoặc Shift không dời mốc hay chặn phím của trình duyệt', () => {
  const p = find(open(), 'Kính Pha Lê'), el = mark(p, 'In BC'), old = p.milestones.find(m => m.name === 'In BC')!.plan;
  for (const [value, mods] of [['ArrowLeft', { altKey: true }], ['ArrowRight', { altKey: true }], ['ArrowRight', { ctrlKey: true }], ['ArrowRight', { shiftKey: true }]] as const) {
    assert.isFalse(key(el, 'keydown', value, mods), `${value} không bị chặn`);
    key(el, 'keyup', value, mods);
    assert.equal(find(now, 'Kính Pha Lê').milestones.find(m => m.name === 'In BC')!.plan, old);
  }
});

test('thanh thời gian: Alt và Ctrl để cho trình duyệt, dấu cộng có Shift vẫn phóng to', () => {
  open();
  const bar = document.querySelector('.tl-bar [role=slider]')!, at = () => document.querySelector('.tl > strong')!.textContent, was = at();
  for (const [value, mods] of [['ArrowLeft', { altKey: true }], ['-', { ctrlKey: true }], ['+', { ctrlKey: true, shiftKey: true }], ['Home', { ctrlKey: true }]] as const) assert.isFalse(key(bar, 'keydown', value, mods), value);
  assert.equal(at(), was);
  assert.isTrue(key(bar, 'keydown', '+', { shiftKey: true }));
  assert.notEqual(at(), was);
});

test('mũi tên thường dời một ngày và lưu khi thả', () => {
  const p = find(open(), 'Kính Pha Lê'), el = mark(p, 'In BC'), old = p.milestones.find(m => m.name === 'In BC')!.plan;
  assert.isTrue(key(el, 'keydown', 'ArrowRight'));
  key(el, 'keyup', 'ArrowRight');
  assert.equal(L.addDays(old, 1), find(now, 'Kính Pha Lê').milestones.find(m => m.name === 'In BC')!.plan);
});

test('giữ mũi tên nhiều nhịp thì cộng ngày rồi chỉ lưu một lần khi thả', () => {
  const p = find(open(), 'Kính Pha Lê'), el = mark(p, 'In BC'), old = p.milestones.find(m => m.name === 'In BC')!.plan;
  key(el, 'keydown', 'ArrowRight');
  key(el, 'keydown', 'ArrowRight', { repeat: true });
  key(el, 'keydown', 'ArrowRight', { repeat: true });
  key(el, 'keyup', 'ArrowRight');
  assert.equal(L.addDays(old, 3), find(now, 'Kính Pha Lê').milestones.find(m => m.name === 'In BC')!.plan);
});

test('Escape bỏ lần dời đang giữ', () => {
  const p = find(open(), 'Kính Pha Lê'), el = mark(p, 'In BC'), old = p.milestones.find(m => m.name === 'In BC')!.plan;
  key(el, 'keydown', 'ArrowRight');
  key(el, 'keydown', 'Escape');
  key(el, 'keyup', 'ArrowRight');
  assert.equal(find(now, 'Kính Pha Lê').milestones.find(m => m.name === 'In BC')!.plan, old);
});

test('Alt giữa lúc đang dời mốc vẫn thả và lưu lượt mũi tên trước đó', () => {
  const p = find(open(), 'Kính Pha Lê'), el = mark(p, 'In BC'), old = p.milestones.find(m => m.name === 'In BC')!.plan;
  key(el, 'keydown', 'ArrowRight');
  assert.isFalse(key(el, 'keydown', 'ArrowLeft', { altKey: true }));
  key(el, 'keyup', 'ArrowLeft', { altKey: true });
  key(el, 'keyup', 'ArrowRight');
  assert.equal(L.addDays(old, 1), find(now, 'Kính Pha Lê').milestones.find(m => m.name === 'In BC')!.plan);
});

test('lượt kéo dang dở rồi bấm vào mốc của dự án khác thì không dời gì', () => {
  const was = open(), a = mark(find(was, 'Kính Pha Lê'), 'In BC'), b = mark(find(was, 'Dệt Sông Xanh'), 'In BC');
  point(a, 'pointerdown', 500);
  point(a, 'pointermove', 600);
  point(b, 'pointerdown', 300);
  point(b, 'pointerup', 300, 0);
  assert.deepEqual(changed(was), []);
  point(a, 'pointerdown', 500);
  point(a, 'pointermove', 600);
  point(b, 'pointermove', 300, 0);
  point(b, 'pointerup', 300, 0);
  assert.deepEqual(changed(was), [], 'chuột đi qua mà không giữ nút');
});

test('dự án nhiều sản phẩm: kéo hạn này qua hạn kia thì vẫn dời hạn đang kéo', () => {
  const two = (d: Db): Db => ({ ...d, projects: d.projects.map(p => (p.company.includes('Kính Pha Lê') ? { ...p, products: [{ id: 's1', name: 'Báo cáo một', copies: 1, deadline: '2027-01-10' }, { id: 's2', name: 'Báo cáo hai', copies: 1, deadline: '2027-01-20' }] } : p)) });
  const was = open(two), p = find(was, 'Kính Pha Lê'), el = mark(p, 'Báo cáo một');
  point(el, 'pointerdown', 500);
  point(el, 'pointermove', 800);
  point(el, 'pointerup', 800, 0);
  const [one, other] = find(now, 'Kính Pha Lê').products.map(x => x.deadline);
  assert.equal(other, '2027-01-20');
  assert.isAbove(one.localeCompare('2027-01-20'), 0);
});

test('tạo dự án giống thế này từ biểu đồ: dự án mới chỉ có những mục được lưu, như dự án gốc', () => {
  const was = open(), p = find(was, 'Kính Pha Lê');
  show(<MenuHost />);
  act(() => { document.querySelector(`[data-row="${p.id}"] .link`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); });
  click([...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(x => x.textContent === 'Tạo dự án giống thế này')!);
  click(button('Lưu'));
  const made = now.projects.find(x => !was.projects.some(y => y.id === x.id))!;
  assert.equal(made.company, p.company);
  assert.deepEqual(Object.keys(made).filter(k => !(k in p)), []);
});

test('chụm hai ngón trên thanh thời gian: co giãn quanh giữa khung, nhấc một ngón thì khung đứng yên', () => {
  open();
  const bar = document.querySelector<HTMLElement>('.tl-bar')!, said = () => document.querySelector('.tl > strong')!.textContent!;
  const days = () => { const [a, b] = said().split(' đến ').map(x => { const [d, m, y] = x.split('/').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }); return { wide: b - a + 1, mid: (a + b) / 2 }; };
  const touch = (type: string, id: number, x: number) => act(() => { bar.dispatchEvent(new PointerEvent(type, { clientX: x, button: 0, pointerId: id, isPrimary: id === 1, bubbles: true })); });
  const was = days();
  touch('pointerdown', 1, 400);
  touch('pointerdown', 2, 500);
  touch('pointermove', 1, 350);
  touch('pointermove', 2, 550);
  const near = days();
  assert.approximately(near.wide, was.wide / 2, 2);
  assert.approximately(near.mid, was.mid, 2);
  touch('pointerup', 2, 550);
  touch('pointermove', 1, 100);
  touch('pointerup', 1, 100);
  assert.deepEqual(days(), near);
});
