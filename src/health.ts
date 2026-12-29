// Phần chạy nền trên Supabase còn chạy không. Database tự xét trễ theo giờ của nó, xem public.health().
export interface Beat { /** Lần gần nhất chạy xong và lần gần nhất hỏng, null là chưa có. */ ok: string | null; fail: string | null; /** Lỗi của lần vừa rồi, rỗng là chạy xong. */ note: string; late: boolean }
/** null là chưa bật. `pull` là số byte của một lần tải toàn bộ dữ liệu, `waiting` là số dòng lịch sử đủ cũ để chuyển đi. */
export interface Health { backup: Beat | null; push: Beat | null; pull: number; size: number; waiting: number }

export const JOBS = { backup: 'Sao lưu mỗi đêm', push: 'Thông báo đẩy' };
type Job = keyof typeof JOBS;
export type Mood = 'off' | 'ok' | 'bad';
/** Hỏng một lần mà chưa quá hạn thì lần sau có thể tự qua, nhưng sao lưu thì một ngày mới có một lần nên báo luôn. */
export const moodOf = (job: Job, b: Beat | null): Mood => (!b ? 'off' : b.late || (job === 'backup' && !!b.note) ? 'bad' : 'ok');
export const troubles = (h: Health): Job[] => (Object.keys(JOBS) as Job[]).filter(j => moodOf(j, h[j]) === 'bad');
