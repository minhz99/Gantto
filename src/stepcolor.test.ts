import { assert, test } from 'vitest';
import * as L from './logic';
import { DEFAULTS, newSteps, paintStep, stepColor, stepsFor } from './settings';
import { pastSteps, stepHue, stepKeys } from './stepcolor';
import type { Db, Milestone, Project } from './types';

const step = (name: string, over: Partial<Milestone> = {}): Milestone => ({ key: `m-${name}`, name, plan: '', done: '', ...over });
const project = (id: string, milestones: Milestone[], over: Partial<Project> = {}): Project => ({ ...L.blankProject(), id, company: id, signed: '2027-01-01', milestones, ...over });
const base = (projects: Project[]): Db => ({ version: 2, people: [], projects, assignments: [], duties: [], trips: [], groups: [], settings: [DEFAULTS], customers: [] });

test('màu riêng của mốc hiện trên biểu đồ, mốc chưa chọn màu thì vẫn theo loại mốc', () => {
  const hue = stepHue(DEFAULTS), custom = paintStep(DEFAULTS, step('Họp'), 50);
  assert.deepEqual([hue(step('Họp')), hue(custom), hue({ key: 'khaosat' }), hue(paintStep(DEFAULTS, step('KS', { key: 'khaosat' }), 2))], ['khac', 'n50', 'khaosat', 'n2']);
  const db = base([project('a', [custom, step('Khác')])]), steps = L.steps(db, db.projects[0], '2027-01-02');
  assert.deepEqual(steps.map(hue), ['khac', 'n50', 'khac', 'khac']);
  assert.equal(L.validate(db), '');
});

test('chọn lại đúng màu của loại mốc thì bỏ màu riêng, không để lại trường thừa', () => {
  const m = step('Khảo sát', { key: 'khaosat@s1' }), green = paintStep(DEFAULTS, m, 2);
  assert.deepEqual(green, { ...m, color: 2 });
  assert.deepEqual(paintStep(DEFAULTS, green, 1), m);
  assert.deepEqual(Object.keys(paintStep(DEFAULTS, paintStep(DEFAULTS, m, 50), 3)).sort(), ['color', 'done', 'key', 'name', 'plan']);
  assert.equal(stepColor(DEFAULTS, green), 2);
});

test('mốc đã tạo: bỏ loại mốc và mốc đang có, gộp cùng tên, lấy màu lần gần nhất đã chọn', () => {
  const list = [
    project('a', [step('Nghiệm thu nội bộ', { plan: '2027-01-05', color: 2 }), step('Khảo sát'), step('Đào tạo', { plan: '2027-01-01' })]),
    project('b', [step('nghiệm thu  nội bộ', { plan: '2027-03-05', color: 4 }), step('Bàn giao', { color: 5 }), step('')]),
    project('c', [step('Nghiệm thu nội bộ', { plan: '2027-05-05' })]),
  ];
  assert.deepEqual(pastSteps(list, DEFAULTS, [step('bàn giao')]), [{ name: 'Đào tạo', color: 0 }, { name: 'nghiệm thu  nội bộ', color: 4 }]);
});

test('nhân bản, thêm sản phẩm và đổi loại hình không làm mất màu', () => {
  const p = L.addProduct(project('a', newSteps(DEFAULTS).map(m => (m.key === 'mem' ? paintStep(DEFAULTS, m, 50) : m)), { type: 'A + B' }), (() => { let n = 0; return () => `s${++n}`; })());
  assert.deepEqual(p.milestones.filter(m => L.kindOf(m) === 'mem').map(m => stepColor(DEFAULTS, m)), [50, 50]);
  const s = { ...DEFAULTS, types: [{ key: 't', name: 'T' }], steps: [...DEFAULTS.steps, { key: 'x', name: 'X', range: false, types: ['t'] }] };
  assert.include(stepsFor(newSteps(s, ['T']).map(m => (m.key === 'x' ? { ...m, color: 2 } : m)), s, []).map(m => m.key), 'x');
});

test('chú giải: mỗi màu một ô, đúng các mốc có trên biểu đồ', () => {
  const at = { plan: '2027-01-05' };
  const list = [
    project('a', [step('KS', { key: 'khaosat' }), step('BC', { key: 'mem', ...at }), step('Viết báo cáo', at), step('Họp', { color: 6, ...at })]),
    project('b', [step('In', { key: 'cung' }), step('viết  báo cáo', at), step('Đào tạo', { color: 2, ...at })]),
  ];
  // Màu 6 trùng màu Gửi BC nên chung ô. In BC chưa có ngày thì không vẽ, cũng không có trong chú giải.
  assert.deepEqual(stepKeys(list, DEFAULTS).map(x => [x.hue, x.label]), [['khaosat', 'Khảo sát'], ['mem', 'Gửi BC, Họp'], ['n2', 'Đào tạo'], ['khac', 'Viết báo cáo']]);
  const many = stepKeys([project('c', ['A', 'B', 'C'].flatMap(n => [step(n, at), step(`${n}2`, { color: 2, ...at })]))], DEFAULTS);
  assert.deepEqual(many.map(x => [x.label, x.title]), [['A2, B2 và 1 mốc khác', 'A2, B2, C2'], ['Mốc khác', 'A, B, C']]);
});
