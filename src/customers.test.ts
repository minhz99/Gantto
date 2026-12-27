import { assert, test } from 'vitest';
import { clientOf, clientsOf, dialOf, findClient, labelOf, mergeClient, saveClient, twinOf } from './customers';
import * as L from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import { DEFAULTS, joinTypes, retype, settingsError, typesFrom, typesOf } from './settings';
import type { Db, Project, Settings } from './types';

const p = (id: string, company: string, signed: string, over: Partial<Project> = {}): Project => ({ ...L.blankProject(), id, company, signed, ...over });
const db = (projects: Project[], over: Partial<Db> = {}): Db => ({ version: 2, people: [], projects, assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [], ...over });

test('dự án cũ tự gom theo tên khách hàng, mới nhất ở trên', () => {
  const d = db([p('a', 'Công ty A', '2021-03-01'), p('b', ' công  ty a', '2024-05-01'), p('c', 'Công ty B', '2026-01-01')]);
  assert.deepEqual(clientsOf(d).map(c => [c.id, c.projects.map(x => x.id)]), [['', ['b', 'a']], ['', ['c']]]);
  assert.equal(labelOf(d, { ...d.projects[0], type: 'KTNL' }), 'Công ty A, KTNL 2021');
  assert.equal(labelOf(d, d.projects[2]), 'Công ty B', 'khách hàng có một dự án thì không ghi thêm');
});

test('đặt tên gọi: mọi dự án và tên chuyến đi đổi theo, tìm được bằng cả hai tên', () => {
  const trip = { ...makeSeed('2026-12-24').trips[0], id: 't', project: 'a', title: 'Công ty TNHH Rất Dài (Đợt 2)' };
  const d = db([p('a', 'Công ty TNHH Rất Dài', '2021-03-01'), p('b', 'CÔNG TY TNHH RẤT DÀI', '2024-05-01'), p('c', 'Khác', '')], { trips: [trip] });
  const next = saveClient(d, clientsOf(d).find(c => c.projects.length === 2)!, 'Công ty TNHH Rất Dài', 'Rất Dài', () => 'k');
  assert.deepEqual(next.projects.map(x => x.company), ['Rất Dài', 'Rất Dài', 'Khác']);
  assert.equal(next.trips[0].title, 'Rất Dài (Đợt 2)');
  assert.deepEqual(next.customers, [{ id: 'k', name: 'Công ty TNHH Rất Dài', short: 'Rất Dài' }]);
  assert.equal(findClient(next, 'công ty tnhh rất dài')?.id, 'k');
  assert.equal(L.validate(next), '');
  // Máy chưa cập nhật thêm dự án bằng tên đầy đủ thì vẫn về đúng khách hàng.
  assert.equal(clientOf({ ...next, projects: [...next.projects, p('d', 'Công ty TNHH Rất Dài', '')] }, 'd')?.id, 'k');
  // Dự án vừa thêm trong lúc đang mở biểu mẫu cũng đổi theo.
  const late = { ...next, projects: [...next.projects, p('e', 'Rất Dài', '')] };
  assert.equal(saveClient(late, clientOf(next, 'a')!, 'Công ty TNHH Rất Dài', 'RD', () => '').projects.at(-1)!.company, 'RD');
});

test('hai tên của cùng một khách hàng thì gộp được, dự án không mất', () => {
  const d = db([p('a', 'A', '2021-01-01'), p('b', 'Cty A', '2022-01-01')], { customers: [{ id: 'k1', name: 'Công ty A', short: 'A' }, { id: 'k2', name: 'Cty A', short: '' }] });
  const from = clientOf(d, 'b')!;
  assert.equal(twinOf(d, from, 'Cty A', 'a')?.id, 'k1');
  assert.isUndefined(twinOf(d, from, 'Cty A', 'AB'), 'tên của chính mình thì không tính');
  assert.isUndefined(twinOf(d, { id: '', name: 'Mới', short: '', projects: [] }, 'Mới', ''));
  const next = mergeClient(d, from, clientOf(d, 'a')!);
  assert.deepEqual([next.projects.map(x => x.company), next.customers.map(c => c.id)], [['A', 'A'], ['k1']]);
});

test('loại hình: chọn nhiều, đổi tên thì dự án đổi theo, chữ gõ tay cũ không mất', () => {
  const s: Settings = { ...DEFAULTS, types: [{ key: '1', name: 'KTNL' }, { key: '2', name: 'KKKNK' }] };
  assert.equal(joinTypes(s, ['Khác', 'KKKNK', 'KTNL']), 'KTNL + KKKNK + Khác');
  assert.deepEqual(typesOf(s, 'ktnl+ Tư vấn'), ['KTNL', 'Tư vấn']);
  const list = [p('a', 'A', '', { type: 'ktnl+Tư vấn' }), p('b', 'B', '', { type: 'KKKNK' })];
  const out = retype(list, s, { ...s, types: [{ key: '1', name: 'Kiểm toán năng lượng' }, s.types[1]] });
  assert.equal(out[0].type, 'Kiểm toán năng lượng + Tư vấn');
  assert.strictEqual(out[1], list[1]);
  assert.strictEqual(retype(list, s, s), list);
  assert.deepEqual(typesFrom(list).map(t => t.name), ['KKKNK', 'Tư vấn', 'ktnl']);
  assert.equal(settingsError(s), '');
  for (const name of ['', 'A+B', 'ktnl']) assert.match(settingsError({ ...s, types: [...s.types, { key: '3', name }] }), /Loại hình/);
});

test('thêm sản phẩm vào dự án nhiều loại hình thì mỗi sản phẩm lấy tên một loại, có mốc riêng', () => {
  let n = 0;
  const two = L.addProduct(p('a', 'A', '', { type: 'KTNL + KKKNK' }), () => `s${++n}`);
  assert.deepEqual(two.products.map(x => x.name), ['KTNL', 'KKKNK']);
  for (const x of two.products) assert.isNotEmpty(two.milestones.filter(m => m.product === x.id));
  assert.equal(L.addProduct(two, () => 's3').products[2].name, '');
});

test('file sao lưu của bản cũ mở được: chưa có khách hàng, loại hình lấy từ các dự án', () => {
  const { customers: _, ...old } = makeSeed('2026-12-24'), { types: __, ...settings } = old.settings[0];
  const db = migrate({ ...old, settings: [settings] }) as Db;
  assert.equal(L.validate(db), '');
  assert.deepEqual([db.customers, db.settings[0].types.map(t => t.name)], [[], ['Tư vấn', 'Đánh giá']]);
});

test('số để gọi lấy từ ô số điện thoại, kể cả khi có tên hay nhiều số', () => {
  assert.deepEqual(['0903 123 456', 'Anh Ba 0903.123.456 / 028 3822 1234', '+84 903 123 456', 'máy lẻ 12', ''].map(dialOf), ['0903123456', '0903123456', '+84903123456', '', '']);
});
