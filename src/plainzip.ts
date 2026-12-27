// Gói .zip nhỏ trong bộ nhớ: viết và đọc lại. Dùng cho bản sao lưu đọc được và file .xlsx. Thư mục lớn thì dùng zipFolder trong zipper.ts.
import { crc32 } from './zipper';

type Bytes = Uint8Array<ArrayBuffer>;
export interface Entry { name: string; data: Uint8Array }

const through = async (data: Uint8Array, stream: GenericTransformStream): Promise<Bytes> =>
  new Uint8Array(await new Response(new Blob([data as Bytes]).stream().pipeThrough(stream)).arrayBuffer());
function joined(parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
function fields(list: [2 | 4, number][]): Uint8Array {
  const v = new DataView(new ArrayBuffer(list.reduce((n, x) => n + x[0], 0)));
  let at = 0;
  for (const [size, value] of list) { if (size === 2) v.setUint16(at, value, true); else v.setUint32(at, value, true); at += size; }
  return new Uint8Array(v.buffer);
}
const dos = (d: Date): [number, number] => [d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, Math.max(0, d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate()];

/** Tên file có dấu ghi bằng UTF-8 (cờ 0x800), Windows và 7-Zip đều đọc đúng. */
export async function zip(entries: Entry[], at = new Date()): Promise<Bytes> {
  const [time, date] = dos(at), local: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(e.name), packed = await through(e.data, new CompressionStream('deflate-raw'));
    const method = packed.length < e.data.length ? 8 : 0, body = method ? packed : e.data, crc = crc32(e.data);
    const common: [2 | 4, number][] = [[2, 0x800], [2, method], [2, time], [2, date], [4, crc], [4, body.length], [4, e.data.length], [2, name.length], [2, 0]];
    const head = joined([fields([[4, 0x04034b50], [2, 20], ...common]), name]);
    central.push(joined([fields([[4, 0x02014b50], [2, 20], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name]));
    local.push(head, body);
    offset += head.length + body.length;
  }
  const dir = joined(central);
  return joined([...local, dir, fields([[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, dir.length], [4, offset], [2, 0]])]);
}

export const isZip = (file: ArrayBuffer) => file.byteLength > 4 && new DataView(file).getUint32(0, true) === 0x04034b50;

/** Đọc một file trong gói. null là không có file đó. */
export async function unzip(file: ArrayBuffer, wanted: string): Promise<Bytes | null> {
  const v = new DataView(file), all = new Uint8Array(file);
  let end = file.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('File .zip đã bị hỏng.');
  let at = v.getUint32(end + 16, true);
  for (let i = 0, n = v.getUint16(end + 10, true); i < n; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('File .zip đã bị hỏng.');
    const method = v.getUint16(at + 10, true), crc = v.getUint32(at + 16, true), packed = v.getUint32(at + 20, true), length = v.getUint16(at + 28, true);
    const extra = v.getUint16(at + 30, true), note = v.getUint16(at + 32, true), head = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(all.subarray(at + 46, at + 46 + length));
    at += 46 + length + extra + note;
    if (name !== wanted) continue;
    if (v.getUint32(head, true) !== 0x04034b50 || ![0, 8].includes(method)) throw new Error(`Không đọc được ${name} trong file .zip.`);
    const start = head + 30 + v.getUint16(head + 26, true) + v.getUint16(head + 28, true), body = all.slice(start, start + packed);
    const data = method ? await through(body, new DecompressionStream('deflate-raw')).catch(() => null) : body;
    if (!data || crc32(data) !== crc) throw new Error(`${name} trong file .zip đã bị hỏng.`);
    return data;
  }
  return null;
}
