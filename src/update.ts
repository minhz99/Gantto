// Bản mới của ứng dụng .exe. Địa chỉ kho nằm trong src-tauri/tauri.conf.json.

/** `schema` do scripts/release.mjs ghi thêm: bản nâng cấp database mà bản cài này cần. */
export interface Release { version: string; date: string; schema: string }

/** Nhân viên chỉ thấy bản mới khi database đã đủ cho bản đó, nếu không cài xong sẽ phải chờ quản trị nâng cấp.
    Quản trị thì thấy ngay, vì phải cài trước mới nâng cấp được. */
export const offered = (r: Release | null, admin: boolean, schema: string) => (r && (admin || schema >= r.schema) ? r : null);

const BUSY = /status: [45]\d\d|valid release/i, NETWORK = new RegExp(`${BUSY.source}|sending request|response body|timed? ?out`, 'i');
/** Máy chủ tải của GitHub đôi khi quá tải trong chốc lát (lỗi 503), nên thử lại vài lần trước khi báo hỏng. Lỗi khác, như sai chữ ký hay máy chặn bộ cài, thì thử lại vô ích. */
export async function retry<T>(job: () => Promise<T>, waits = [2000, 5000, 10_000], spare?: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await job(); } catch (e) {
      if (!NETWORK.test(reason(e))) throw e;
      if (i === waits.length) {
        if (!spare) throw e;
        // Nơi dự phòng cũng hỏng thì báo lỗi của nơi chính.
        return spare().catch(x => { throw /signature|signed/i.test(reason(x)) ? x : e; });
      }
    }
    await new Promise(r => setTimeout(r, waits[i]));
  }
}
/** Lỗi từ phần Rust là chuỗi. */
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** Lý do dễ hiểu, kèm nguyên văn để biết hỏng ở mạng, chữ ký hay lúc chạy bộ cài. */
export function explain(e: unknown): string {
  const text = reason(e);
  if (/signature|signed/i.test(text)) return `Bộ cài tải về không đúng chữ ký nên đã bị bỏ. (${text})`;
  if (BUSY.test(text)) return `Máy chủ tải đang quá tải, thử lại sau ít phút. (${text})`;
  if (NETWORK.test(text)) return `Kiểm tra mạng rồi thử lại. (${text})`;
  return text;
}
