// Bước xác thực thứ hai của quản trị: mã 6 số đổi mỗi 30 giây trên điện thoại. Và đường vào lại khi mất điện thoại hoặc mật khẩu.
import { useEffect, useState } from 'react';
import { CLOUD } from '../backend';
import { refOf } from '../connection';
import { caller } from '../external';
import { recover, temporary } from '../install';
import { backend, connect, logout } from '../store';
import { Copy, Field } from '../ui';
import { Panel, useSubmit } from './Gate';
import { TokenField, TokenGuide } from './NewCompany';

export function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Field label="Mã 6 số trên điện thoại"><input required autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="\s*\d{3}\s?\d{3}\s*" maxLength={9} value={value} onChange={e => onChange(e.target.value)} /></Field>;
}

export function SecondStep({ kind }: { kind: 'pair' | 'code' }) {
  const [lost, setLost] = useState(false);
  const [code, setCode] = useState('');
  const [made, setMade] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const start = useSubmit(async () => { setMade(await (await backend).pair()); });
  useEffect(() => { if (kind === 'pair') void start.submit(); }, [kind]);
  const { submit, busy, error } = useSubmit(async () => {
    await (await backend).verify(code, made?.id);
    await connect();
  });
  if (lost) return <Recover onBack={() => setLost(false)} />;
  const out = <button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button>;
  if (kind === 'code') return (
    <Panel title="Nhập mã xác thực">
      <form onSubmit={submit}><CodeField value={code} onChange={setCode} />{error}<button className="primary" disabled={busy}>Tiếp tục</button></form>
      {CLOUD?.target === 'app' && <button type="button" className="link" onClick={() => setLost(true)}>Mất điện thoại</button>}
      {out}
    </Panel>
  );
  return (
    <Panel wide title="Bảo vệ tài khoản quản trị">
      <p>Tài khoản này nắm toàn bộ dữ liệu công ty, nên mỗi lần đăng nhập cần thêm một mã trên điện thoại của bạn.</p>
      {start.error && <>{start.error}<button type="button" onClick={() => void start.submit()}>Thử lại</button></>}
      {made && <form onSubmit={submit}>
        <ol className="how">
          <li><div>Cài <b>Google Authenticator</b> hoặc <b>Microsoft Authenticator</b> trên điện thoại.</div></li>
          <li><div>Trong ứng dụng đó, bấm dấu <b>+</b>, chọn quét mã QR rồi quét hình này.<img className="qr" src={made.qr} alt="Mã QR để ghép điện thoại" width={200} height={200} />
            Không quét được thì chọn nhập khoá và gõ:<p className="issued code">{made.secret}</p><Copy text={made.secret} label="Chép khoá" /></div></li>
          <li><div>Nhập mã 6 số đang hiện trên điện thoại.</div></li>
        </ol>
        <CodeField value={code} onChange={setCode} />
        {error}
        <button className="primary" disabled={busy}>Hoàn tất</button>
      </form>}
      {out}
    </Panel>
  );
}

/** Chủ công ty vẫn giữ tài khoản Supabase nên lấy lại được quyền quản trị bằng mã truy cập ở đó. */
export function Recover({ onBack }: { onBack: () => void }) {
  const [token, setToken] = useState('');
  const [done, setDone] = useState<{ email: string; password: string } | null>(null);
  const { submit, busy, error } = useSubmit(async () => {
    const password = temporary();
    setDone({ email: await recover(await caller(token), refOf(CLOUD?.url ?? ''), password), password });
  });
  if (done) return (
    <Panel title="Mật khẩu tạm của quản trị">
      <p>Email <b>{done.email}</b></p>
      <p className="issued">{done.password}</p>
      <div><Copy text={done.password} /></div>
      <button type="button" className="primary" onClick={() => { void logout(); onBack(); }}>Đăng nhập</button>
    </Panel>
  );
  return (
    <Panel wide title="Lấy lại tài khoản quản trị">
      <p>Dùng tài khoản Supabase đã tạo lúc cài đặt. Mật khẩu cũ và điện thoại đã ghép sẽ bị gỡ, dữ liệu giữ nguyên.</p>
      <form onSubmit={submit}>
        <TokenGuide />
        <TokenField value={token} onChange={setToken} />
        {error}
        <button className="primary" disabled={busy}>{busy ? 'Đang xử lý' : 'Đặt lại'}</button>
      </form>
      <button type="button" className="link" onClick={onBack}>Quay lại</button>
    </Panel>
  );
}
