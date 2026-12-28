import { assert, test } from 'vitest';
import { isDue } from './folder';

test('tự sao lưu mỗi ba giờ, đồng hồ máy từng chạy sai cũng không ngừng sao lưu', () => {
  const now = Date.parse('2026-12-28T10:00:00Z'), due = (at: string) => isDue({ at }, now);
  assert.isFalse(isDue(null, now));
  assert.isTrue(due(''), 'chưa lưu lần nào');
  assert.isFalse(due('2026-12-28T08:00:00Z'));
  assert.isTrue(due('2026-12-28T06:59:00Z'));
  assert.isTrue(due('2027-12-28T08:00:00Z'), 'lần trước lưu lúc đồng hồ sai');
});
