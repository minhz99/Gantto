import { assert, test } from 'vitest';
import { pack, settleStaff, unpack } from './handover';

const OWN = 'quan-ly-du-an/', TOKEN = 'sb-abcdefghijklmnopqrst-auth-token', LINK = '{"url":"https://a","key":"k"}';
const box = (start: Record<string, string>) => {
  const m = new Map(Object.entries(start));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), keys: () => [...m.keys()] };
};
const machine = () => box({ [`${OWN}ket-noi`]: LINK, [`${OWN}may-luu-ho-so`]: '{"device":"d","dir":"D:\\\\Hồ sơ"}', [`${OWN}thu-muc-sao-luu`]: 'x', [`${OWN}chay-nen`]: '1', [`${OWN}tu-cap-nhat`]: '0.24.0', [TOKEN]: 'phiên', khac: '1' });

test('Gantto Admin nhận đủ kết nối, phiên, máy lưu hồ sơ, thư mục sao lưu và chạy nền', async () => {
  const old = machine(), admin = box({}), o = JSON.parse(JSON.stringify(await pack(true, true, 't1', old)));
  assert.isTrue(unpack(o, admin));
  assert.deepEqual([...admin.m.keys()].sort(), [`${OWN}chay-nen`, `${OWN}ket-noi`, `${OWN}may-luu-ho-so`, `${OWN}thu-muc-sao-luu`, TOKEN].sort());
  assert.equal(admin.getItem(`${OWN}may-luu-ho-so`), old.getItem(`${OWN}may-luu-ho-so`));
  assert.isTrue(o.autostart);
});

test('đã giao thì Gantto bỏ đúng phiên đó và thôi làm máy lưu hồ sơ, chỉ dọn một lần', async () => {
  const old = machine(), { session } = await pack(true, true, 't1', old), given = { at: 't1', session, used: true };
  assert.isTrue(await settleStaff(given, old));
  assert.isNull(old.getItem(TOKEN));
  assert.isNull(old.getItem(`${OWN}may-luu-ho-so`));
  assert.equal(old.getItem(`${OWN}ket-noi`), LINK, 'nhân viên dùng chung máy vẫn vào được công ty');
  old.setItem(TOKEN, 'phiên của quản lý dự án');
  old.setItem(`${OWN}chay-nen`, '1');
  assert.isFalse(await settleStaff(given, old));
  assert.equal(old.getItem(TOKEN), 'phiên của quản lý dự án');
  assert.equal(old.getItem(`${OWN}chay-nen`), '1');
});

test('gói đã gửi mà chưa được nhận thì chỉ bỏ phiên, giữ nguyên cài đặt', async () => {
  const old = machine(), { session } = await pack(true, false, 't1', old);
  assert.isFalse(await settleStaff({ at: 't1', session }, old));
  assert.isNull(old.getItem(TOKEN));
  assert.isNotNull(old.getItem(`${OWN}may-luu-ho-so`));
  assert.isFalse(await settleStaff(null, old));
});

test('chỉ gửi cài đặt thì không có phiên trong gói', async () => {
  const o = await pack(false, false, 't1', machine());
  assert.equal(o.session, '');
  assert.notInclude(JSON.stringify(o), 'phiên');
});

test('Gantto Admin không ghi đè thứ đang có, không trộn hai công ty', async () => {
  const o = await pack(true, false, 't1', machine());
  const same = box({ [`${OWN}ket-noi`]: LINK, [TOKEN]: 'phiên riêng' });
  assert.isTrue(unpack(o, same));
  assert.equal(same.getItem(TOKEN), 'phiên riêng');
  const other = box({ [`${OWN}ket-noi`]: 'công ty khác' });
  assert.isFalse(unpack(o, other));
  assert.equal(other.m.size, 1);
});
