import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import type { Backend } from './backend';
import type { Db } from './types';
import { makeSeed } from './seed';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.doUnmock('./cloud'); vi.resetModules(); });

type Listener = Parameters<Backend['listen']>[0];
/** Máy chủ giả: đếm số lần tải mốc của những dự án không được xem. */
async function open(role: string) {
  vi.useFakeTimers({ now: new Date('2026-12-28T02:00:00Z') });
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const who = { id: 'u1', name: 'A', username: 'a', role, person: 'kt1' };
  const count = { load: 0, surveys: 0 };
  let seq = 0, on!: Listener, change = (db: Db): Db => db;
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user: { ...who }, upgrade: false }),
    load: async (_: number, base: Db) => { count.load++; return { seq, db: change(base) }; },
    surveys: async () => { count.surveys++; return []; },
    listen: (l: Listener) => { on = l; return () => {}; },
    asleep: async () => false,
  } }));
  await import('./store');
  const settle = async () => { for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(0); };
  await vi.waitFor(() => assert.ok(on));
  await settle();
  return { count, who, settle, push: async (f: (db: Db) => Db) => { change = f; seq++; on.version(seq); await settle(); }, account: async () => { on.account('u1'); await settle(); } };
}

test('nhân viên: mốc của dự án khác chỉ tải lại khi dự án, cài đặt đổi hoặc đã lâu', async () => {
  const s = await open('nhanvien');
  assert.deepEqual(s.count, { load: 1, surveys: 1 });
  await s.push(db => ({ ...db, duties: [] }));
  assert.deepEqual(s.count, { load: 2, surveys: 1 }, 'chấm công thì không');
  await s.push(db => ({ ...db, projects: [] }));
  assert.equal(s.count.surveys, 2, 'dự án đổi');
  await s.push(db => ({ ...db, settings: [] }));
  assert.equal(s.count.surveys, 3, 'cài đặt đổi');
  await s.push(db => ({ ...db, duties: [] }));
  await vi.advanceTimersByTimeAsync(5 * 60_000 + 1000);
  assert.equal(s.count.surveys, 4, 'để yên thì sau năm phút tự tải');
});

test('quyền tài khoản đổi thì tải lại ngay', async () => {
  const s = await open('nhanvien');
  await s.push(db => ({ ...db, duties: [] }));
  const before = s.count.surveys;
  await s.account();
  assert.equal(s.count.surveys, before + 1);
  s.who.role = 'quanly';
  await s.account();
  assert.equal(s.count.surveys, before + 1, 'người thấy mọi dự án thì không cần');
});

test('thay đổi chưa gửi còn nguyên sau khi đăng nhập bằng mật khẩu tạm', async () => {
  const seed = makeSeed('2026-12-28'), before = seed.projects[0], after = { ...before, note: 'Sửa lúc mất mạng' }, key = 'quan-ly-du-an/cho-gui/u1';
  const disk = new Map([[key, JSON.stringify([[{ table: 'projects', id: before.id, before, after }]])]]);
  vi.stubGlobal('__CLOUD__', { target: 'app', url: 'https://thu.invalid', key: 'thu', fixed: true });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => disk.set(k, v), removeItem: (k: string) => disk.delete(k) });
  let user: unknown = null;
  const sent: unknown[] = [];
  vi.doMock('./cloud', () => ({ cloud: {
    me: async () => ({ user, upgrade: false }),
    load: async () => ({ seq: 1, db: seed }),
    surveys: async () => [],
    save: async (saved: unknown) => { sent.push(saved); return { from: 1, seq: 2, saved }; },
    listen: () => () => {},
    asleep: async () => false,
  } }));
  const store = await import('./store'), who = { id: 'u1', name: 'A', username: 'a', role: 'dieuphoi', person: 'kt1' };
  user = { ...who, mustChange: true };
  await store.connect();
  assert.equal(sent.length, 0, 'chưa đổi mật khẩu thì chưa gửi');
  assert.ok(disk.has(key), 'vẫn giữ trên máy');
  user = { ...who, mustChange: false };
  await store.connect();
  await vi.waitFor(() => assert.equal(sent.length, 1));
  assert.ok(JSON.stringify(sent[0]).includes('Sửa lúc mất mạng'));
});
