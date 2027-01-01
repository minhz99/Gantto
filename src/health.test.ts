import { assert, test } from 'vitest';
import { moodOf, troubles, type Beat } from './health';

const good: Beat = { ok: '2026-12-29T18:00:00Z', fail: null, note: '', late: false };
test('phần chạy nền: chưa bật thì không báo, trễ thì báo, sao lưu hỏng một lần cũng báo', () => {
  assert.deepEqual([null, good, { ...good, late: true }, { ...good, note: 'hỏng' }].map(b => [moodOf('backup', b), moodOf('push', b)]), [['off', 'off'], ['ok', 'ok'], ['bad', 'bad'], ['bad', 'ok']]);
  assert.deepEqual(troubles({ backup: { ...good, late: true }, push: null, pull: 0, size: 0, waiting: 0 }), ['backup']);
  assert.deepEqual([undefined, good, { ...good, late: true }, { ...good, note: 'hỏng' }].map(b => moodOf('tidy', b)), ['off', 'ok', 'ok', 'bad'], 'trễ thì dòng sao lưu đã báo');
  assert.deepEqual(troubles({ backup: good, push: null, tidy: { ...good, note: 'hỏng' }, pull: 0, size: 0, waiting: 0 }), ['tidy']);
  assert.deepEqual(troubles({ backup: null, push: good, pull: 0, size: 0, waiting: 0 }), []);
});
