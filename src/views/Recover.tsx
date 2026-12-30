// Đường vào lại khi quản trị quên mật khẩu.
import { useState } from 'react';
import { CLOUD } from '../backend';
import { refOf } from '../connection';
import { caller } from '../external';
import { recover, temporary } from '../install';
import { logout } from '../store';
import { Copy } from '../ui';
import { Panel, useSubmit } from './Gate';
import { TokenField, TokenGuide } from './NewCompany';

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
      <p>Dùng tài khoản Supabase đã tạo lúc cài đặt. Mật khẩu cũ sẽ bị thay, dữ liệu giữ nguyên.</p>
      <form onSubmit={submit}>
        <TokenGuide />
        <TokenField value={token} onChange={setToken} />
        {error}
        <button className="primary" disabled={busy}>{busy ? 'Đang xử lý' : 'Đặt lại'}</button>
      </form>
      <button type="button" className="link" disabled={busy} onClick={onBack}>Quay lại</button>
    </Panel>
  );
}
