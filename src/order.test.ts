import assert from 'node:assert/strict';
import { test } from 'vitest';
import { moveTo } from './order';
import { DEFAULTS, settingsError } from './settings';
import { fromTemplate, TEMPLATES } from './templates';

const id = (x: string) => x;
test('kéo một dòng tới chỗ khác', () => {
  assert.deepEqual(moveTo(['a', 'b', 'c', 'd'], id, 'a', 'c'), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveTo(['a', 'b', 'c', 'd'], id, 'd', 'b'), ['a', 'd', 'b', 'c']);
  assert.deepEqual(moveTo(['a', 'b'], id, 'a', 'khong-co'), ['a', 'b']);
});

test('mọi bộ cài đặt mẫu đều lưu được', () => {
  for (const t of TEMPLATES) {
    const s = fromTemplate(DEFAULTS, t);
    assert.equal(settingsError(s), '', t.name);
    assert.equal(new Set(s.steps.map(x => x.name)).size, s.steps.length, t.name);
  }
});

test('đổi sang mẫu khác thì không còn sót giai đoạn của mẫu trước, mục khác giữ nguyên', () => {
  const from = { ...DEFAULTS, tech: 'Thi công', rules: { near: 7 } };
  const s = fromTemplate(fromTemplate(from, TEMPLATES[1]), TEMPLATES[0]);
  assert.equal(s.rules.stages, undefined);
  assert.deepEqual([s.tech, s.rules.near], ['Thi công', 7]);
});
