// @vitest-environment happy-dom
import { act, useEffect } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import * as L from './logic';
import { makeSeed } from './seed';
import { settingsOf, workName } from './settings';
import { replaceAll, useStore } from './store';
import { show } from './testui';
import type { Db } from './types';
import { dm, wd } from './ui';
import { AssignForm } from './views/AssignForm';

let edit = false, db: Db;
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => ({ ...real.useAccess(), edit }) };
});
const Peek = () => { const now = useStore().db; useEffect(() => { db = now; }, [now]); return null; };
beforeEach(() => { act(() => replaceAll(makeSeed('2026-12-30'))); show(<Peek />); });

const text = () => document.querySelector('dialog')!.textContent!;
const rows = () => [...document.querySelectorAll('dialog .list li')].map(x => [x.querySelector('b')!.textContent, x.querySelector('small')?.textContent?.split(', ').sort()]);
/** Việc của một dự án trong một ngày, như ô ở màn hình Theo dự án đang ghi. */
function busyDay(own: boolean) {
  const all = L.withTrips(db).assignments, s = settingsOf(db), work = [...all, ...L.surveyWork(db.projects, all, db.trips, '1000-01-01', '9000-01-01', s)].filter(a => a.project && db.projects.some(p => p.id === a.project));
  const at = work.find(a => (own ? db.assignments.some(x => x.id === a.id) : L.isSurvey(a)))!, same = work.filter(a => a.project === at.project && a.date === at.date);
  const by = L.groupBy(same, a => workName(s, a)), name = (id: string) => db.people.find(p => p.id === id)!.name;
  return { project: db.projects.find(p => p.id === at.project)!, date: at.date, want: [...by].map(([job, list]) => [job, [...new Set(list.map(a => name(a.person)))].sort()]) };
}

test('nhân viên bấm ô có việc của một dự án thì thấy ngày đó ai làm gì', () => {
  edit = false;
  const draw = show(null);
  for (const own of [true, false]) {
    const { project, date, want } = busyDay(own);
    draw(<AssignForm key={`${own}`} draft={{ people: [], from: date, to: date, project: project.id }} onClose={() => {}} />);
    assert.deepEqual(rows(), want, own ? 'việc đã xếp' : 'việc theo mốc');
    assert.notInclude(text(), 'Chưa có việc nào');
    assert.equal(document.querySelector('dialog h2')!.textContent, `${project.company}, ${wd(date)} ${dm(date)}`);
  }
});

test('ngày dự án không có ai thì mới báo chưa có việc', () => {
  edit = false;
  show(<AssignForm draft={{ people: [], from: '2031-06-04', to: '2031-06-04', project: db.projects[0].id }} onClose={() => {}} />);
  assert.include(text(), 'Chưa có việc nào trong ngày này.');
});

test('người xếp lịch cũng thấy ai đã được xếp trước khi thêm người', () => {
  edit = true;
  const { project, date, want } = busyDay(true);
  show(<AssignForm draft={{ people: [], from: date, to: date, project: project.id }} onClose={() => {}} />);
  assert.deepEqual(rows(), want);
  assert.equal(document.querySelector('dialog h2')!.textContent, `${project.company}, ${wd(date)} ${dm(date)}`);
  show(<AssignForm draft={{ people: [], from: '2031-06-04', to: '2031-06-04', project: project.id }} onClose={() => {}} />);
  assert.equal([...document.querySelectorAll('dialog h2')].at(-1)!.textContent, 'Phân công nhóm', 'ngày trống thì chỉ là phân công');
});
