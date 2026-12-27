// Hàm push trên Supabase. pg_cron gọi /run mỗi 15 phút kèm mã riêng; điện thoại gọi /test bằng phiên của nó để gửi thử; Gantto Admin hỏi /version.
// Khoá riêng VAPID là biến bí mật GANTTO_PUSH_KEY, mã của pg_cron là GANTTO_PUSH_CRON, cả hai do Gantto Admin đặt (src/install.ts).
import { migrate } from '../migrate';
import { plan, type Next, type Work } from './plan';
import { publicOf, push, type Sent, type Target } from './webpush';
import type { Db } from '../types';

export interface Env { url: string; key: string; secret: string; vapid: string; cron: string; version: string; send?: typeof fetch; now?: () => Date }

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
/** So sánh không lộ độ dài khớp qua thời gian chạy. */
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; };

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
    if (!r.ok) return json({ error: 'Không đọc được dữ liệu.' }, 502);
    const w = { ...r.body, db: (migrate(r.body.db) ?? r.body.db) as Db }, at = now(), v = vapid(), sub = w.site || `${env.url}/`;
    const done: (Next | { id: string; gone: true })[] = [];
    let sent = 0;
    for (const s of w.subs) {
      const { messages, next } = plan(s, w, at);
      let result: Sent = 'ok';
      for (const m of messages) { result = await push(s, m, v, sub, send); if (result !== 'ok') break; sent++; }
      // Gửi hỏng vì mạng thì lượt sau gửi lại, nên không ghi là đã báo.
      done.push(result === 'gone' ? { id: s.id, gone: true } : result === 'fail' ? { ...next, ...pick(s) } : next);
    }
    if (done.length) await rpc('push_done', { results: done });
    return json({ subs: w.subs.length, sent });
  }
  const pick = ({ id, seq, day, count, morning_on, evening_on, remind_on, last_at }: Next) => ({ id, seq, day, count, morning_on, evening_on, remind_on, last_at });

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
    } catch { return json({ error: 'Hàm push gặp lỗi.' }, 500); }
  };
}
