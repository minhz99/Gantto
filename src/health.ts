// Phần chạy nền trên Supabase còn chạy không. Database tự xét trễ theo giờ của nó, xem public.health().
export interface Beat { /** Lần gần nhất chạy xong và lần gần nhất hỏng, null là chưa có. */ ok: string | null; fail: string | null; /** Lỗi của lần vừa rồi, rỗng là chạy xong. */ note: string; late: boolean }
/** null là chưa bật. `pull` là số byte của một lần tải toàn bộ dữ liệu, `waiting` là số dòng lịch sử đủ cũ để chuyển đi. */
export interface Health { backup: Beat | null; push: Beat | null; /** Database chưa dọn lần nào thì không có. */ tidy?: Beat | null; pull: number; size: number; waiting: number }

export const JOBS = { backup: 'Sao lưu mỗi đêm', push: 'Thông báo đẩy', tidy: 'Dọn dữ liệu tạm' };
type Job = keyof typeof JOBS;
export type Mood = 'off' | 'ok' | 'bad';
/** Hỏng một lần mà chưa quá hạn thì lần sau có thể tự qua, nhưng sao lưu thì một ngày mới có một lần nên báo luôn.
    Dọn dữ liệu tạm chạy ngay sau sao lưu, nên trễ thì dòng sao lưu đã báo, ở đây chỉ xét hỏng. */
export const moodOf = (job: Job, b: Beat | null | undefined): Mood => (!b ? 'off' : (b.late && job !== 'tidy') || (job !== 'push' && !!b.note) ? 'bad' : 'ok');
export const troubles = (h: Health): Job[] => (Object.keys(JOBS) as Job[]).filter(j => moodOf(j, h[j]) === 'bad');
