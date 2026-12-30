import { assert, test } from 'vitest';
import release from './release.json';
import { automatic, explain, lines, offered, retry } from './update';

test('nhân viên chỉ được mời cập nhật khi database đã đủ cho bản mới', () => {
  const r = { version: '1.1.0', date: '', schema: '20270101000000_b' };
  assert.isNull(offered(r, false, '20261225060000_a'));
  assert.equal(offered(r, true, '20261225060000_a'), r);
  assert.equal(offered(r, false, r.schema), r);
  assert.isNotNull(offered({ ...r, schema: '' }, false, ''), 'bản không ghi schema thì ai cũng thấy');
  assert.isNull(offered(null, true, ''));
});

test('mở phần mềm thì tự cài bản mới, trừ bản đã tự cài hỏng và bản quản trị phải nâng cấp database', () => {
  const r = { version: '1.1.0', date: '', schema: 'b' };
  assert.isTrue(automatic(r, false, 'b', 'a', null), 'nhân viên: chỉ được mời khi database đã đủ');
  assert.isTrue(automatic(r, true, 'b', 'b', '1.0.0'));
  assert.isTrue(automatic(r, true, '', 'b', null), 'không hỏi được database nhưng bản mới không đổi gì');
  assert.isFalse(automatic(r, true, 'a', 'a', null));
  assert.isTrue(automatic(r, true, 'b', 'a', null), 'database đã được nâng cấp từ máy khác');
  assert.isTrue(automatic({ ...r, self: 'a' }, true, 'a', 'a', null), 'database tự nâng cấp được');
  assert.isFalse(automatic({ ...r, self: 'a5' }, true, 'a', 'a', null), 'database còn cũ hơn mốc tự nâng cấp');
  assert.isFalse(automatic({ ...r, self: 'a' }, true, '', 'a', null), 'không hỏi được database');
  assert.isFalse(automatic(r, false, 'b', 'b', '1.1.0'), 'đã tự cài một lần');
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

test('bản nào cũng có vài dòng ghi chú ngắn cho người dùng, viết trong src/release.json', () => {
  assert.equal(release.version, __VERSION__, 'tăng phiên bản thì viết ghi chú mới');
  assert.isNotEmpty(release.notes);
  for (const x of release.notes) assert.isAtMost(x.length, 120, x);
  assert.deepEqual(lines(release.notes.join('\n')), release.notes, 'mỗi ghi chú nằm gọn trong một dòng');
  assert.deepEqual([lines(undefined), lines(' Một \r\n\nHai\n')], [[], ['Một', 'Hai']]);
});
