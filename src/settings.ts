// Những gì mỗi công ty đặt khác nhau. Chưa đặt gì thì dùng DEFAULTS.
import type { Db, Milestone, OwnField, Person, Project, Settings, Work } from './types';

const SETTINGS_ID = 'company';
export const DEFAULTS: Settings = {
  id: SETTINGS_ID, tech: 'Kỹ thuật', sales: 'Kinh doanh', max: 0,
  steps: [{ key: 'khaosat', name: 'Khảo sát', range: true }, { key: 'mem', name: 'Gửi BC', range: false }, { key: 'cung', name: 'In BC', range: false }],
  office: 1, trip: 1, satOffice: 0.5, satTrip: 0.5, fields: [], works: [], copies: false, audit: '',
};
/** Bộ loại việc có sẵn. Hai mục đầu trùng mã với việc cùng tên trong lịch theo ngày. */
const WORKS: Work[] = [{ key: 'khaosat', name: 'Khảo sát', color: 1 }, { key: 'hientruong', name: 'Hiện trường', color: 2 }, { key: 'sukien', name: 'Sự kiện', color: 3 }];
export const COLORS = ['Xanh dương', 'Xanh lá', 'Tím', 'Hồng', 'Xanh ngọc'];
export const worksOf = (s: Settings) => (s.works?.length ? s.works : WORKS);
export const FIELD_KINDS: Record<OwnField['kind'], string> = { chu: 'Chữ', so: 'Số', ngay: 'Ngày', co: 'Có / Không' };

/** Hai mục có sẵn trước đây thành mục tự đặt. Phải khớp với file SQL 20261225080000_thong_tin_them. */
export const oldFields = (s: Pick<Settings, 'copies' | 'audit'>): OwnField[] => [
  ...(s.copies ? [{ key: 'copies', name: 'Số quyển báo cáo cần in', kind: 'chu' } as const] : []),
  ...(s.audit?.trim() ? [{ key: 'lantruoc', name: s.audit, kind: 'chu' } as const] : []),
];
export function oldExtra(p: Pick<Project, 'copies' | 'products' | 'firstAudit' | 'auditYear' | 'auditBy'>): Record<string, string> {
  const copies = p.products.length ? p.products.filter(x => x.copies > 0).map(x => `${x.name}: ${x.copies}`).join(', ') : p.copies > 0 ? String(p.copies) : '';
  const last = p.firstAudit ? 'Lần đầu' : [p.auditYear, p.auditBy].filter(Boolean).join(', ');
  return { ...(copies ? { copies: copies.slice(0, 2000) } : {}), ...(last ? { lantruoc: last.slice(0, 2000) } : {}) };
}

/** Cách tính của công ty đã dùng phần mềm từ trước khi có trang Cài đặt. Phải khớp với file SQL 20261225060000_cai_dat. */
const EARLIER_AUDIT = { copies: true, audit: 'KTNL/KKKNK gần nhất' };
export const EARLIER: Settings = { ...DEFAULTS, max: 6, trip: 1.1, satTrip: 1, ...EARLIER_AUDIT, fields: oldFields(EARLIER_AUDIT) };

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
  if (!Array.isArray(s.fields) || s.fields.length > 50 || new Set(s.fields.map(x => x?.key)).size !== s.fields.length
    || !s.fields.every(x => x && text(x.key, 60) && x.key && text(x.name, 100) && x.name.trim() && Object.hasOwn(FIELD_KINDS, x.kind))) return 'Thông tin thêm không hợp lệ.';
  if (!Array.isArray(s.works) || s.works.length > 20 || new Set(s.works.map(x => x?.key)).size !== s.works.length
    || !s.works.every(x => x && text(x.key, 60) && x.key && text(x.name, 60) && x.name.trim() && Number.isInteger(x.color) && x.color >= 1 && x.color <= COLORS.length)) return 'Loại việc không hợp lệ.';
  if (!Array.isArray(s.steps) || s.steps.length > 30 || new Set(s.steps.map(x => x?.key)).size !== s.steps.length
    || !s.steps.every(x => x && text(x.key, 60) && /^[^@]+$/.test(x.key) && text(x.name, 100) && x.name.trim() && typeof x.range === 'boolean')) return 'Mốc có sẵn không hợp lệ.';
  return '';
}
