// Ổ đĩa thật của máy chạy kiểm thử, thay cho Tauri.
import fs from 'node:fs';
import path from 'node:path';
import type { Disk } from './disk';

export const disk: Disk = {
  sep: path.sep,
  async open(p) {
    const f = await fs.promises.open(p);
    return { size: (await f.stat()).size, read: async (from, n) => { const b = Buffer.alloc(n), r = await f.read(b, 0, n, from); return new Uint8Array(b.buffer, 0, r.bytesRead); }, close: () => f.close() };
  },
  stat: async p => { try { const s = fs.statSync(p); return { size: s.size, at: s.mtime }; } catch { return null; } },
  append: async (p, d) => fs.appendFileSync(p, d),
  patch: async (p, from, d) => { const f = fs.openSync(p, 'r+'); fs.writeSync(f, d, 0, d.length, from); fs.closeSync(f); },
  list: async p => fs.readdirSync(p, { withFileTypes: true }).map(e => ({ name: e.name, dir: e.isDirectory() })),
  mkdir: async p => { fs.mkdirSync(p, { recursive: true }); },
  copy: async (a, b) => fs.copyFileSync(a, b),
  rename: async (a, b) => fs.renameSync(a, b),
  remove: async p => fs.rmSync(p),
};
