// Bản mới của ứng dụng .exe. Địa chỉ kho nằm trong src-tauri/tauri.conf.json.

/** `schema` do scripts/release.mjs ghi thêm: bản nâng cấp database mà bản cài này cần. */
export interface Release { version: string; date: string; schema: string; /** Database đã có từ bản này trở lên thì tự nâng cấp được, không cần quản trị dán mã. */ self?: string; /** Ghi chú của bản đó, mỗi dòng một điều. */ notes?: string[] }

/** Tách ghi chú trong latest.json, vì file đó chỉ chứa được một chuỗi, xem scripts/release.mjs. */
export const lines = (text?: string) => (text ?? '').split('\n').map(x => x.trim()).filter(Boolean);
/** Ghi chú mở đầu bằng "Sửa lỗi:" nằm ở mục riêng. Chữ này ở ngay trong dòng, vì máy chạy bản cũ chỉ hiện được từng dòng. */
const FIX = /^Sửa lỗi:\s*/;
export const sorted = (list: string[]) => ({ news: list.filter(x => !FIX.test(x)), fixes: list.filter(x => FIX.test(x)).map(x => x.replace(FIX, '')) });

/** Nhân viên chỉ thấy bản mới khi database đã đủ cho bản đó, nếu không cài xong sẽ phải chờ quản trị nâng cấp.
    Quản trị thì thấy ngay, vì phải cài trước mới nâng cấp được. */
export const offered = (r: Release | null, admin: boolean, schema: string) => (r && (admin || schema >= r.schema) ? r : null);

/** Được tự cài bản này không. `needs` là bản database mà ứng dụng đang chạy cần, `tried` là bản đã tự cài một lần.
    Cài hỏng thì lần mở sau không tự cài lại bản đó, nếu không sẽ chẳng bao giờ vào được phần mềm.
    Bản mà quản trị phải dán mã để nâng cấp database thì quản trị tự bấm: máy lưu hồ sơ tự khởi động lại mà dừng ở màn hình nâng cấp là ngừng nhận file. */
export const automatic = (r: Release, admin: boolean, schema: string, needs: string, tried: string | null) =>
  tried !== r.version && (!admin || r.schema <= needs || schema >= r.schema || (!!r.self && schema >= r.self));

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
