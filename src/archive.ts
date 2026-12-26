// Lưu trữ một dự án cũ: đóng gói nội dung và lịch sử của nó thành một file trên máy lưu hồ sơ, xem 20261226150000_luu_tru_du_an.sql.
// Database quyết định gói có đúng không bằng mã băm. Ở đây chỉ ghi xuống, đọc lại, và không bao giờ sửa chữ trong gói.
import { safeName, type Disk } from './disk';
import { isOpen } from './logic';
import { seal, unseal, type BackupKey } from './vault';
import { quotaOf, type Use } from './storage';
import type { Db, Project } from './types';

export interface Archive {
  id: string; project: string;
  /** dang: đang đóng gói. giu: đã có gói, lịch sử còn trên Supabase. xong: lịch sử chỉ còn trong gói. mo: dự án vừa được sửa lại, chờ trả lịch sử về. */
  state: 'dang' | 'giu' | 'xong' | 'mo';
  path: string; size: number; sha: string; rows: number; at: string; /** Gói do máy lưu hồ sơ hiện tại giữ. */ here: boolean;
}
export interface Archives { /** Dữ liệu thật của cả sổ lịch sử, chưa kể chỗ trống chờ dọn. */ live: number; list: Archive[]; /** Lịch sử còn trên Supabase của từng dự án. */ history: { project: string; bytes: number; last: string }[] }
export interface ArchiveApi {
  archives(): Promise<Archives>;
  archiveStart(device: string, project: string): Promise<{ id: string; text: string; sha: string }>;
  archiveKept(device: string, project: string, path: string, size: number, sha: string): Promise<void>;
  archiveTrim(device: string, project: string, sha: string): Promise<number>;
  /** `body` null là bỏ lịch sử cũ. */
  archiveOpen(project: string, body: string | null): Promise<void>;
}

export const SHELF = 'Lưu trữ dự án';
const through = async (data: Uint8Array, by: GenericTransformStream) => new Uint8Array(await new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(by)).arrayBuffer());
const shaOf = async (data: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>)), b => b.toString(16).padStart(2, '0')).join('');

/** Đọc gói, trả về đúng chữ database đã đưa. Khác một byte cũng báo lỗi. */
export async function readPack(disk: Disk, path: string, sha: string): Promise<string> {
  const src = await disk.open(path);
  let data: Uint8Array;
  try { data = await src.read(0, src.size); } finally { await src.close(); }
  const text = await through(data, new DecompressionStream('gzip')).catch(() => null);
  if (!text || await shaOf(text) !== sha) throw new Error('Gói lưu trữ đã bị hỏng.');
  return new TextDecoder().decode(text);
}

export const copyName = (id: string) => `luu-tru-${id}.qlda`;
/** Thêm một bản đã mã hoá vào thư mục sao lưu, vì thư mục đó có thể nằm trên OneDrive. Đọc lại đúng từng byte mới tính là xong. */
export async function copyPack(disk: Disk, dir: string, id: string, text: string, key: BackupKey): Promise<void> {
  const data = await seal({ text }, key), path = `${dir}${disk.sep}${copyName(id)}`, part = `${path}.tmp`;
  if (await disk.stat(part)) await disk.remove(part);
  await disk.append(part, data);
  const src = await disk.open(part);
  let back: Uint8Array;
  try { back = await src.read(0, src.size); } finally { await src.close(); }
  if (back.length !== data.length || back.some((b, i) => b !== data[i])) { await disk.remove(part); throw new Error('Bản sao ghi ra không đúng. Kiểm tra ổ đĩa chứa thư mục sao lưu.'); }
  await disk.rename(part, path);
}
/** Đọc lại từ thư mục sao lưu khi gói trên máy đã mất. */
export async function readCopy(disk: Disk, dir: string, id: string, secret: string): Promise<string> {
  const path = `${dir}${disk.sep}${copyName(id)}`;
  if (!(await disk.stat(path))) throw new Error('Thư mục sao lưu không có bản sao của gói này.');
  const src = await disk.open(path);
  try { return ((await unseal((await src.read(0, src.size)).slice().buffer as ArrayBuffer, secret)).data as { text: string }).text; } finally { await src.close(); }
}

/** Đóng gói một dự án. Hỏng ở đâu cũng chạy lại được: tên gói cố định theo mã lưu trữ nên không sinh file thừa. */
export async function packProject(disk: Disk, hub: { device: string; dir: string }, api: ArchiveApi, p: Pick<Project, 'id' | 'company'>): Promise<void> {
  const at = (...x: string[]) => x.join(disk.sep), home = at(hub.dir, SHELF), { id, text, sha } = await api.archiveStart(hub.device, p.id);
  const path = at(home, `${safeName(p.company).slice(0, 60).trim()} ${id}.json.gz`), part = `${path}.part`;
  await disk.mkdir(home);
  if (await disk.stat(part)) await disk.remove(part);
  await disk.append(part, await through(new TextEncoder().encode(text), new CompressionStream('gzip')));
  await readPack(disk, part, sha);
  await disk.rename(part, path);
  await api.archiveKept(hub.device, p.id, path, (await disk.stat(path))?.size ?? 0, sha);
}

export interface Old { project: Project; bytes: number; last: string }
const QUIET = 90;
/** Dự án đã xong, 90 ngày không ai sửa, còn lịch sử trên Supabase. Lâu không sửa nhất ở trên. */
export function oldProjects(db: Db, { list, history }: Archives, now = Date.now()): Old[] {
  const have = new Set(list.map(a => a.project)), by = new Map(history.map(h => [h.project, h]));
  return db.projects.flatMap(project => {
    const h = by.get(project.id);
    return h && !have.has(project.id) && !isOpen(project) && now - Date.parse(h.last) >= QUIET * 864e5 ? [{ project, bytes: h.bytes, last: h.last }] : [];
  }).sort((a, b) => a.last.localeCompare(b.last));
}

/** Tự lưu trữ bắt đầu khi dùng quá mức đầu, và chỉ làm tới khi xuống dưới mức sau. */
export const AUTO = { from: 0.8, to: 0.65 };
/** Những dự án cần tự lưu trữ lúc này. Chỗ trống đang chờ dọn được tính là đã giải phóng, nếu không thì tuần nào cũng lưu trữ thừa. */
export function toArchive(db: Db, all: Archives, use: Use, now = Date.now()): Project[] {
  const quota = quotaOf(use), out: Project[] = [];
  let used = use.total - Math.max(0, use.parts.history - all.live);
  if (used < quota * AUTO.from) return out;
  for (const x of oldProjects(db, all, now)) {
    if (used <= quota * AUTO.to) break;
    out.push(x.project);
    used -= x.bytes;
  }
  return out;
}
