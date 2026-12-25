// Những gì mỗi công ty đặt khác nhau. Chưa đặt gì thì dùng DEFAULTS.
import type { Db, Milestone, Person, Settings } from './types';

export const SETTINGS_ID = 'company';
export const DEFAULTS: Settings = {
  id: SETTINGS_ID, tech: 'Kỹ thuật', sales: 'Kinh doanh', max: 0,
  steps: [{ key: 'khaosat', name: 'Khảo sát', range: true }, { key: 'mem', name: 'Gửi BC', range: false }, { key: 'cung', name: 'In BC', range: false }],
  office: 1, trip: 1, satOffice: 0.5, satTrip: 0.5, copies: false, audit: '',
};
/** Cách tính của công ty đã dùng phần mềm từ trước khi có trang Cài đặt. Phải khớp với file SQL 20261225060000_cai_dat. */
export const EARLIER: Settings = { ...DEFAULTS, max: 6, trip: 1.1, satTrip: 1, copies: true, audit: 'KTNL/KKKNK gần nhất' };

export const settingsOf = (db: Pick<Db, 'settings'>): Settings => db.settings[0] ?? DEFAULTS;
export const deptName = (s: Settings, dept: Person['dept']) => (dept === 'KT' ? s.tech : s.sales);
/** Mức tối đa bằng 0 là không giới hạn. */
export const isOver = (s: Settings, n: number) => s.max > 0 && n > s.max;
/** Mốc của dự án mới. Mốc kéo dài nhiều ngày có sẵn ô ngày bắt đầu. */
export const newSteps = (s: Settings): Milestone[] =>
  s.steps.map(({ key, name, range }) => ({ key, name, ...(range ? { from: '' } : {}), plan: '', done: '' }));

export function settingsError(s: Settings): string {
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  const amount = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 10;
  if (!s || s.id !== SETTINGS_ID || !text(s.tech, 40) || !s.tech.trim() || !text(s.sales, 40) || !s.sales.trim()) return 'Tên khối không hợp lệ.';
  if (!Number.isInteger(s.max) || s.max < 0 || s.max > 999) return 'Số dự án tối đa không hợp lệ.';
  if (![s.office, s.trip, s.satOffice, s.satTrip].every(amount)) return 'Số công phải từ 0 đến 10.';
  if (typeof s.copies !== 'boolean' || !text(s.audit, 60)) return 'Thông tin thêm không hợp lệ.';
  if (!Array.isArray(s.steps) || s.steps.length > 30 || new Set(s.steps.map(x => x?.key)).size !== s.steps.length
    || !s.steps.every(x => x && text(x.key, 60) && /^[^@]+$/.test(x.key) && text(x.name, 100) && x.name.trim() && typeof x.range === 'boolean')) return 'Mốc có sẵn không hợp lệ.';
  return '';
}
