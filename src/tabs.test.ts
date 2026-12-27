import { assert, test } from 'vitest';
import { tabName } from './tabs';

test('chỉ nhân viên thấy tên thẻ riêng, người quản lý giữ tên gốc', () => {
  assert.deepEqual([['tong-quan', 'Tổng quan'], ['dieu-phoi', 'Điều phối'], ['du-an', 'Dự án']].flatMap(([id, label]) => [tabName(id, label, 'n1'), tabName(id, label, '')]),
    ['Việc của tôi', 'Tổng quan', 'Lịch', 'Điều phối', 'Dự án', 'Dự án']);
});
