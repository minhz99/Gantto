import { assert, test } from 'vitest';
import { FULL, SLOW } from './backend';
import { problem } from './failure';

test('database đầy hoặc lần lưu chạy quá lâu thì báo bằng tiếng Việt và giữ mã lỗi để xử lý riêng', () => {
  const full = problem({ code: '25006', message: 'cannot execute INSERT in a read-only transaction' }, 405);
  assert.deepEqual([full.message, full.code], [FULL, '25006']);
  const slow = problem({ code: '57014', message: 'canceling statement due to statement timeout' }, 500);
  assert.deepEqual([slow.message, slow.code, slow.status], [SLOW, '57014', 500]);
  assert.equal(problem({ code: 'XX000', message: 'boom' }, 500).code, '');
});

test('database đứt giữa chừng thì là mất kết nối, thay đổi được giữ để gửi lại', () => {
  assert.equal(problem({ code: '', message: '' }, 400).status, 0);
  assert.equal(problem({ code: '22P02', message: 'invalid input' }, 400).status, 422, 'bị từ chối thật thì vẫn báo');
});
