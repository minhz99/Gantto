// Dung lượng database: đang dùng bao nhiêu, phần nào chiếm nhiều, khi nào phải báo.

/** Một byte đếm theo hệ 1000 như trang giá của Supabase. */
const MB = 1_000_000, GB = 1000 * MB;
export const PLANS = [[500 * MB, 'Miễn phí, 500 MB'], [8 * GB, 'Pro, 8 GB']] as const;
export const PARTS = { history: 'Lịch sử thay đổi', snapshots: 'Bản sao lưu trong database', projects: 'Dự án và lịch', duties: 'Chấm công', other: 'Hệ thống' };
export interface Use { total: number; /** null là chưa chọn gói. */ quota: number | null; parts: Record<keyof typeof PARTS, number> }

export const quotaOf = (u: Use) => u.quota ?? PLANS[0][0];
export const share = (u: Use) => u.total / quotaOf(u);
export type Level = 'ok' | 'near' | 'full';
/** Ngưỡng theo đề xuất kiến trúc: từ 75% là báo, từ 85% là gấp. */
export const levelOf = (u: Use): Level => (share(u) >= 0.85 ? 'full' : share(u) >= 0.75 ? 'near' : 'ok');
/** Phần chiếm nhiều nhất ở trên. */
export const partsOf = (u: Use) => (Object.keys(PARTS) as (keyof typeof PARTS)[]).map(k => ({ key: k, name: PARTS[k], size: u.parts[k] })).sort((a, b) => b.size - a.size);

export const megabytes = (n: number) => (n >= GB ? `${(n / GB).toFixed(1).replace('.', ',')} GB` : `${n >= 10 * MB ? Math.round(n / MB) : (n / MB).toFixed(1).replace('.', ',')} MB`);
export const percent = (n: number) => `${Math.round(n * 100)}%`;
