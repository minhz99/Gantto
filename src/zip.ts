// Đọc gói .zip ngay trong trình duyệt, không cần thư viện.

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Mở gói theo mục lục ở cuối tệp. null nếu đây không phải gói zip. */
export function unzip(buffer: ArrayBuffer): { names: string[]; read: (name: string) => Promise<Uint8Array | null> } | null {
  const v = new DataView(buffer), bytes = new Uint8Array(buffer), utf8 = new TextDecoder();
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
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
    const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
    const raw = bytes.subarray(start, start + f.size);
    return f.method === 0 ? raw : await inflate(raw);
  };
  return { names: [...files.keys()], read };
}
