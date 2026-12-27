import { assert, beforeEach, test } from 'vitest';
import { forget, recall, remember } from './offline';
import { makeSeed } from './seed';

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
});

test('bản web nhớ lần tải gần nhất để mở lúc mất mạng, đăng xuất là xoá', () => {
  const user = { id: 'u1', username: 'a@b.vn', name: 'A', role: 'nhanvien' as const, person: 'kt1', mustChange: false }, db = makeSeed('2026-12-27');
  assert.isNull(recall());
  remember({ user, seq: 42, db, others: [] });
  assert.deepEqual(recall(), { user, seq: 42, db, others: [] });
  mem.set('quan-ly-du-an/ban-gan-nhat', JSON.stringify({ user, seq: 1, db: { ...db, duties: null }, others: [] }));
  assert.isNull(recall(), 'bản hỏng thì không dùng');
  remember({ user, seq: 42, db, others: [] });
  forget();
  assert.isNull(recall());
});
