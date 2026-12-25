// Đọc tệp .xlsx/.xlsm ngay trong trình duyệt, không cần thư viện và không gửi tệp đi đâu.
// Chỉ lấy giá trị đã tính sẵn của từng ô. Macro và định dạng bị bỏ qua.

import { unzip } from './zip';

export type Value = string | number | boolean;
export interface Sheet { name: string; rows: number; at: (row: number, col: number) => Value | undefined }

export class ExcelError extends Error {}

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
  const zip = unzip(buffer);
  if (!zip) throw new ExcelError('Đây không phải tệp Excel .xlsx hoặc .xlsm. Tệp đặt mật khẩu cũng không đọc được.');
  const file = async (name: string) => { const data = await zip.read(name); return data && new TextDecoder().decode(data); };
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
