import { assert, beforeEach, test } from 'vitest';
import type { Change } from './changes';
import { keep, kept } from './outbox';

let box: Map<string, string>;
beforeEach(() => {
  box = new Map();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } } });
});
const change: Change = { table: 'people', id: 'a', before: { id: 'a', name: 'cũ' }, after: { id: 'a', name: 'mới' } };

test('giữ theo từng tài khoản, gửi xong thì không còn gì trên máy', () => {
  assert.isTrue(keep('u1', [[change]]));
  assert.deepEqual(kept('u1'), [[change]]); assert.deepEqual(kept('u2'), []);
  keep('u1', []);
  assert.equal(box.size, 0); assert.isFalse(keep('', [[change]]));
});

test('nội dung hỏng thì bỏ qua, máy không cho lưu thì báo', () => {
  for (const x of ['hỏng', '{}', '[[]]', '[[null]]', '[[{"table":"la","id":"a"}]]', '[[{"table":"people","id":"a","after":{"id":"b"}}]]']) { box.set('quan-ly-du-an/cho-gui/u1', x); assert.deepEqual(kept('u1'), []); }
  localStorage.setItem = () => { throw new Error('đầy'); };
  assert.isFalse(keep('u1', [[change]]));
});
