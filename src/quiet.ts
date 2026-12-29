// Lúc nào thì tự cài bản mới và mở lại phần mềm được mà không ngắt việc của ai.

/** Không chạm chuột, bàn phím bấy lâu thì coi là đang rảnh. */
export const QUIET_MS = 5 * 60_000;
/** Hai lần xem cách nhau quá xa nghĩa là máy vừa ngủ dậy, người dùng đang ngồi trước máy. Trình duyệt chỉ giãn hẹn giờ của cửa sổ ẩn tới một phút. */
export const SLEPT_MS = 3 * 60_000;
export const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/** Đồng hồ đo lúc rảnh. `look` gọi đều đặn, trả về true khi đã rảnh đủ lâu. */
export function quietClock(start: number) {
  let used = start, looked = start;
  return {
    use(now: number) { used = now; },
    look(now: number) {
      if (now - looked > SLEPT_MS || now < looked) used = now;
      looked = now;
      return now - used >= QUIET_MS;
    },
  };
}

let running = 0;
const checks = new Set<() => boolean>();
/** Việc không được ngắt giữa chừng, như đang ghi bản sao lưu. */
export async function hold<T>(job: Promise<T>): Promise<T> {
  running++;
  try { return await job; } finally { running--; }
}
/** Nơi tự biết mình có đang bận không, như phần gửi nhận file. Trả về hàm gỡ. */
export function watchBusy(check: () => boolean): () => void {
  checks.add(check);
  return () => { checks.delete(check); };
}
export const holding = () => running > 0 || [...checks].some(f => f());
