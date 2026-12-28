// Nội dung một file sao lưu: dữ liệu và danh sách tài khoản (không có mật khẩu), để từ một file dựng lại được cả công ty.
import type { Role } from './access';
import { refOf } from './connection';
import { validate } from './logic';
import { migrate } from './migrate';
import { isZip, unzip } from './plainzip';
import type { Db } from './types';
import { unseal, type BackupKey } from './vault';

export interface Staff { username: string; name: string; role: Role; person: string }
/** `company` là công ty của file (mã dự án Supabase), `at` là lúc tạo file. File cũ không có hai mục này. */
export interface Restored { db: Db; staff: Staff[]; key: BackupKey | null; company?: string; at?: string }
/** Mã của công ty theo địa chỉ Supabase: mã dự án, hoặc nguyên địa chỉ nếu không phải Supabase của supabase.co. */
export const companyOf = (url = '') => refOf(url) || url.replace(/\/+$/, '');
export const FILE_TYPES = '.qlda,.zip,.json';
/** Dữ liệu đầy đủ trong bản sao lưu đọc được (.zip), xem sheets.ts. */
export const DATA = 'du-lieu.json';

export const packed = (db: Db, staff: Staff[], at = new Date(), company = '') => ({ format: 2, at: at.toISOString(), ...(company ? { company } : {}), db, staff });

/** Bản sao lưu cũ chưa có phần cài đặt thì dùng `settings`. */
export function checked(raw: unknown, settings: Db['settings']): Db {
  const old = !!raw && typeof raw === 'object' && !('settings' in raw);
  const data = migrate(old ? { ...raw, settings } : raw), error = validate(data);
  if (error) throw new Error(error);
  return oneShift(data as Db);
}
/** Bản sao lưu có từ trước khi database chặn chấm trùng có thể có hai dòng cho một buổi. Giữ dòng đầu, để khôi phục không bị từ chối. */
function oneShift(db: Db): Db {
  const seen = new Set<string>(), duties = db.duties.filter(d => { const k = `${d.person}|${d.date}|${d.shift}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return duties.length === db.duties.length ? db : { ...db, duties };
}
const ROLES: Role[] = ['admin', 'dieuphoi', 'nhanvien'];
const isStaff = (x: Staff) => !!x && [x.username, x.name, x.person].every(v => typeof v === 'string') && ROLES.includes(x.role);

function fromText(file: ArrayBuffer): unknown {
  try { return JSON.parse(new TextDecoder().decode(file)); } catch { throw new Error('File sao lưu đã bị hỏng.'); }
}
async function fromZip(file: ArrayBuffer): Promise<unknown> {
  const data = await unzip(file, DATA);
  if (!data) throw new Error(`File .zip này không có ${DATA}, nên không phải bản sao lưu của Gantto.`);
  try { return JSON.parse(new TextDecoder().decode(data)); } catch { throw new Error(`${DATA} trong file .zip đã bị hỏng.`); }
}

export async function openBackup(file: ArrayBuffer, secret: string, settings: Db['settings'] = []): Promise<Restored> {
  // Bản sao rất cũ là chữ JSON, không mã hoá. Bản đọc được là .zip, cũng không mã hoá.
  const plain = new Uint8Array(file)[0] === 0x7b;
  const { data, key } = plain ? { data: fromText(file), key: null } : isZip(file) ? { data: await fromZip(file), key: null } : await unseal(file, secret);
  const v = data as { format?: number; db?: unknown; staff?: Staff[]; company?: unknown; at?: unknown };
  if (v?.format !== 2) return { db: checked(data, settings), staff: [], key };
  return { db: checked(v.db, settings), staff: (Array.isArray(v.staff) ? v.staff : []).filter(isStaff), key,
    ...(typeof v.company === 'string' && v.company ? { company: v.company } : {}), ...(typeof v.at === 'string' ? { at: v.at } : {}) };
}
