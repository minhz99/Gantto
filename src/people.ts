// Lọc và xếp danh sách ở trang Nhân sự.
import { plain } from './customers';
import type { Person } from './types';

export interface PersonRow { p: Person; unit: string; unitName: string; /** Dự án đang phụ trách. */ open: number; /** Ngày đi trong tháng. */ away: number }
export type PersonKey = 'name' | 'unit' | 'open' | 'away';
export type PersonSort = { by: PersonKey; down: boolean } | null;

/** `unit` rỗng là mọi bộ phận. Không chọn cột xếp thì giữ thứ tự đã nhập. Người đã nghỉ việc luôn nằm cuối. */
export function pickPeople(rows: PersonRow[], q: string, unit: string, sort: PersonSort): PersonRow[] {
  const words = plain(q.trim()).split(/\s+/).filter(Boolean);
  const found = rows.filter(r => {
    const text = plain(`${r.p.name} ${r.p.short}`);
    return (!unit || r.unit === unit) && words.every(w => text.includes(w));
  });
  const compare = (a: PersonRow, b: PersonRow) => {
    switch (sort?.by) {
      // Tên người Việt xếp theo tên gọi trước, rồi mới tới họ.
      case 'name': return given(a.p.name).localeCompare(given(b.p.name), 'vi') || a.p.name.localeCompare(b.p.name, 'vi');
      case 'unit': return a.unitName.localeCompare(b.unitName, 'vi');
      case 'open': return a.open - b.open;
      case 'away': return a.away - b.away;
      default: return 0;
    }
  };
  return found.sort((a, b) => Number(!a.p.active) - Number(!b.p.active) || compare(a, b) * (sort?.down ? -1 : 1));
}
const given = (name: string) => name.trim().split(/\s+/).at(-1) ?? '';
