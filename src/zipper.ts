// Nén một thư mục thành .zip, đọc và ghi từng khúc nên thư mục nhiều GB cũng không đầy bộ nhớ.
import type { Disk } from './disk';

const TABLE = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
/** Tính tiếp từ `crc` của phần trước. */
export function crc32(data: Uint8Array, crc = 0): number {
  crc = ~crc;
  for (let i = 0; i < data.length; i++) crc = TABLE[(crc ^ data[i]) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

const BLOCK = 1 << 20, FLUSH = 4 << 20, MAX = 0xffffffff;
/** Những loại đã nén sẵn, nén nữa chỉ mất thời gian. */
const PACKED = /\.(zip|7z|rar|gz|jpe?g|png|heic|webp|mp4|mov|avi|mkv|mp3|m4a|docx|xlsx|pptx)$/i;

function fields(...list: [size: 2 | 4 | 8, value: number][]): Uint8Array {
  const v = new DataView(new ArrayBuffer(list.reduce((n, x) => n + x[0], 0)));
  let at = 0;
  for (const [size, value] of list) {
    if (size === 2) v.setUint16(at, value, true); else if (size === 4) v.setUint32(at, value, true); else v.setBigUint64(at, BigInt(value), true);
    at += size;
  }
  return new Uint8Array(v.buffer);
}
const joined = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const dos = (d: Date): [number, number] => (d.getFullYear() < 1980 ? [0, 33]
  : [d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate()]);

interface Found { path: string; name: string; size: number; at: Date; dir: boolean }
async function walk(disk: Disk, path: string, name: string): Promise<Found[]> {
  const out: Found[] = [];
  for (const e of (await disk.list(path)).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = `${path}${disk.sep}${e.name}`, n = `${name}/${e.name}`;
    if (e.dir) out.push({ path: p, name: `${n}/`, size: 0, at: new Date(), dir: true }, ...(await walk(disk, p, n)));
    else { const s = await disk.stat(p); if (s) out.push({ path: p, name: n, size: s.size, at: s.at, dir: false }); }
  }
  return out;
}

/** `root` là tên thư mục nằm trong gói. Trả về số file. */
export async function zipFolder(disk: Disk, from: string, root: string, to: string, on: (done: number, total: number) => void = () => {}): Promise<number> {
  const all = await walk(disk, from, root), total = all.reduce((n, x) => n + x.size, 0), files = all.filter(x => !x.dir).length;
  if (!files) throw new Error('Thư mục này không có file nào.');
  const central: Uint8Array[] = [];
  let wrote = 0, waiting: Uint8Array[] = [], held = 0, read = 0;
  const flush = async () => { if (held) { const data = joined(...waiting); waiting = []; held = 0; await disk.append(to, data); } };
  const put = async (data: Uint8Array) => { waiting.push(data); held += data.length; wrote += data.length; if (held >= FLUSH) await flush(); };

  for (const f of all) {
    const name = new TextEncoder().encode(f.name), [time, date] = dos(f.at), at = wrote, method = f.dir || !f.size || PACKED.test(f.name) ? 0 : 8;
    const big = f.size > MAX - (64 << 20); // nén có thể ra lớn hơn gốc một chút
    const head = (crc: number, packed: number, size: number) => joined(
      fields([4, 0x04034b50], [2, big ? 45 : 20], [2, 0x800], [2, method], [2, time], [2, date], [4, crc], [4, big ? MAX : packed], [4, big ? MAX : size], [2, name.length], [2, big ? 20 : 0]),
      name, big ? fields([2, 1], [2, 16], [8, size], [8, packed]) : new Uint8Array());
    await put(head(0, 0, 0));
    let crc = 0, size = 0;
    const start = wrote;
    if (!f.dir) {
      const src = await disk.open(f.path);
      try {
        const input = new ReadableStream<Uint8Array<ArrayBuffer>>({
          async pull(c) {
            const data = await src.read(size, BLOCK) as Uint8Array<ArrayBuffer>;
            if (!data.length) return c.close();
            crc = crc32(data, crc);
            size += data.length;
            read += data.length;
            on(Math.min(read, total), total);
            c.enqueue(data);
          },
        });
        const reader = (method ? input.pipeThrough(new CompressionStream('deflate-raw')) : input).getReader();
        for (let r = await reader.read(); !r.done; r = await reader.read()) await put(r.value);
      } finally { await src.close(); }
      if (size > MAX && !big) throw new Error(`File ${f.name} đang được ghi thêm, hãy thử lại.`);
    }
    const packed = wrote - start, far = at >= MAX;
    if (!f.dir) { await flush(); await disk.patch(to, at, head(crc, packed, size)); }
    const extra = [...(big ? [[8, size], [8, packed]] as [8, number][] : []), ...(far ? [[8, at]] as [8, number][] : [])];
    central.push(joined(
      fields([4, 0x02014b50], [2, 45], [2, extra.length ? 45 : 20], [2, 0x800], [2, method], [2, time], [2, date], [4, crc], [4, big ? MAX : packed], [4, big ? MAX : size],
        [2, name.length], [2, extra.length ? 4 + extra.length * 8 : 0], [2, 0], [2, 0], [2, 0], [4, f.dir ? 16 : 0], [4, far ? MAX : at]),
      name, extra.length ? fields([2, 1], [2, extra.length * 8], ...extra) : new Uint8Array()));
  }
  const at = wrote;
  for (const c of central) await put(c);
  const size = wrote - at, n = central.length, large = at >= MAX || size >= MAX || n >= 0xffff;
  if (large) await put(fields([4, 0x06064b50], [8, 44], [2, 45], [2, 45], [4, 0], [4, 0], [8, n], [8, n], [8, size], [8, at], [4, 0x07064b50], [4, 0], [8, at + size], [4, 1]));
  await put(fields([4, 0x06054b50], [2, 0], [2, 0], [2, large ? 0xffff : n], [2, large ? 0xffff : n], [4, large ? MAX : size], [4, large ? MAX : at], [2, 0]));
  await flush();
  return files;
}
