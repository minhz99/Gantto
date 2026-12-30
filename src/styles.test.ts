import fs from 'node:fs';
import { assert, test } from 'vitest';

const css = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
/** Mọi giá trị của một màu, từng cặp sáng và tối. Gantto Admin đặt lại --bg nên có hai cặp. */
const pairs = (name: string) => [...css.matchAll(new RegExp(`--${name}: light-dark\\((#\\w+), (#\\w+)\\)`, 'g'))].map(m => [m[1], m[2]]);
function light(hex: string) {
  const full = hex.length === 4 ? hex.replace(/\w/g, '$&$&') : hex;
  const [r, g, b] = [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16) / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4));
  return .2126 * r + .7152 * g + .0722 * b;
}
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('viền ô nhập đủ rõ trên mọi nền, sáng và tối (WCAG 1.4.11)', () => {
  const [field] = pairs('field'), grounds = ['bg', 'card', 'zone-soft'].flatMap(pairs);
  assert.equal(grounds.length, 4);
  for (const ground of grounds) for (const i of [0, 1]) assert.isAtLeast(contrast(field[i], ground[i]), 3, `${field[i]} trên ${ground[i]}`);
});

test('viền con trỏ màu trắng chỉ dành cho thanh trên cùng, không lan vào hộp thoại mở từ đó (WCAG 2.4.7)', () => {
  const [on] = css.match(/^\.top :focus-visible.*$/m) ?? [];
  for (const inside of ['dialog', '.shot-cover', '.shot-done', '.due-pop']) assert.include(on?.match(/:not\((.*?)\)/)?.[1], `${inside} *`);
  assert.include(on, ':not(:where(', 'không có :where thì quy tắc này đè viền xanh của thanh dưới trên điện thoại, trong web.css');
  assert.match(css, /\.top nav a\[aria-current\]:focus-visible \{ outline-color: var\(--link\) \}/, 'thẻ của trang đang mở có nền sáng');
  for (const ground of [...pairs('card'), ...pairs('bg')]) for (const i of [0, 1]) assert.isAtLeast(contrast(pairs('link')[0][i], ground[i]), 3);
});

test('viền đỏ chỉ dành cho ô nhập sai, vì React ghi aria-invalid="false" cho ô nhập đúng', () => {
  assert.match(css, /\[aria-invalid=true\] \{ border-color: var\(--red\) \}/);
  assert.notMatch(css, /\[aria-invalid\]/);
});

test('mọi câu báo lỗi dùng một kiểu .warn, không dùng class chưa có kiểu', () => {
  const views = new URL('./views/', import.meta.url);
  for (const f of fs.readdirSync(views)) assert.notMatch(fs.readFileSync(new URL(f, views), 'utf8'), /className="[^"]*\berror\b/, f);
});

test('nhãn có màu chữ riêng và đủ rõ trên nền của mọi giai đoạn, dù nằm trong dòng chữ mờ (WCAG 1.4.3)', () => {
  assert.match(css, /^\.tag \{[^}]*[ ;]color: var\(--ink\)/m);
  const [ink] = pairs('ink'), stages = [...css.matchAll(/^\.s-\w+ \{ background: light-dark\((#\w+), (#\w+)\)/gm)];
  assert.isNotEmpty(stages);
  for (const [rule, ...ground] of stages) for (const i of [0, 1]) assert.isAtLeast(contrast(ink[i], ground[i]), 4.5, rule);
});
