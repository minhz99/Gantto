import { assert, test } from 'vitest';
import { pickPeople, type PersonRow, type PersonSort } from './people';

const row = (name: string, unit: string, open = 0, away = 0, active = true): PersonRow =>
  ({ p: { id: name, name, short: name.split(' ').at(-1)!, dept: 'KT', team: '', active }, unit, unitName: unit === 'KT' ? 'Kỹ thuật' : 'Kinh doanh', open, away });
const rows = [row('Trần Gia Bảo', 'KT', 7, 8), row('Dương Hải Đăng', 'KT', 1, 4), row('Đỗ Văn An', 'KT', 9, 9, false), row('Lý Hà My', 'KD', 4)];
const names = (q = '', unit = '', sort: PersonSort = null) => pickPeople(rows, q, unit, sort).map(r => r.p.name);

test('tìm người không phân biệt dấu, theo từng chữ', () => {
  assert.deepEqual(names('dang'), ['Dương Hải Đăng']);
  assert.deepEqual(names('  ĐĂNG dương '), ['Dương Hải Đăng']);
  assert.deepEqual(names('khong co ai'), []);
});

test('lọc theo bộ phận cùng với ô tìm', () => {
  assert.deepEqual(names('', 'KD'), ['Lý Hà My']);
  assert.deepEqual(names('dang', 'KD'), []);
});

test('xếp theo cột, người đã nghỉ việc luôn nằm cuối', () => {
  assert.deepEqual(names(), ['Trần Gia Bảo', 'Dương Hải Đăng', 'Lý Hà My', 'Đỗ Văn An']);
  assert.deepEqual(names('', '', { by: 'open', down: false }), ['Dương Hải Đăng', 'Lý Hà My', 'Trần Gia Bảo', 'Đỗ Văn An']);
  assert.deepEqual(names('', '', { by: 'open', down: true }), ['Trần Gia Bảo', 'Lý Hà My', 'Dương Hải Đăng', 'Đỗ Văn An']);
  assert.deepEqual(names('', '', { by: 'name', down: false }), ['Trần Gia Bảo', 'Dương Hải Đăng', 'Lý Hà My', 'Đỗ Văn An']);
});

test('không làm đổi danh sách gốc', () => {
  const before = rows.map(r => r.p.id);
  names('', '', { by: 'away', down: true });
  assert.deepEqual(rows.map(r => r.p.id), before);
});
