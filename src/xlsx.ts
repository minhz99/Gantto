// Đọc tệp .xlsx/.xlsm ngay trong trình duyệt, không cần thư viện và không gửi tệp đi đâu.
// Chỉ lấy giá trị đã tính sẵn của từng ô. Macro và định dạng bị bỏ qua.

export type Value = string | number | boolean;
export interface Sheet { name: string; rows: number; at: (row: number, col: number) => Value | undefined }

export class ExcelError extends Error {}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Mở gói zip theo mục lục ở cuối tệp. */
function unzip(buffer: ArrayBuffer): (name: string) => Promise<string | null> {
  const v = new DataView(buffer), bytes = new Uint8Array(buffer), utf8 = new TextDecoder();
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new ExcelError('Đây không phải tệp Excel .xlsx hoặc .xlsm. Tệp đặt mật khẩu cũng không đọc được.');
  const files = new Map<string, { at: number; size: number; method: number }>();
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
    const name = v.getUint16(p + 28, true);
    files.set(utf8.decode(bytes.subarray(p + 46, p + 46 + name)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + name + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async name => {
    const f = files.get(name);
    if (!f) return null;
    const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
    const raw = bytes.subarray(start, start + f.size);
    return utf8.decode(f.method === 0 ? raw : await inflate(raw));
  };
}

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) =>
  hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec) : ENTITY[name ?? ''] ?? all);
const attr = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
/** Ghép các đoạn chữ, bỏ phần phiên âm. */
const textOf = (xml: string) => unescape([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => m[1]).join(''));
const column = (ref: string) => [...ref].reduce((n, ch) => (ch >= 'A' && ch <= 'Z' ? n * 26 + ch.charCodeAt(0) - 64 : n), 0);

function readSheet(name: string, xml: string, strings: string[]): Sheet {
  const cells = new Map<number, Value>();
  let rows = 0;
  for (const [, tag, body] of xml.matchAll(/<c\s([^>]*[^/>])>([\s\S]*?)<\/c>/g)) {
    const ref = attr(tag, 'r') ?? '', type = attr(tag, 't');
    const row = Number(/\d+$/.exec(ref)?.[0]);
    const raw = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1];
    let value: Value | undefined;
    if (type === 'inlineStr') value = textOf(body);
    else if (raw === undefined || type === 'e') continue;
    else if (type === 's') value = strings[+raw];
    else if (type === 'str') value = unescape(raw);
    else if (type === 'b') value = raw === '1';
    else value = Number(raw);
    if (value === undefined || value === '' || !row) continue;
    cells.set(row * 16384 + column(ref), value);
    rows = Math.max(rows, row);
  }
  return { name, rows, at: (row, col) => cells.get(row * 16384 + col) };
}

/** Đọc các trang mà `wanted` chọn. Tên trang đã bỏ khoảng trắng thừa. */
export async function readWorkbook(buffer: ArrayBuffer, wanted: (sheet: string) => boolean): Promise<Map<string, Sheet>> {
  const file = unzip(buffer);
  const book = await file('xl/workbook.xml');
  if (!book) throw new ExcelError('Không đọc được danh sách trang trong tệp này.');
  const rels = new Map([...(await file('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\s([^>]*)>/g)].map(m => [attr(m[1], 'Id'), attr(m[1], 'Target') ?? '']));
  const strings = [...(await file('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => textOf(m[1] ?? ''));
  const out = new Map<string, Sheet>();
  for (const [, tag] of book.matchAll(/<sheet\s([^>]*)>/g)) {
    const name = unescape(attr(tag, 'name') ?? '').trim();
    if (!wanted(name)) continue;
    const target = rels.get(attr(tag, 'r:id')) ?? '';
    const xml = await file(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    if (xml) out.set(name, readSheet(name, xml, strings));
  }
  return out;
}
