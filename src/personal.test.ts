import { assert, beforeEach, test } from 'vitest';

/** Trình duyệt giả, đủ cho phần lưu trên máy. */
class Box { [k: string]: unknown; getItem(k: string) { return (this[k] as string) ?? null; } setItem(k: string, v: string) { this[k] = v; } removeItem(k: string) { delete this[k]; } }
const root = { dataset: {} as Record<string, string>, style: { zoom: '' } };
Object.assign(globalThis, { document: { documentElement: root }, localStorage: new Box(), sessionStorage: new Box() });
const { DEFAULTS, idle, personal, readPersonal, sessionStore, setPersonal, store, stored } = await import('./personal');
beforeEach(() => { Object.assign(globalThis, { localStorage: new Box(), sessionStorage: new Box() }); });

test('cài đặt hỏng hay lạ thì dùng mặc định, phần còn đúng vẫn giữ', () => {
  for (const x of [null, '', 'hỏng', 'null', '{"theme":"tím","size":7,"lock":-1,"shots":3}']) assert.deepEqual(readPersonal(x), DEFAULTS);
  assert.deepEqual(readPersonal('{"theme":"dark","size":9,"keep":false}'), { ...DEFAULTS, theme: 'dark', keep: false });
  assert.equal(readPersonal('{"shots":"D:\\\\Ảnh"}').shots, 'D:\\Ảnh');
});

test('sáng tối và cỡ chữ đổi ngay, về mặc định thì như cũ', () => {
  setPersonal({ theme: 'dark', size: 115 });
  assert.equal(root.dataset.theme, 'dark'); assert.equal(root.style.zoom, '1.15');
  setPersonal(DEFAULTS);
  assert.notProperty(root.dataset, 'theme'); assert.equal(root.style.zoom, '');
});

test('không giữ đăng nhập thì phiên không nằm lại trên máy', () => {
  const k = 'sb-abc-auth-token';
  sessionStore.setItem(k, 'phiên');
  assert.equal(localStorage.getItem(k), 'phiên');
  setPersonal({ keep: false });
  assert.isNull(localStorage.getItem(k)); assert.equal(sessionStore.getItem(k), 'phiên');
  sessionStore.setItem(k, 'mới');
  assert.isNull(localStorage.getItem(k));
  setPersonal({ keep: true });
  assert.equal(localStorage.getItem(k), 'mới'); assert.isNull(sessionStorage.getItem(k));
  sessionStore.removeItem(k);
  assert.isNull(sessionStore.getItem(k)); assert.isTrue(personal().keep);
});

test('tự khoá đúng số phút, tắt thì không bao giờ khoá', () => {
  assert.isFalse(idle(5, 1000, 1000 + 299_999)); assert.isTrue(idle(5, 1000, 301_000));
  assert.isFalse(idle(0, 1000, 9e12)); assert.isFalse(idle(5, 0, 9e12));
});

test('bộ nhớ trình duyệt đầy thì lựa chọn vẫn ăn tới khi đóng trang', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  const box = new Box();
  box.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  Object.assign(globalThis, { localStorage: box });
  setPersonal({ theme: 'dark' });
  store('thu', 'a');
  assert.deepEqual([personal().theme, stored('thu')], ['dark', 'a']);
  store('thu', null);
  assert.isNull(stored('thu'));
  Object.defineProperty(globalThis, 'localStorage', was);
  setPersonal({ theme: 'auto' });
});
