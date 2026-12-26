// Chuyển lịch sử thay đổi khỏi database thành từng gói trên máy lưu hồ sơ, xem 20261226140000_lich_su_ve_hub.sql.
// Database quyết định gói có đúng không bằng mã băm. Ở đây chỉ ghi xuống, đọc lại, và không bao giờ sửa chữ trong gói.
import type { Disk } from './disk';
import { seal, unseal, type BackupKey } from './vault';

export interface HistoryState {
  /** Dữ liệu còn trên Supabase, và phần đủ cũ để chuyển. */ live: number; ready: number; waiting: number;
  /** Số dòng đã chuyển, dung lượng các gói, khoảng thời gian và lần chuyển gần nhất. */ moved: number; size: number; since: string | null; until: string | null; at: string | null;
}
export interface Pack { first: number; last: number; since: string; until: string; rows: number; text: string; sha: string }
export interface HistoryApi {
  historyState(): Promise<HistoryState>;
  /** Đoạn cũ nhất chưa chuyển, null là hết. */
  historyNext(device: string): Promise<Pack | null>;
  /** Xoá đoạn đã chuyển khỏi Supabase, sau khi database đối chiếu lại. */
  historyTrim(device: string, last: number, sha: string, size: number, path: string): Promise<void>;
}

/** Như history_cut() trong database. */
export const KEEP_DAYS = 35;
export const SHELF = 'Lịch sử thay đổi';
const through = async (data: Uint8Array, by: GenericTransformStream) => new Uint8Array(await new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(by)).arrayBuffer());
const shaOf = async (data: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>)), b => b.toString(16).padStart(2, '0')).join('');
async function whole(disk: Disk, path: string): Promise<Uint8Array> {
  const src = await disk.open(path);
  try { return await src.read(0, src.size); } finally { await src.close(); }
}
/** Ghi ra file tạm, `check` đọc lại đúng rồi mới đổi tên. */
async function put(disk: Disk, path: string, data: Uint8Array, check: (part: string) => Promise<unknown>) {
  const part = `${path}.tmp`;
  if (await disk.stat(part)) await disk.remove(part);
  await disk.append(part, data);
  try { await check(part); } catch (e) { await disk.remove(part).catch(() => {}); throw e; }
  await disk.rename(part, path);
}

/** Đọc gói, trả về đúng chữ database đã đưa. Khác một byte cũng báo lỗi. */
export async function readPack(disk: Disk, path: string, sha: string): Promise<string> {
  const text = await through(await whole(disk, path), new DecompressionStream('gzip')).catch(() => null);
  if (!text || await shaOf(text) !== sha) throw new Error('Gói lịch sử ghi ra không đúng. Kiểm tra ổ đĩa.');
  return new TextDecoder().decode(text);
}
/** Có mã băm trong tên, nên công ty dựng lại đánh số từ đầu cũng không ghi đè gói cũ. */
export const packName = (p: Pick<Pack, 'first' | 'since' | 'until' | 'sha'>) => `${p.since.slice(0, 10)} den ${p.until.slice(0, 10)}, ${p.first}-${p.sha.slice(0, 8)}`;
export const copyName = (p: Pick<Pack, 'first' | 'sha'>) => `lich-su-${p.first}-${p.sha.slice(0, 8)}.qlda`;
export const readCopy = async (disk: Disk, path: string, secret: string) => ((await unseal((await whole(disk, path)).slice().buffer, secret)).data as { text: string }).text;

/** Chuyển từng đoạn tới khi hết. `dir` là thư mục sao lưu, bản ở đó mã hoá vì có thể nằm trên OneDrive.
    Lịch sử chỉ rời khỏi Supabase khi gói đã đúng ở cả hai nơi. Hỏng ở đâu cũng chạy lại được. */
export async function moveHistory({ disk, hub, dir, key, api, on = () => {} }: {
  disk: Disk; hub: { device: string; dir: string }; dir: string; key: BackupKey; api: HistoryApi; on?: (rows: number) => void;
}): Promise<number> {
  const at = (...x: string[]) => x.join(disk.sep), home = at(hub.dir, SHELF);
  let rows = 0;
  await disk.mkdir(home);
  for (let p = await api.historyNext(hub.device); p; p = await api.historyNext(hub.device)) {
    const { text, sha } = p, path = at(home, `${packName(p)}.json.gz`), copy = await seal({ first: p.first, last: p.last, sha, text }, key);
    await put(disk, path, await through(new TextEncoder().encode(text), new CompressionStream('gzip')), part => readPack(disk, part, sha));
    await put(disk, at(dir, copyName(p)), copy, async part => {
      const back = await whole(disk, part);
      if (back.length !== copy.length || back.some((b, i) => b !== copy[i])) throw new Error('Bản sao ghi ra không đúng. Kiểm tra ổ đĩa chứa thư mục sao lưu.');
    });
    await api.historyTrim(hub.device, p.last, sha, (await disk.stat(path))?.size ?? 0, path);
    on(rows += p.rows);
  }
  return rows;
}
