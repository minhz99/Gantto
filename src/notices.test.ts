import { dmTime } from './dates';
import { assert, test } from 'vitest';
import * as L from './logic';
import { DEFAULTS as SET } from './settings';
import { describe, dueFor, entries, type Dates, type Notice } from './notices';
import type { Db, Milestone } from './types';

const ms = (key: string, plan = '', done = '', from?: string): Milestone => ({ key, name: key.toUpperCase(), plan, done, ...(from ? { from } : {}) });
const dates = (over: Partial<Dates> = {}): Dates => ({ deadline: '2027-01-10', milestones: [ms('mem', '2027-01-01')], products: [], ...over });
const change = (seq: number, at: string, before: Dates | null, after: Dates | null, over: Partial<Notice> = {}): Notice =>
  ({ seq, at: `2026-12-24T${at}:00Z`, who: 'Lan', project: 'p1', added: !before, before, after, ...over });

test('kể lại đúng những gì đã đổi', () => {
  assert.deepEqual(describe(dates(), dates({ deadline: '2027-02-01', milestones: [ms('mem', '2027-01-01', '2026-12-30'), ms('gopy', '2027-01-20', '', '2027-01-05')] })), [
    'Thời hạn: 10/01/2027 → 01/02/2027', 'MEM: xong 30/12/2026', 'Thêm mốc GOPY, 05/01/2027 – 20/01/2027']);
  assert.deepEqual(describe(dates(), dates({ deadline: '', milestones: [] })), ['Thời hạn: 10/01/2027 → chưa đặt', 'Bỏ mốc MEM']);
});

test('thêm sản phẩm không bị kể thành bỏ hết mốc cũ', () => {
  const a = { ...L.blankProject(), id: 'p1', type: 'KTNL', ...dates() };
  let n = 0;
  const b = L.addProduct(a, () => `s${++n}`);
  b.products[1].name = 'KKKNK'; b.products[1].deadline = '2027-03-31';
  assert.deepEqual(describe(a, b), ['Thêm sản phẩm KTNL, hạn 10/01/2027', 'Thêm sản phẩm KKKNK, hạn 31/03/2027']);
});

test('gộp các lần sửa liền nhau, bỏ lần sửa rồi trả lại như cũ', () => {
  const at = (d: string) => dates({ deadline: d });
  const list = entries([
    change(1, '08:00', at('2027-01-10'), at('2027-01-11')), change(2, '08:10', at('2027-01-11'), at('2027-01-15')),
    change(3, '08:20', at('2027-01-10'), at('2027-01-12'), { project: 'p2' }), change(4, '08:30', at('2027-01-12'), at('2027-01-10'), { project: 'p2' }),
    change(5, '12:00', at('2027-01-15'), at('2027-01-20')),
  ]);
  assert.deepEqual(list.map(e => [e.seq, e.lines]), [[5, ['Thời hạn: 15/01/2027 → 20/01/2027']], [2, ['Thời hạn: 10/01/2027 → 15/01/2027']]]);
});

test('nhập nhiều dự án một lúc chỉ là một thông báo', () => {
  const list = entries(['p1', 'p2', 'p3'].map((project, i) => change(i + 1, '09:00', null, null, { project })));
  assert.deepEqual(list.map(e => [e.seq, e.projects]), [[3, ['p1', 'p2', 'p3']]]);
});

test('nhắc hạn cho các vai tính là dự án của mình, không nhắc người ngoài', () => {
  const p = { ...L.blankProject(), id: 'p1', company: 'X', signed: '2026-12-01', tech: 'a', helpers: ['b'], ...dates({ deadline: '2026-12-31', milestones: [ms('mem', '2026-12-20'), ms('cung', '2027-01-20')] }) };
  const db: Db = { version: 2, people: [], projects: [p], assignments: [], duties: [], trips: [], groups: [], settings: [], customers: [] };
  const seen = (who: string) => dueFor(db, who, '2026-12-24').map(x => x.step.key);
  assert.deepEqual([seen('a'), seen('b'), seen('c'), seen('')], [['mem', 'han'], [], [], []]);
  db.settings = [{ ...SET, rules: { roles: [{ key: 'KT', n: 1, quiet: true }, { key: 'helpers', n: 1 }] } }];
  assert.deepEqual([seen('a'), seen('b')], [[], ['mem', 'han']]);
});

test('giờ của thông báo viết ngày kiểu 30/12, như mọi nơi khác', () => {
  assert.equal(dmTime(new Date(2026, 11, 30, 7, 5).toISOString()), '30/12 07:05');
});
