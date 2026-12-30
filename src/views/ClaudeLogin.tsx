// Trang đăng nhập khi thêm Gantto vào Claude hoặc ChatGPT. Hàm mcp trên Supabase không được trả về trang HTML, nên trang nằm ở bản web của công ty.
// Trang tự đăng nhập thẳng với Supabase của chính công ty (địa chỉ gắn sẵn trong trang), rồi đưa phiên vừa mở cho hàm mcp. Mật khẩu không gửi tới ứng dụng AI
// hay hàm mcp, và giới hạn nhập sai tính theo từng máy như khi đăng nhập Gantto. Xem src/mcp/server.ts.
import { useEffect, useState } from 'react';
import '../account.css';
import { ApiError, CLOUD } from '../backend';
import { Field } from '../ui';
import { LoadError, Panel, useSubmit } from './Gate';

const MARK = 'claude=';
/** Bản web tự lên bản mới, còn hàm mcp chỉ lên bản mới khi quản trị cài lại. */
const OLD = 'Kết nối MCP của công ty còn bản cũ. Báo người quản trị mở Gantto Admin, mục Bản web, cập nhật ở phần Hàm trên Supabase.';
/** Lấy yêu cầu trên thanh địa chỉ rồi xoá đi, để không nằm lại trong lịch sử duyệt web. */
export function takeRequest(): string | null {
  if (!location.hash.startsWith(`#${MARK}`)) return null;
  const request = location.hash.slice(MARK.length + 1);
  history.replaceState(history.state, '', location.pathname + location.search);
  return /^[\w-]{20,4000}$/.test(request) ? request : null;
}

const approve = async (body: object) => {
  const r = await fetch(`${CLOUD!.url}/functions/v1/mcp/approve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  const data = await r.json().catch(() => null) as { error?: string; to?: string; host?: string; local?: boolean; app?: string; login?: string } | null;
  if (!r.ok || !data) throw new ApiError(r.status, data?.error ?? (r.status === 404 ? 'Công ty chưa cài phần kết nối MCP. Báo người quản trị.' : 'Có lỗi, hãy thử lại.'));
  return data;
};

/** Mở một phiên mới, riêng cho kết nối này, không đụng tới phiên đang có trên trang này. */
async function signIn(email: string, password: string): Promise<string> {
  const r = await fetch(`${CLOUD!.url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: CLOUD!.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim().toLowerCase(), password }) }).catch(() => null);
  if (!r) throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  const data = await r.json().catch(() => null) as { refresh_token?: string } | null;
  if (r.status === 429) throw new Error('Thử sai nhiều lần quá. Chờ vài phút rồi thử lại.');
  if (r.status === 400 || r.status === 401) throw new Error('Sai email hoặc mật khẩu.');
  if (!r.ok || !data?.refresh_token) throw new Error('Chưa đăng nhập được. Hãy thử lại.');
  return data.refresh_token;
}

export function ClaudeLogin({ request }: { request: string }) {
  const [ask, setAsk] = useState<{ host: string; local: boolean; app: string } | null>(null), [gone, setGone] = useState('');
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [leaving, setLeaving] = useState(false);
  const first = useSubmit(async () => {
    try {
      const d = await approve({ request });
      if (d.login === 'browser') setAsk({ host: d.host ?? '', local: !!d.local, app: d.app ?? 'Claude' }); else setGone(OLD);
    } catch (e) {
      // Yêu cầu đã bị xoá khỏi thanh địa chỉ nên tải lại trang là mất. Mất mạng thì phải thử lại được ngay ở đây.
      if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) throw e;
      setGone((e as Error).message);
    }
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, [request]);
  const { submit, busy, error } = useSubmit(async () => {
    const { to } = await approve({ request, session: await signIn(email, password) });
    if (!to) throw new Error(OLD);
    setLeaving(true);
    location.replace(to);
  });
  if (gone) return <Panel title="Không kết nối được MCP"><p className="warn" role="alert">{gone}</p></Panel>;
  if (!ask) return <Panel title={first.error ? 'Không kết nối được MCP' : 'Đang mở...'}><LoadError load={first} /></Panel>;
  if (leaving) return <Panel title="Đã kết nối"><p>Đang quay lại {ask.app}. Có thể đóng trang này nếu trình duyệt không tự chuyển.</p></Panel>;
  return (
    <Panel title="Kết nối MCP">
      <p><b>{ask.app}</b> sẽ xem và sửa dự án, mốc và lịch công tác bằng tài khoản của bạn, đúng như bạn làm trong Gantto. Tài khoản Quản trị thì chỉ xem và sửa cài đặt công ty. Muốn dừng, bấm tên mình trong Gantto, chọn MCP, bấm Ngắt mọi kết nối MCP.</p>
      <p>Xong sẽ quay về <b>{ask.host}</b>.</p>
      {ask.local && <p className="warn">Yêu cầu này từ Claude Code trên chính máy này. Chỉ tiếp tục nếu bạn vừa bấm kết nối trong Claude Code.</p>}
      <form onSubmit={submit}>
        <Field label="Email"><input required autoFocus type="email" autoComplete="username" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} /></Field>
        <Field label="Mật khẩu Gantto"><input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {error}
        <button className="primary" disabled={busy}>Đăng nhập và kết nối</button>
      </form>
    </Panel>
  );
}
