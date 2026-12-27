// Trang đăng nhập khi thêm Gantto vào Claude. Hàm mcp trên Supabase không được trả về trang HTML, nên trang nằm ở bản web của công ty.
// Mật khẩu chỉ gửi tới Supabase của chính công ty (địa chỉ gắn sẵn trong trang), không gửi tới Claude. Xem src/mcp/server.ts.
import { useEffect, useState } from 'react';
import '../account.css';
import { CLOUD } from '../backend';
import { Field } from '../ui';
import { Panel, useSubmit } from './Gate';

const MARK = 'claude=';
/** Lấy yêu cầu trên thanh địa chỉ rồi xoá đi, để không nằm lại trong lịch sử duyệt web. */
export function takeRequest(): string | null {
  if (!location.hash.startsWith(`#${MARK}`)) return null;
  const request = location.hash.slice(MARK.length + 1);
  history.replaceState(null, '', location.pathname + location.search);
  return /^[\w-]{20,4000}$/.test(request) ? request : null;
}

const approve = async (body: object) => {
  const r = await fetch(`${CLOUD!.url}/functions/v1/mcp/approve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  const data = await r.json().catch(() => null) as { error?: string; to?: string; host?: string; local?: boolean } | null;
  if (!r.ok || !data) throw new Error(data?.error ?? (r.status === 404 ? 'Công ty chưa cài phần kết nối Claude. Báo người quản trị.' : 'Có lỗi, hãy thử lại.'));
  return data;
};

export function ClaudeLogin({ request }: { request: string }) {
  const [ask, setAsk] = useState<{ host: string; local: boolean } | null>(null), [gone, setGone] = useState('');
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [leaving, setLeaving] = useState(false);
  useEffect(() => { approve({ request }).then(d => setAsk({ host: d.host ?? '', local: !!d.local }), (e: Error) => setGone(e.message)); }, [request]);
  const { submit, busy, error } = useSubmit(async () => {
    const { to } = await approve({ request, email, password });
    setLeaving(true);
    location.replace(to!);
  });
  if (gone) return <Panel title="Không kết nối được Claude"><p className="warn" role="alert">{gone}</p></Panel>;
  if (!ask) return <Panel title="Đang mở..." />;
  if (leaving) return <Panel title="Đã kết nối"><p>Đang quay lại Claude. Có thể đóng trang này nếu trình duyệt không tự chuyển.</p></Panel>;
  return (
    <Panel title="Cho Claude dùng Gantto">
      <p>Claude sẽ xem và sửa dự án, mốc và lịch công tác bằng tài khoản của bạn, đúng như bạn làm trong Gantto. Ngắt kết nối trong phần Connectors của Claude là dừng.</p>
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
