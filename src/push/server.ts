// Hàm push trên Supabase. pg_cron gọi /run mỗi 15 phút kèm mã riêng; điện thoại gọi /test bằng phiên của nó để gửi thử; Gantto Admin hỏi /version.
// Khoá riêng VAPID là biến bí mật GANTTO_PUSH_KEY, mã của pg_cron là GANTTO_PUSH_CRON, cả hai do Gantto Admin đặt (src/install.ts).
import { migrate } from '../migrate';
import { plan, type Next, type Sub, type Work } from './plan';
import { publicOf, push, type Target } from './webpush';
import type { Db } from '../types';

interface Env { url: string; key: string; secret: string; vapid: string; cron: string; version: string; send?: typeof fetch; now?: () => Date }

/** Số điện thoại gửi cùng lúc. */
const TOGETHER = 10;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
/** So sánh không lộ độ dài khớp qua thời gian chạy. */
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; };

/** Chỉ ghi bước và mã lỗi. Không ghi địa chỉ đăng ký, khoá hay nội dung thông báo. */
const log = (step: string, code: unknown) => console.error(`push: ${step}`, code);
const nameOf = (e: unknown) => (e instanceof Error ? e.name : 'lỗi lạ');

export function handler(env: Env) {
  const send = env.send ?? fetch, now = env.now ?? (() => new Date());
  const ready = () => { try { return !!env.cron && !!publicOf(env.vapid); } catch { return false; } };
  const vapid = () => ({ public: publicOf(env.vapid), secret: env.vapid });
  async function rpc<T>(name: string, args: object, jwt?: string): Promise<{ ok: boolean; status: number; body: T }> {
    const auth = jwt ? { apikey: env.key, Authorization: `Bearer ${jwt}` } : { apikey: env.secret, ...(env.secret.includes('.') ? { Authorization: `Bearer ${env.secret}` } : {}) };
    const r = await send(`${env.url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return { ok: r.ok, status: r.status, body: await r.json().catch(() => null) as T };
  }

  async function run() {
    const r = await rpc<Work>('push_work', {});
    if (!r.ok) { log('đọc dữ liệu', r.status); return json({ error: 'Không đọc được dữ liệu.' }, 502); }
    const w = { ...r.body, db: (migrate(r.body.db) ?? r.body.db) as Db }, at = now(), v = vapid(), sub = w.site || `${env.url}/`;
    let sent = 0, failed = 0;
    /** Một điện thoại hỏng (khoá sai, mạng lỗi) không được làm hỏng lượt của người khác. */
    const one = async (s: Sub): Promise<Next | { id: string; gone: true }> => {
      let last = pick(s);
      try {
        const p = plan(s, w, at);
        for (const [i, m] of p.messages.entries()) {
          const result = await push(s, m, v, sub, send);
          if (result === 'gone') return { id: s.id, gone: true };
          // Gửi hỏng thì lượt sau gửi lại từ tin này, các tin trước đã tới nơi.
          if (result === 'fail') { failed++; return last; }
          // Bị từ chối hẳn thì coi như đã báo. Gửi lại mỗi 15 phút thì lượt nào cũng phải đọc cả dữ liệu.
          if (result === 'refused') failed++; else sent++;
          last = p.sent[i];
        }
        return p.next;
      } catch (e) { failed++; log('soạn hoặc gửi', nameOf(e)); return last; }
    };
    // Ghi sau mỗi nhóm, để hàm bị ngắt giữa chừng thì người đã nhận không bị báo lại.
    for (let i = 0; i < w.subs.length; i += TOGETHER) {
      const results = await Promise.all(w.subs.slice(i, i + TOGETHER).map(one));
      const done = await rpc('push_done', { results });
      if (!done.ok) { log('ghi đã báo tới đâu', done.status); return json({ error: 'Không ghi được đã báo tới đâu.' }, 502); }
    }
    if (failed) log('số điện thoại gửi hỏng', failed);
    return json({ subs: w.subs.length, sent });
  }
  const pick = ({ id, seq, day, count, morning_on, evening_on, remind_on, last_at }: Next): Next => ({ id, seq, day, count, morning_on, evening_on, remind_on, last_at });

  async function test(req: Request) {
    const jwt = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? '';
    if (!jwt || jwt === env.key) return json({ error: 'Chưa đăng nhập.' }, 401);
    const r = await rpc<Target & { message?: string }>('push_test', {}, jwt);
    if (!r.ok) return json({ error: r.body?.message ?? 'Không gửi thử được.' }, r.status === 401 ? 401 : 400);
    const result = await push(r.body, { title: 'Đã bật thông báo', body: 'Gantto sẽ báo mốc sắp đến hạn và thay đổi ở dự án của bạn.', tag: 'thu', url: '#cham-cong' }, vapid(), `${env.url}/`, send);
    return result === 'ok' ? json({ sent: true }) : json({ error: result === 'gone' ? 'Trình duyệt đã huỷ đăng ký. Tắt rồi bật lại thông báo.' : 'Chưa gửi được. Thử lại sau ít phút.' }, 502);
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    try {
      if (req.method === 'GET' && path.endsWith('/version')) return json({ version: env.version, ready: ready() });
      if (!ready()) return json({ error: 'Thông báo đẩy chưa được bật.' }, 503);
      if (req.method === 'POST' && path.endsWith('/run')) return same(req.headers.get('x-gantto-cron') ?? '', env.cron) ? await run() : json({ error: 'Không đúng mã.' }, 403);
      if (req.method === 'POST' && path.endsWith('/test')) return await test(req);
      return json({ error: 'Không có.' }, 404);
    } catch (e) { log('lỗi bất ngờ', nameOf(e)); return json({ error: 'Hàm push gặp lỗi.' }, 500); }
  };
}
