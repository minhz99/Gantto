import { assert, test } from 'vitest';
import { levelOf, megabytes, partsOf, share, type Use } from './storage';

const use = (total: number, quota: number | null = null): Use => ({ total, quota, parts: { history: 5, snapshots: 9, projects: 1, duties: 2, other: 3 } });

test('chưa chọn gói thì tính theo 500 MB, báo từ 75%, gấp từ 85%', () => {
  assert.deepEqual([374e6, 375e6, 424e6, 425e6, 600e6].map(n => levelOf(use(n))), ['ok', 'near', 'near', 'full', 'full']);
  assert.equal(levelOf(use(600e6, 8e9)), 'ok');
  assert.equal(share(use(4e9, 8e9)), 0.5);
});

test('phần chiếm nhiều nhất ở trên, số viết kiểu Việt Nam', () => {
  assert.deepEqual(partsOf(use(1)).map(p => p.key), ['snapshots', 'history', 'other', 'duties', 'projects']);
  assert.deepEqual([1_500_000, 48_000_000, 8e9].map(megabytes), ['1,5 MB', '48 MB', '8,0 GB']);
});
