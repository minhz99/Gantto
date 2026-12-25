import { assert, test } from 'vitest';
import { explain, offered, retry } from './update';

test('nhân viên chỉ được mời cập nhật khi database đã đủ cho bản mới', () => {
  const r = { version: '1.1.0', date: '', schema: '20270101000000_b' };
  assert.isNull(offered(r, false, '20261225060000_a'));
  assert.equal(offered(r, true, '20261225060000_a'), r);
  assert.equal(offered(r, false, r.schema), r);
  assert.isNotNull(offered({ ...r, schema: '' }, false, ''), 'bản không ghi schema thì ai cũng thấy');
  assert.isNull(offered(null, true, ''));
});

test('mạng lỗi thì thử lại, sai chữ ký thì dừng ngay', async () => {
  let n = 0;
  assert.equal(await retry(async () => { if (++n < 3) throw 'Download request failed with status: 503 Service Unavailable'; return 'xong'; }, [0, 0]), 'xong');
  n = 0;
  let error: unknown;
  await retry(async () => { n++; throw 'The signature verification failed'; }, [0, 0]).catch(e => { error = e; });
  assert.equal(n, 1);
  assert.match(explain(error), /chữ ký/);
  assert.match(explain('Download request failed with status: 503 Service Unavailable'), /quá tải/);
});

test('nơi chính hỏng hẳn thì dùng nơi dự phòng, cả hai hỏng thì báo lỗi nơi chính', async () => {
  const busy = async () => { throw 'Download request failed with status: 503 Service Unavailable'; };
  assert.equal(await retry<string>(busy, [0], async () => 'dự phòng'), 'dự phòng');
  let error: unknown;
  await retry<string>(busy, [0], async () => { throw new Error('không có'); }).catch(e => { error = e; });
  assert.match(String(error), /503/);
  await retry<string>(async () => { throw 'The signature verification failed'; }, [0], async () => 'dự phòng').catch(e => { error = e; });
  assert.match(String(error), /signature/);
});
