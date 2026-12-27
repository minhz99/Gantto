// Bản web giữ lại dữ liệu lần tải gần nhất, để mở lúc mất mạng vẫn thấy lịch và chấm công được.
// Chỉ một bản cho người đang dùng điện thoại này. Đăng xuất hoặc bị gỡ điện thoại là xoá.
import type { User } from './access';
import { TABLES } from './changes';
import type { Db, Site } from './types';

const KEY = 'quan-ly-du-an/ban-gan-nhat';
export interface Last { user: User; seq: number; db: Db; others: Site[] }

export function remember(v: Last) {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* đầy chỗ thì thôi, lần sau mở lúc có mạng */ }
}
export function recall(): Last | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Last> | null;
    if (!v?.user || typeof v.user.id !== 'string' || typeof v.seq !== 'number' || !Array.isArray(v.others)) return null;
    const db = v.db as Db | undefined;
    return db?.version === 2 && TABLES.every(t => Array.isArray(db[t])) ? { user: v.user, seq: v.seq, db, others: v.others } : null;
  } catch { return null; }
}
export const forget = () => { try { localStorage.removeItem(KEY); } catch { /* không có gì để xoá */ } };
