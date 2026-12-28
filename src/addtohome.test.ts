import { assert, test } from 'vitest';
import { wayOf } from './addtohome';

test('iPad nhận là iOS dù trình duyệt báo máy Mac', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  assert.equal(wayOf(mac, 5), wayOf(phone, 5));
  assert.equal(wayOf(mac, 0), 'desktop');
});
