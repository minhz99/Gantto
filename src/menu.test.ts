import { assert, test } from 'vitest';
import { tidy } from './menu';

test('menu bỏ mục rỗng, danh sách con rỗng và đường kẻ thừa', () => {
  const a = { label: 'a' }, b = { label: 'b' };
  assert.deepEqual(tidy(['-', false, a, '-', null, '-', { label: 'rỗng', items: [false] }, '-', b, '-', undefined]), [a, '-', b]);
  assert.deepEqual(tidy(['-', false]), []);
});
