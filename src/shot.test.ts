import { assert, test } from 'vitest';
import { between, settle, sharpness } from './shot';

test('vùng chọn: kéo chiều nào cũng ra cùng một vùng, chỗ cuộn lấy theo góc trên bên trái', () => {
  const a = { x: 50, y: 20, left: 0, top: 0 }, b = { x: 1500, y: 300, left: 800, top: 120 };
  const want = { area: { x: 50, y: 20, w: 1450, h: 280 }, left: 0, top: 0 };
  assert.deepEqual(between(a, b), want);
  assert.deepEqual(between(b, a), want);
  assert.deepEqual(between({ ...a, y: 300 }, { ...b, y: 20 }), { ...want, top: 120 });
});

test('độ nét: thường gấp đôi, ảnh rất lớn thì giảm để vẫn vẽ được', () => {
  assert.equal(sharpness(1000, 600, 1), 2);
  assert.equal(sharpness(1000, 600, 3), 3);
  const [w, h] = [1600, 20_000], s = sharpness(w, h, 1);
  assert.isAtMost(h * s, 16_000);
  assert.isAtMost(w * h * s * s, 80_000_001);
});

test('kiểu chữ đưa vào ảnh: xét sẵn điều kiện màn hình, giữ nguyên phần còn lại', () => {
  const css = '@font-face{font-family:x;src:url(a.woff2)}/* a */:root{--b:1}@media (max-width: 520px){.a{border:solid var(--c)}}@media print{.b{color:red}}';
  assert.equal(settle(css, c => c === '(max-width: 520px)'), 'html{--b:1}@media all{.a{border:solid var(--c)}}@media not all{.b{color:red}}');
});
