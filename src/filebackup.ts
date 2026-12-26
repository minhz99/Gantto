// Sao lưu file hồ sơ vào một thư mục khác, mỗi file mã hoá riêng. File đã có bản sao thì không chép lại, nên mỗi ngày chỉ tốn phần mới.
// Tên bản sao gồm mã file, dung lượng và giờ sửa của bản gốc, giờ sao lưu: nhìn thư mục là biết còn thiếu gì, không cần sổ riêng.
// Mỗi bản sao tự mang thông tin của nó (dự án, tên, người gửi), nên mất cả database vẫn khôi phục được.
import { place, safeName, type Disk } from './disk';
import { SHELF, type ArchiveApi } from './archive';
import type { Doc, DocsApi } from './transfer';
import { CHUNK, openBig, sealBig, WrongKeyError, type BackupKey } from './vault';
import { crc32 } from './zipper';

/** Gói lưu trữ dự án (archive.ts) đi cùng hồ sơ: `kind` là 'luu', có thêm mã băm và số dòng lịch sử. */
export type Item = Omit<Doc, 'mine' | 'kind'> & { kind: Doc['kind'] | 'luu'; sha?: string; rows?: number };
type About = Omit<Item, 'ready' | 'path'> & { company: string };
const NAME = /^ho-so-([0-9a-f-]{36})-(\d+-[0-9a-z]+)-([0-9a-z]+)\.qldf$/, PART = 'ho-so-dang-ghi.tmp', VERSIONS = 2;
/** Bản gốc còn đúng như lúc chép không. */
const markOf = (s: { size: number; at: Date }) => `${s.size}-${s.at.getTime().toString(36)}`;
interface Copy { file: string; id: string; mark: string; time: number }

/** Các bản sao trong thư mục, theo từng file hồ sơ, mới nhất ở trên. */
async function copies(disk: Disk, dir: string): Promise<Map<string, Copy[]>> {
  const out = new Map<string, Copy[]>();
  for (const e of await disk.list(dir)) {
    const m = e.dir ? null : NAME.exec(e.name);
    if (m) out.set(m[1], [...(out.get(m[1]) ?? []), { file: e.name, id: m[1], mark: m[2], time: parseInt(m[3], 36) }]);
  }
  for (const list of out.values()) list.sort((a, b) => b.time - a.time);
  return out;
}

export interface Progress { done: number; total: number; name: string }
export interface Saved { /** File vừa chép thêm. */ added: number; /** File đang có bản sao đúng. */ safe: number; /** Tên những file không còn ở chỗ cũ, chưa sao lưu được. */ missing: string[]; /** Mã những file đang có bản sao đúng. */ ids: string[] }
class Stopped extends Error {}

/** Chép những file chưa có bản sao. Hỏng giữa chừng thì lần sau làm tiếp, các bản đã xong vẫn dùng được. */
export async function saveFiles({ disk, dir, docs, key, company, on = () => {}, stop = () => false }: {
  disk: Disk; dir: string; docs: Item[]; key: BackupKey; company: (project: string) => string; on?: (p: Progress) => void; stop?: () => boolean;
}): Promise<Saved> {
  const at = (name: string) => `${dir}${disk.sep}${name}`, have = await copies(disk, dir), out: Saved = { added: 0, safe: 0, missing: [], ids: [] };
  const todo: { d: Item; size: number; mark: string }[] = [];
  for (const d of docs) {
    if (!d.ready) continue;
    const s = d.path ? await disk.stat(d.path).catch(() => null) : null;
    if (!s) { out.missing.push(d.name); continue; }
    const mark = markOf(s);
    // Chỉ so với bản mới nhất, vì khôi phục lấy bản đó.
    if (have.get(d.id)?.[0].mark === mark) { out.safe++; out.ids.push(d.id); } else todo.push({ d, size: s.size, mark });
  }
  const total = todo.reduce((n, x) => n + x.size, 0);
  let done = 0;
  for (const { d, size, mark } of todo) {
    if (await disk.stat(at(PART))) await disk.remove(at(PART));
    const before = done, src = await disk.open(d.path);
    try {
      const about: About = { id: d.id, project: d.project, kind: d.kind, name: d.name, size, who: d.who, at: d.at, company: company(d.project), ...(d.kind === 'luu' ? { sha: d.sha, rows: d.rows } : {}) };
      const big = await sealBig(key, about);
      let crc = crc32(big.head), wrote = big.head.length;
      await disk.append(at(PART), big.head);
      for (let from = 0; ;) {
        if (stop()) throw new Stopped();
        const data = await src.read(from, Math.min(CHUNK, size - from));
        if (data.length < Math.min(CHUNK, size - from)) throw new Error(`${d.name} vừa bị sửa, sẽ sao lưu lại sau.`);
        from += data.length;
        const sealed = await big.block(data, from >= size);
        crc = crc32(sealed, crc);
        wrote += sealed.length;
        await disk.append(at(PART), sealed);
        done = before + from;
        on({ done, total, name: d.name });
        if (from >= size) break;
      }
      // Đọc lại từ đĩa mới tính là có bản sao.
      if (await sum(disk, at(PART), wrote) !== crc) throw new Error(`Bản sao của ${d.name} ghi ra không đúng. Kiểm tra ổ đĩa chứa thư mục sao lưu.`);
    } catch (e) {
      await disk.remove(at(PART)).catch(() => {});
      if (e instanceof Stopped) return out;
      throw e;
    } finally { await src.close(); }
    const now = await disk.stat(d.path);
    if (!now || markOf(now) !== mark) { await disk.remove(at(PART)); continue; } // vừa bị sửa, lần sau chép bản mới
    const time = Math.max(Date.now(), (have.get(d.id)?.[0].time ?? 0) + 1);
    await disk.rename(at(PART), at(`ho-so-${d.id}-${mark}-${time.toString(36)}.qldf`));
    out.added++;
    out.safe++;
    out.ids.push(d.id);
    for (const old of (have.get(d.id) ?? []).slice(VERSIONS - 1)) await disk.remove(at(old.file));
  }
  return out;
}
async function sum(disk: Disk, path: string, size: number): Promise<number> {
  const src = await disk.open(path);
  try {
    if (src.size !== size) return -1;
    let crc = 0;
    for (let at = 0; at < size;) {
      const data = await src.read(at, Math.min(CHUNK, size - at));
      if (!data.length) return -1;
      crc = crc32(data, crc);
      at += data.length;
    }
    return crc;
  } finally { await src.close(); }
}

export interface Returned { restored: number; /** File vẫn còn nguyên trên máy, không đụng tới. */ kept: number; failed: { name: string; error: string }[] }

/** Đưa hồ sơ từ thư mục sao lưu về máy lưu hồ sơ. Không ghi đè file nào. Chạy lại được, file đã về thì bỏ qua. */
export async function returnFiles({ disk, dir, secret, hub, api, on = () => {} }: {
  disk: Disk; dir: string; secret: string; hub: { device: string; dir: string }; api: Pick<DocsApi, 'docs' | 'restoreFile'> & Pick<ArchiveApi, 'archives' | 'restoreArchive'>; on?: (p: Progress) => void;
}): Promise<Returned> {
  const at = (...p: string[]) => p.join(disk.sep), all = [...(await copies(disk, dir)).values()].map(x => x[0]), out: Returned = { restored: 0, kept: 0, failed: [] };
  if (!all.length) throw new Error('Thư mục này không có bản sao hồ sơ nào.');
  const kept = (await api.archives()).list, now = new Map((await api.docs()).list.map(d => [d.id, d])), parts = at(hub.dir, 'Đang nhận');
  await disk.mkdir(parts);
  let n = 0;
  for (const c of all) {
    const known = now.get(c.id), pack = kept.find(a => a.id === c.id), was = known?.path ?? pack?.path;
    let name = known?.name ?? c.file;
    on({ done: n++, total: all.length, name });
    const here = was ? await disk.stat(was).catch(() => null) : null;
    const part = at(parts, `${c.id}.khoi-phuc`);
    try {
      if (pack && here) { await api.restoreArchive(hub.device, pack); out.kept++; continue; }
      if (known && here) {
        // File còn nguyên, chỉ cần ghi nhận là đang nằm trên máy này (vừa thay máy và chép cả thư mục hồ sơ sang).
        await api.restoreFile(hub.device, { ...known, size: here.size });
        out.kept++;
        continue;
      }
      if (await disk.stat(part)) await disk.remove(part);
      const src = await disk.open(at(dir, c.file));
      let about: About, size = 0;
      try {
        const big = await openBig(src.size, src.read, secret);
        about = big.about as About;
        if (about.id !== c.id) throw new Error('Bản sao này đã bị đổi tên.');
        name = about.name;
        for await (const data of big.blocks()) { await disk.append(part, data); size += data.length; }
      } finally { await src.close(); }
      if (size !== about.size || (await disk.stat(part))?.size !== size) throw new Error('Ghi ra không đủ dung lượng. Kiểm tra ổ đĩa.');
      const home = at(hub.dir, about.kind === 'luu' ? SHELF : safeName(about.company));
      await disk.mkdir(home);
      const path = await place(disk, part, home, safeName(about.name));
      if (about.kind === 'luu') { await api.restoreArchive(hub.device, { id: c.id, project: about.project, path, size, sha: about.sha ?? '', rows: about.rows ?? 0, at: about.at }); out.restored++; continue; }
      try { await api.restoreFile(hub.device, { id: c.id, project: about.project, kind: about.kind, name: safeName(about.name), size, who: about.who, at: about.at, path }); } catch (e) {
        // Mất mạng đúng lúc này thì hỏi lại xem database đã ghi chưa. Không hỏi được thì để yên, cùng lắm là thừa một bản.
        const docs = await api.docs().catch(() => null);
        if (docs?.list.find(d => d.id === c.id)?.path !== path) { if (docs) await disk.remove(path); throw e; }
      }
      out.restored++;
    } catch (e) {
      await disk.remove(part).catch(() => {});
      if (e instanceof WrongKeyError) throw e; // sai khoá thì file nào cũng sai
      out.failed.push({ name, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}
