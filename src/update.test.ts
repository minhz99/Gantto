import { assert, test } from 'vitest';
import { offered } from './update';

test('nhân viên chỉ được mời cập nhật khi database đã đủ cho bản mới', () => {
  const r = { version: '1.1.0', date: '', schema: '20270101000000_b' };
  assert.isNull(offered(r, false, '20261225060000_a'));
  assert.equal(offered(r, true, '20261225060000_a'), r);
  assert.equal(offered(r, false, r.schema), r);
  assert.isNotNull(offered({ ...r, schema: '' }, false, ''), 'bản không ghi schema thì ai cũng thấy');
  assert.isNull(offered(null, true, ''));
});
