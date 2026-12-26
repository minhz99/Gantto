import { assert, test } from 'vitest';
import { hold, holding, QUIET_MS, quietClock, watchBusy } from './quiet';

const MIN = 60_000;

test('rảnh đủ lâu mới được tự cài, chạm vào là tính lại', () => {
  const c = quietClock(0);
  let t = 0;
  while (t < QUIET_MS - MIN) assert.isFalse(c.look(t += MIN));
  c.use(t);
  for (let i = 1; i * MIN < QUIET_MS; i++) assert.isFalse(c.look(t += MIN));
  assert.isTrue(c.look(t += MIN));
});

test('máy vừa ngủ dậy thì không cài ngay trước mặt người dùng', () => {
  const c = quietClock(0);
  let t = 0;
  while (!c.look(t += MIN));
  assert.isFalse(c.look(t += 8 * 60 * MIN));
  assert.isFalse(c.look(t += MIN));
  assert.isFalse(c.look(t - 60 * MIN), 'đồng hồ bị chỉnh lùi');
});

test('đang sao lưu, đang gửi file thì chờ, việc hỏng cũng được gỡ', async () => {
  let fail = () => {};
  const job = hold(new Promise<void>((_, no) => { fail = () => no(new Error('hỏng')); })).catch(() => 'hỏng');
  assert.isTrue(holding());
  fail();
  assert.equal(await job, 'hỏng');
  assert.isFalse(holding());
  let sending = true;
  const off = watchBusy(() => sending);
  assert.isTrue(holding());
  sending = false;
  assert.isFalse(holding());
  off();
});
