// Đọc ghi file trên máy qua Tauri. Chỉ tới được những chỗ người dùng tự chọn, thư mục Gantto trong Tải xuống
// và ngăn chờ gửi của ứng dụng, xem src-tauri/capabilities/default.json.
export interface Source { size: number; read(at: number, length: number): Promise<Uint8Array>; close(): Promise<void> }
interface Entry { name: string; dir: boolean }
export interface Disk {
  sep: string;
  open(path: string): Promise<Source>;
  /** null là không có file này. */
  stat(path: string): Promise<{ size: number; at: Date } | null>;
  append(path: string, data: Uint8Array): Promise<void>;
  patch(path: string, at: number, data: Uint8Array): Promise<void>;
  list(path: string): Promise<Entry[]>;
  mkdir(path: string): Promise<void>;
  copy(from: string, to: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
}

export async function tauriDisk(): Promise<Disk> {
  const [fs, { sep }] = await Promise.all([import('@tauri-apps/plugin-fs'), import('@tauri-apps/api/path')]);
  return {
    sep: sep(),
    async open(path) {
      const f = await fs.open(path, { read: true });
      let next = 0, size: number;
      try { size = (await f.stat()).size; } catch (e) { await f.close().catch(() => {}); throw e; }
      return {
        size,
        async read(at, length) {
          const here = next;
          next = -1; // đọc hỏng giữa chừng thì không biết đang ở đâu, lần sau phải tìm lại chỗ
          if (at !== here) await f.seek(at, fs.SeekMode.Start);
          const out = new Uint8Array(length);
          let got = 0;
          while (got < length) {
            const n = await f.read(got ? out.subarray(got) : out);
            if (!n) break;
            got += n;
          }
          next = at + got;
          return got === length ? out : out.subarray(0, got);
        },
        close: () => f.close(),
      };
    },
    async stat(path) {
      if (!(await fs.exists(path))) return null;
      const s = await fs.stat(path);
      return { size: s.size, at: s.mtime ?? new Date() };
    },
    // writeFile gửi thẳng dữ liệu thô, FileHandle.write thì đổi từng byte thành chữ nên rất chậm với file lớn.
    append: (path, data) => fs.writeFile(path, data, { append: true }),
    async patch(path, at, data) {
      const f = await fs.open(path, { write: true });
      try { await f.seek(at, fs.SeekMode.Start); await f.write(data); } finally { await f.close(); }
    },
    list: async path => (await fs.readDir(path)).filter(x => !x.isSymlink).map(x => ({ name: x.name, dir: x.isDirectory })),
    mkdir: path => fs.mkdir(path, { recursive: true }),
    copy: (from, to) => fs.copyFile(from, to),
    rename: (from, to) => fs.rename(from, to),
    remove: path => fs.remove(path),
  };
}

/** Tên do máy khác gửi tới: bỏ mọi thứ có thể trỏ ra ngoài thư mục hoặc Windows không nhận. */
export function safeName(name: string, other = 'ho-so'): string {
  // eslint-disable-next-line no-control-regex
  let s = name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
  const dot = s.lastIndexOf('.'), tail = dot > 0 && s.length - dot <= 10 ? s.slice(dot) : '';
  s = ([...s.slice(0, s.length - tail.length)].slice(0, 120).join('').trim() + tail).replace(/[. ]+$/, '').replace(/^[. ]+/, '');
  if (/^(con|prn|aux|nul|conin\$|conout\$|com[\d¹²³]|lpt[\d¹²³])\s*(\.|$)/i.test(s)) s = `_${s}`;
  return s || other;
}
/** Đường dẫn chưa có ai dùng, trùng tên thì thêm (2), (3). Không bao giờ ghi đè. */
export async function freePath(disk: Disk, dir: string, name: string): Promise<string> {
  const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, tail = dot > 0 ? name.slice(dot) : '';
  for (let i = 1; ; i++) {
    const path = `${dir}${disk.sep}${i === 1 ? name : `${base} (${i})${tail}`}`;
    if (!(await disk.stat(path))) return path;
  }
}
const turns = new Map<string, Promise<unknown>>();
/** Đưa file đã ghi xong vào thư mục, trả về đường dẫn mới. Mỗi lúc một file, vì hai file trùng tên cùng tìm chỗ trống thì file sau đè lên file trước. */
export function place(disk: Disk, from: string, dir: string, name: string): Promise<string> {
  const mine = (turns.get(dir) ?? Promise.resolve()).catch(() => {}).then(async () => {
    const path = await freePath(disk, dir, name);
    await disk.rename(from, path);
    return path;
  });
  turns.set(dir, mine);
  return mine;
}
export const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? '';
export const bytes = (n: number) => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1000 && i < 4) { n /= 1024; i++; }
  return `${i && n < 10 ? n.toFixed(1).replace('.', ',') : Math.round(n)} ${units[i]}`;
};

/** Cùng ổ đĩa thì hỏng ổ là mất cả bản gốc lẫn bản sao. */
export const sameDrive = (a: string, b: string) => { const d = (p: string) => /^[a-z]:/i.exec(p)?.[0].toLowerCase(); return !!d(a) && d(a) === d(b); };

/** Câu báo lỗi khi đọc, ghi file. Windows trả lời bằng tiếng Anh nên hai lỗi hay gặp được viết lại. */
export function fileError(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  return /os error 3[23]\b/.test(text) ? 'File đang mở trong phần mềm khác.' : /os error 112\b/.test(text) ? 'Ổ đĩa đã đầy.' : text;
}
