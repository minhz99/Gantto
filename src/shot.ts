// Chụp một phần của trang thành ảnh PNG, kể cả phần đang bị cuộn khuất. Trình duyệt không có lệnh chụp trang,
// nên chép phần đó cùng kiểu chữ và màu vào một ảnh SVG rồi vẽ ra. Không gửi gì ra ngoài máy.
import { pageZoom } from './personal';

interface Area { x: number; y: number; w: number; h: number }
/** Một góc của vùng chọn, tính trong nội dung của khung, kèm chỗ khung đang cuộn tới lúc đó. */
export interface Corner { x: number; y: number; left: number; top: number }
/** Vùng cần chụp. `left`, `top` là chỗ cuộn, để cột tên và dòng tiêu đề ghim nằm đúng chỗ người dùng nhìn thấy. */
export interface Shot { area: Area; left: number; top: number; /** Cả trang: các bảng nằm thẳng trong trang cũng mở hết phần cuộn. */ open?: boolean }

export function between(a: Corner, b: Corner): Shot {
  const [l, r] = a.x <= b.x ? [a, b] : [b, a], [t, u] = a.y <= b.y ? [a, b] : [b, a];
  return { area: { x: l.x, y: t.y, w: r.x - l.x, h: u.y - t.y }, left: l.left, top: t.top };
}

/** Độ nét: ít nhất gấp đôi để phóng to vẫn đọc được, giảm xuống khi ảnh quá lớn so với mức trình duyệt vẽ được. */
export const sharpness = (w: number, h: number, screen: number) => Math.min(Math.max(2, screen), 16_000 / Math.max(w, h), Math.sqrt(80_000_000 / (w * h)));

export const scrolls = (el: Element) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;

const tables = (el: Element) => (el.localName === 'main' ? [...el.children].filter(c => c.matches('.scroll, .trip-scroll') && scrolls(c)) : []);
/** Bảng giãn hết ra thì trang rộng hơn, chữ bớt xuống dòng nên thấp đi. Đặt thử bề rộng đó rồi trả lại ngay, người dùng không thấy gì. */
function tallAt(el: HTMLElement, w: number): number {
  const was = el.style.cssText, at = [scrollX, scrollY] as const;
  el.style.cssText += `;box-sizing:border-box;width:${w}px;max-width:none`;
  const h = el.getBoundingClientRect().height / pageZoom();
  el.style.cssText = was;
  if (scrollY !== at[1] || scrollX !== at[0]) scrollTo(...at);
  return h;
}
/** Cả khung, gồm phần phải cuộn mới thấy. */
export function whole(el: HTMLElement): Shot {
  const box = el.getBoundingClientRect(), z = pageZoom(), edge = el.clientLeft * 2;
  const cut = scrolls(el) && getComputedStyle(el).overflow !== 'visible';
  const wider = Math.max(0, ...tables(el).map(t => t.scrollWidth - t.clientWidth)), taller = tables(el).reduce((n, t) => n + t.scrollHeight - t.clientHeight, 0);
  const w = cut ? el.scrollWidth + edge : box.width / z + wider;
  return { open: true, area: { x: 0, y: 0, w, h: cut ? el.scrollHeight + el.clientTop * 2 : (wider ? tallAt(el, w) : box.height / z) + taller }, left: 0, top: 0 };
}

const kept = new Map<string, Promise<string>>();
/** Tải một file của chính ứng dụng, nhớ lại cho lần chụp sau. */
const load = (url: string, read: (r: Response) => Promise<string>) => {
  let text = kept.get(url);
  if (!text) {
    text = fetch(url).then(r => (r.ok ? read(r) : Promise.reject(new Error(url))));
    kept.set(url, text);
    text.catch(() => kept.delete(url));
  }
  return text;
};
const dataUrl = async (r: Response) => {
  const f = new FileReader(), blob = await r.blob();
  return new Promise<string>((ok, no) => { f.onload = () => ok(String(f.result)); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
};

/** Điều kiện về màn hình được xét ngay ở đây, vì trong ảnh thì "màn hình" là chính tấm ảnh. Phông chữ gắn riêng, xem faces(). */
export const settle = (css: string, matches: (condition: string) => boolean) => css
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/@font-face\s*\{[^}]*\}/g, '')
  .replace(/@media([^{]+)\{/g, (_, when: string) => (matches(when.trim()) ? '@media all{' : '@media not all{'))
  .replaceAll(':root', 'html');

/** Lấy nguyên văn file kiểu chữ: đọc qua cssRules thì trình duyệt làm mất những dòng gộp có var(). */
const styles = async () => (await Promise.all([...document.styleSheets].map(s => (s.href ? load(s.href, r => r.text()) : s.ownerNode?.textContent ?? ''))))
  .map(css => settle(css, c => matchMedia(c).matches)).join('\n') + '\n*,*::before,*::after{animation:none!important;transition:none!important;scrollbar-width:none!important}';

interface Face { css: string; family: string; weight: string; letter: string }
const same = (s: string) => s.toLowerCase().replace(/["'\s]/g, '');
/** Các phông trang đang dùng, kèm một chữ thuộc phông đó để biết trong ảnh nó đã sẵn sàng chưa. */
async function faces(): Promise<Face[]> {
  const used = new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => same(f.family + f.weight + f.unicodeRange)));
  const list: Promise<Face>[] = [];
  for (const s of document.styleSheets) for (const r of s.cssRules) {
    if (!(r instanceof CSSFontFaceRule)) continue;
    const get = (k: string) => r.style.getPropertyValue(k), url = /url\("?([^")]+)"?\)/.exec(get('src'))?.[1];
    const family = get('font-family'), weight = get('font-weight') || '400', range = get('unicode-range') || 'U+0-10FFFF';
    if (!url || !used.has(same(family + weight + range))) continue;
    const spans = [...range.matchAll(/U\+([0-9a-f]+)(?:-([0-9a-f]+))?/gi)].map(m => [parseInt(m[1], 16), parseInt(m[2] ?? m[1], 16)]);
    const letter = ['A', 'ạ', 'ő'].find(c => spans.some(([a, b]) => c.codePointAt(0)! >= a && c.codePointAt(0)! <= b)) ?? '';
    list.push(load(new URL(url, s.href ?? location.href).href, dataUrl).then(data => ({ family, weight, letter, css: `@font-face{font-family:${family};font-weight:${weight};unicode-range:${range};src:url(${data})}` })));
  }
  return Promise.all(list);
}

/** Bản sao của khung, đã mở hết phần cuộn, nằm trong bản sao rỗng của các thẻ bao ngoài để kiểu chữ và màu vẫn khớp. */
function copy(el: HTMLElement, { left, top, open }: Shot, width: number): Element {
  const node = el.cloneNode(true) as HTMLElement;
  const from = [el, ...el.querySelectorAll<HTMLElement>('*')], to = [node, ...node.querySelectorAll<HTMLElement>('*')];
  /** Khung cuộn gần nhất của mỗi thẻ và chỗ nó cuộn tới. */
  const at = new Map<Element, { left: number; top: number }>([[el, { left, top }]]);
  const opened = open ? tables(el) : [];
  from.forEach((a, i) => {
    const b = to[i], look = getComputedStyle(a), outer = a === el ? undefined : at.get(a.parentElement!);
    if (a instanceof HTMLInputElement) { b.setAttribute('value', a.value); b.toggleAttribute('checked', a.checked); }
    if (a instanceof HTMLTextAreaElement) b.textContent = a.value;
    if (a instanceof HTMLOptionElement) b.toggleAttribute('selected', a.selected);
    if (!b.style || a === el) return;
    if (look.position === 'sticky') {
      b.style.position = 'relative';
      b.style.left = look.left !== 'auto' && outer ? `${outer.left}px` : 'auto';
      b.style.top = look.top !== 'auto' && outer ? `${outer.top}px` : 'auto';
      b.style.right = b.style.bottom = 'auto';
    }
    const cut = /auto|scroll|hidden/.test(look.overflowX + look.overflowY) && look.display !== 'inline';
    if (opened.includes(a)) {
      b.style.maxHeight = 'none';
      at.set(a, { left: 0, top: 0 });
    } else if (cut && scrolls(a)) {
      b.style.height = `${a.offsetHeight}px`;
      b.style.maxHeight = 'none';
      b.style.overflow = 'hidden';
      if (a.scrollLeft || a.scrollTop) for (const c of b.children) (c as HTMLElement).style.translate = `${-a.scrollLeft}px ${-a.scrollTop}px`;
      at.set(a, { left: a.scrollLeft, top: a.scrollTop });
    } else at.set(a, outer!);
  });
  const own = node.style;
  own.width = `${width}px`; own.maxWidth = own.maxHeight = 'none'; own.minWidth = '0'; own.margin = '0'; own.position = 'relative'; own.inset = 'auto';
  if (el.localName !== 'main') { own.height = 'auto'; own.overflow = 'hidden'; }
  let tree: HTMLElement = node;
  for (let up = el.parentElement; up; up = up.parentElement) {
    const shell = up.cloneNode(false) as HTMLElement, s = shell.style;
    s.display = 'block'; s.width = 'auto'; s.maxWidth = s.maxHeight = 'none'; s.height = 'auto'; s.minHeight = '0'; s.margin = s.padding = s.border = '0';
    s.background = 'none'; s.position = 'static'; s.overflow = 'visible'; s.transform = 'none'; s.zoom = '1';
    if (up === document.documentElement && !shell.dataset.theme) s.colorScheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    shell.append(tree);
    tree = shell;
  }
  return tree;
}

const SVG = 'http://www.w3.org/2000/svg';
export async function shoot(el: HTMLElement, shot: Shot): Promise<Blob> {
  // Chép ngay lúc bấm, trước khi trang kịp đổi.
  const box = el.getBoundingClientRect(), z = pageZoom(), full = shot.open || el.localName !== 'main' ? whole(el).area : { w: box.width / z, h: box.height / z };
  const tree = copy(el, shot, full.w), paper = getComputedStyle(document.body).backgroundColor;
  const x = Math.max(0, shot.area.x), y = Math.max(0, shot.area.y), w = Math.min(full.w, shot.area.x + shot.area.w) - x, h = Math.min(full.h, shot.area.y + shot.area.h) - y;
  const scale = sharpness(w, h, devicePixelRatio * z), W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
  const [css, fonts] = await Promise.all([styles(), faces()]);
  // Phông trong ảnh SVG nạp sau lần vẽ đầu tiên và không báo khi xong. Thêm một dải chữ thử dưới ảnh, mỗi phông một ô, để biết lúc nào đủ.
  const tests = fonts.filter(f => f.letter), CELL = 24;
  const make = (tag: string, to: Record<string, string | number>) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(to)) e.setAttribute(k, String(v)); return e; };
  const svg = make('svg', { width: Math.max(W, tests.length * CELL), height: H + CELL }), view = make('svg', { width: W, height: H, viewBox: `${x} ${y} ${w} ${h}`, preserveAspectRatio: 'none' });
  const style = make('style', {}), room = make('foreignObject', { x: 0, y: 0, width: Math.ceil(full.w), height: Math.ceil(full.h) });
  style.textContent = fonts.map(f => f.css).join('') + css;
  room.append(tree);
  view.append(room);
  svg.append(style, view, ...tests.map((f, i) => {
    const t = make('text', { x: i * CELL + 2, y: H + 18, fill: '#000', 'font-size': 18, 'font-weight': f.weight, 'font-family': f.family });
    t.textContent = f.letter;
    return t;
  }));
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode();
  if (tests.length) {
    const strip = document.createElement('canvas');
    strip.width = tests.length * CELL; strip.height = CELL;
    const pen = strip.getContext('2d', { willReadFrequently: true })!;
    for (const end = performance.now() + 3000; performance.now() < end; await new Promise(r => setTimeout(r, 30))) {
      pen.clearRect(0, 0, strip.width, CELL);
      pen.drawImage(img, 0, H, strip.width, CELL, 0, 0, strip.width, CELL);
      if (tests.every((_, i) => pen.getImageData(i * CELL, 0, CELL, CELL).data.some((v, k) => k % 4 === 3 && v > 100))) break;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = paper;
  pen.fillRect(0, 0, W, H);
  pen.drawImage(img, 0, 0, W, H, 0, 0, W, H);
  return new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('Không tạo được ảnh.'))), 'image/png'));
}
