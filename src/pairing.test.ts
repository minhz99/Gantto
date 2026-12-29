import { assert, test } from 'vitest';
import { codeIn, deviceName, elsewhere, pairUrl, secret } from './pairing';

const SITE = 'https://gantto.cong-ty-a.workers.dev/';

test('mã QR: đọc lại đúng mã, chỉ nhận mã của chính trang này', () => {
  const code = secret();
  assert.match(code, /^[\w-]{43}$/);
  assert.notEqual(code, secret());
  assert.equal(codeIn(pairUrl(SITE, code), SITE), code);
  assert.equal(codeIn(pairUrl(SITE, code), `${SITE}#lich`), code, 'đang đứng ở trang nào cũng quét được');
  assert.equal(codeIn(`#noi=${code}`, SITE), code);
  assert.isTrue(elsewhere(pairUrl('https://gantto.cong-ty.vn/', code), SITE), 'mã của địa chỉ mới, trang đang mở địa chỉ cũ');
  for (const not of [pairUrl(SITE, code), `${SITE}#noi=ngan`, 'https://vi-du.vn/', 'chữ bất kỳ', '']) assert.isFalse(elsewhere(not, SITE), not);
  for (const bad of [pairUrl('https://ke-xau.workers.dev/', code), `${SITE}#noi=ngan`, `${SITE}#noi=${code}x`, `${SITE}?noi=${code}`, SITE, 'chữ bất kỳ', '']) assert.isNull(codeIn(bad, SITE), bad);
});

test('tên máy để người dùng nhận ra', () => {
  for (const [agent, name] of [
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/18.6 Mobile Safari/604.1', 'iPhone'],
    ['Mozilla/5.0 (Linux; Android 14; SM-S921B Build/UP1A.231005.007; wv) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36', 'SM-S921B'],
    ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36', 'Điện thoại Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', 'Trình duyệt trên Windows'],
    ['lạ', 'Trình duyệt'],
  ]) assert.equal(deviceName(agent), name);
});
