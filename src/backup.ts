// Nội dung một file sao lưu: dữ liệu và danh sách tài khoản (không có mật khẩu), để từ một file dựng lại được cả công ty.
import type { Role } from './access';
import { validate } from './logic';
import { migrate } from './migrate';
import type { Db } from './types';
import { unseal, type BackupKey } from './vault';

export interface Staff { username: string; name: string; role: Role; person: string }
export interface Restored { db: Db; staff: Staff[]; key: BackupKey | null }
export const FILE_TYPES = '.qlda,.json';

export const packed = (db: Db, staff: Staff[], at = new Date()) => ({ format: 2, at: at.toISOString(), db, staff });

/** Bản sao lưu cũ chưa có phần cài đặt thì dùng `settings`. */
export function checked(raw: unknown, settings: Db['settings']): Db {
  const old = !!raw && typeof raw === 'object' && !('settings' in raw);
  const data = migrate(old ? { ...raw, settings } : raw), error = validate(data);
  if (error) throw new Error(error);
  return data as Db;
}
const ROLES: Role[] = ['admin', 'dieuphoi', 'nhanvien'];
const isStaff = (x: Staff) => !!x && [x.username, x.name, x.person].every(v => typeof v === 'string') && ROLES.includes(x.role);

export async function openBackup(file: ArrayBuffer, secret: string, settings: Db['settings'] = []): Promise<Restored> {
  // Bản sao rất cũ là chữ JSON, không mã hoá.
  const plain = new Uint8Array(file)[0] === 0x7b;
  const { data, key } = plain ? { data: JSON.parse(new TextDecoder().decode(file)) as unknown, key: null } : await unseal(file, secret);
  const v = data as { format?: number; db?: unknown; staff?: Staff[] };
  if (v?.format !== 2) return { db: checked(data, settings), staff: [], key };
  return { db: checked(v.db, settings), staff: (Array.isArray(v.staff) ? v.staff : []).filter(isStaff), key };
}
