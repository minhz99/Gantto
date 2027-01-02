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

test('thẻ nổi mở từ thanh trên cùng được xuống dòng, không theo luật giữ một dòng của các nút ở đó', () => {
  assert.match(css, /^\.actions \{[^}]*white-space: nowrap/m);
  const other = (name: string) => fs.readFileSync(new URL(`./${name}.css`, import.meta.url), 'utf8');
  for (const [from, rule] of [[other('account'), '.due-pop'], [other('shot'), '.shot-done']]) assert.include(from.split('\n').find(x => x.startsWith(`${rule} {`)), 'white-space: normal', rule);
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

test('tên tháng trên thanh thời gian đọc được cả trong vùng đang chọn, vùng đó phủ thêm màu nhấn (WCAG 1.4.3)', () => {
  const gantt = fs.readFileSync(new URL('./gantt.css', import.meta.url), 'utf8');
  assert.match(gantt, /^\.tl-bar > span \{[^}]*[ ;]color: var\(--ink\)/m);
  const shares = [...gantt.matchAll(/\.tl-view[^{]*\{[^}]*color-mix\(in srgb, var\(--link\) (\d+)%/g)].map(m => Number(m[1]) / 100), rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  assert.isNotEmpty(shares);
  for (const share of shares) for (const i of [0, 1]) {
    const zone = rgb(pairs('zone')[0][i]), link = rgb(pairs('link')[0][i]), mixed = `#${zone.map((v, k) => Math.round(v * (1 - share) + link[k] * share).toString(16).padStart(2, '0')).join('')}`;
    assert.isAtLeast(contrast(pairs('ink')[0][i], mixed), 4.5, `${share} ${mixed}`);
  }
});

test('nhãn của khoảng thời gian đủ rộng cho mọi ngày, để bấm Tiến liên tiếp không trượt sang nút khác', () => {
  const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), width = (text: string, rule: RegExp) => Number(text.match(rule)?.[1] ?? 0);
  // Đo trên Edge với phông của ứng dụng: nhãn dài nhất "24/04 – 04/06" rộng 142,6px, hai ngày trên thanh thời gian rộng 218,7px.
  assert.isAtLeast(width(css, /^\.period-at \.period-now \{ min-width: (\d+)px/m), 143);
  assert.isAtLeast(width(read('./web.css'), /^\.phone\.phone \.period-at \.period-now \{ min-width: (\d+)px/m), 143, 'trên điện thoại, vùng chạm 44px đè số ở styles.css');
  assert.notMatch(read('./web.css'), /\.period[^{}]*:disabled[^{}]*\{[^}]*display: none/, 'nút Hiện tại đang khoá vẫn phải giữ chỗ');
  assert.match(read('./web.css'), /^ {2}\.phone\.phone :is\(\.filters, \.tl-side\) \.period-now \{ min-width: 0 \}/m, 'máy 320px, chữ 130%: nhãn không đẩy nút Tiến ra ngoài khung');
  assert.isAtLeast(width(read('./gantt.css'), /^\.tl strong \{ min-width: (\d+)px/m), 219);
});

test('ô dự án trên điện thoại thắng luật giữ một dòng của bảng chung', () => {
  const web = fs.readFileSync(new URL('./web.css', import.meta.url), 'utf8');
  const base = css.match(/(\.projects td:not\(\.name\))\s*\{([^}]*)\}/), phone = web.match(/(\.phone\.phone \.projects td)\s*\{([^}]*)\}/);
  assert.exists(base);
  assert.exists(phone);
  assert.match(base[2], /white-space:\s*nowrap/);
  assert.match(phone[2], /white-space:\s*normal/);
  assert.match(phone[2], /overflow-wrap:\s*anywhere/);
  const specificity = (selector: string) => [
    (selector.match(/#[\w-]+/g) ?? []).length,
    (selector.match(/\.[\w-]+|\[[^\]]+\]|:(?!not\b|is\b|has\b|where\b)[\w-]+/g) ?? []).length,
    (selector.match(/\btd\b/g) ?? []).length,
  ];
  assert.deepEqual(specificity(base[1]), [0, 2, 1]);
  assert.deepEqual(specificity(phone[1]), [0, 3, 1]);
  assert.match(web, /^\.phone\.phone \.projects \.meter \{ white-space: nowrap \} \.phone\.phone \.projects td\.name \+ td \.tag \{ display: inline-block; white-space: normal \}/m, 'chữ 130%: số tiến độ không gãy đôi, tên giai đoạn dài thì xuống dòng');
});

test('Cài đặt công ty: cửa sổ hẹp thì ô Tên vẫn đủ chỗ, bảng màu không ra ngoài, con trỏ không nằm dưới thanh lưu', () => {
  assert.match(css, /max-width: 960px\) \{\s+\.own-steps\.types > li \{ grid-template-columns: 24px 1fr 1fr 40px/);
  assert.match(css, /max-width: 860px\) \{\s+\.own-steps\.marks > li \{ grid-template-columns: 24px 1fr 1fr 40px/);
  assert.match(css, /^\.palette \{[^}]*width: min\(366px, calc\(100vw - 16px\)\)/m);
  assert.match(css, /:root:has\(\.save-row\) \{ scroll-padding-bottom: 90px \}/);
});

test('khoảng cách giữa các phần lấy từ một thang chung', () => {
  const dir = new URL('./', import.meta.url), scale = [1, 2, 3, 4, 6, 8, 12, 16, 20, 24, 32];
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.css'))) for (const [all, value] of fs.readFileSync(new URL(f, dir), 'utf8').matchAll(/[ ;{](?:row-|column-)?gap: ([^;}]+)/g))
    for (const [, n] of value.matchAll(/\b(\d+)px/g)) assert.include(scale, Number(n), `${f}: ${all}`);
});

test('bảng Dự án cuộn ngang: chỗ chừa cho cột Công ty không bị quy tắc chung ghi đè', () => {
  assert.match(css, /^\.scroll\.scroll:has\(> \.projects\) \{ scroll-padding-left: 250px \}/m);
});

test('hộp Sửa dự án: cửa sổ hẹp thì ô ngày vẫn đủ chỗ cho cả năm', () => {
  // Ô ngày cần 132px: chữ 86px, lề 8px, nút lịch 34px, viền.
  const at = (media: string) => css.split(`@media ${media} {`).slice(1).map(x => x[0] === '\n' ? x.slice(0, x.search(/^\}/m)) : x.split('\n')[0]).join('\n');
  assert.match(css, /^\.due-pair \{[^}]*repeat\(auto-fit, minmax\(1[5-9]\dpx, 1fr\)\)/m, 'thời hạn và Sau ngày ký hẹp quá thì xếp dọc');
  assert.match(at('(min-width: 621px) and (max-width: 760px)'), /\.steps > li \{ grid-template-columns: 24px minmax\(0, 1fr\) 44px 132px 132px 40px \}/);
  assert.match(at('(max-width: 620px)'), /\.steps > li > \.field:nth-child\(4\) \{ grid-column: 1\/3 \}/, 'hết chỗ cho năm cột thì ngày xuống dòng dưới tên');
  assert.match(at('(max-width: 340px)'), /\.field:is\(:nth-child\(4\), :nth-child\(5\)\) \{ grid-column: 1\/-1 \}/);
  assert.match(at('(max-width: 760px)'), /\.product-head \{ grid-template-columns: repeat\(auto-fit, minmax\(150px, 1fr\)\) \}/);
});

test('Cài đặt công ty: bảng vai trò và việc xếp theo ngày xuống hàng trước khi ô chọn bị cắt chữ', () => {
  const at = Number(css.slice(0, css.indexOf('  .own-steps:is(.works, .roles) > li { grid-template-columns: 24px 1fr 1fr 40px')).match(/@media \(max-width: (\d+)px\) \{\n$/)?.[1]);
  assert.isAtLeast(at, 700);
});

test('chế độ tương phản cao của Windows: bảng màu còn màu, nút và thẻ đang chọn, dòng menu đang đứng vẫn thấy', () => {
  const block = css.split('@media (forced-colors: active) {')[1] ?? '';
  assert.match(block, /\.palette button[^{]*\{ forced-color-adjust: none \}/);
  assert.match(block, /\.seg[^{]*aria-pressed=true[^{]*\.menu button:is\(:hover, :focus-visible\)[^{]*\{[^}]*background: Highlight/);
  assert.match(block, /\.tabs \[role=tab\]:not\(\[aria-selected=true\]\) \{ border-color: Canvas \}/);
});
