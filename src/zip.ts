// Đọc gói .zip ngay trong trình duyệt, không cần thư viện.

/** Một trang Excel bung ra quá mức này thì không phải bảng tính bình thường, đọc tiếp chỉ làm treo máy. */
const LIMIT = 300 << 20;
async function inflate(data: Uint8Array, limit: number): Promise<Uint8Array> {
  const reader = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let n = 0;
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    parts.push(r.value);
    n += r.value.length;
    if (n > limit) { await reader.cancel(); throw new Error('Tệp quá lớn nên không đọc được.'); }
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/** Mở gói theo mục lục ở cuối tệp. null nếu đây không phải gói zip, hoặc gói bị cụt. */
export function unzip(buffer: ArrayBuffer, limit = LIMIT) {
  try { return open(buffer, limit); } catch (e) { if (e instanceof RangeError) return null; throw e; }
}
function open(buffer: ArrayBuffer, limit: number): { names: string[]; read: (name: string) => Promise<Uint8Array | null> } | null {
  const v = new DataView(buffer), bytes = new Uint8Array(buffer), utf8 = new TextDecoder();
  let end = buffer.byteLength - 22;
  const first = Math.max(0, end - 65535); // phần ghi chú sau mục lục dài nhất là 65535 byte
  while (end >= first && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < first) return null;
  const files = new Map<string, { at: number; size: number; method: number }>();
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
    const name = v.getUint16(p + 28, true);
    files.set(utf8.decode(bytes.subarray(p + 46, p + 46 + name)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + name + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const read = async (name: string) => {
    const f = files.get(name);
    if (!f) return null;
    if (f.method !== 0 && f.method !== 8 || f.at + 30 > buffer.byteLength) throw new Error('Tệp bị hỏng hoặc nén theo kiểu lạ.');
    const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
    const raw = bytes.subarray(start, start + f.size);
    return f.method === 0 ? raw : await inflate(raw, limit);
  };
  return { names: [...files.keys()], read };
}
