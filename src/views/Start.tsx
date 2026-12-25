// Lần đầu mở ứng dụng: vào công ty đã có, hoặc cài cho một công ty mới. Và nâng cấp database khi ứng dụng mới hơn.
import { useState } from 'react';
import { CLOUD } from '../backend';
import { linkOf, refOf, saveLink } from '../connection';
import { caller } from '../external';
import * as I from '../install';
import { backend, connect, logout, useStore } from '../store';
import { Field } from '../ui';
import { Panel, useSubmit } from './Gate';
import { NewCompany, TokenField, TokenGuide } from './NewCompany';

export function Start() {
  const [mode, setMode] = useState<'' | 'join' | 'new'>('');
  if (mode === 'join') return <Join onBack={() => setMode('')} />;
  if (mode === 'new') return <NewCompany onBack={() => setMode('')} onDone={() => location.reload()} />;
  return (
    <Panel title="Quản lý dự án">
      <div className="choices">
        <button type="button" className="primary" onClick={() => setMode('join')}>Vào công ty đã có</button>
        <button type="button" onClick={() => setMode('new')}>Cài đặt cho công ty mới</button>
      </div>
    </Panel>
  );
}
const Back = ({ onBack }: { onBack: () => void }) => <button type="button" className="link" onClick={onBack}>Quay lại</button>;

function Join({ onBack }: { onBack: () => void }) {
  const [code, setCode] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    const link = linkOf(code);
    if (!link) throw new Error('Mã công ty không đúng.');
    const r = await fetch(`${link.url}/auth/v1/settings`, { headers: { apikey: link.key } }).catch(() => null);
    if (!r) throw new Error('Không kết nối được. Kiểm tra mạng rồi thử lại.');
    if (!r.ok) throw new Error('Mã công ty không còn dùng được.');
    saveLink(link);
    location.reload();
  });
  return (
    <Panel title="Vào công ty đã có">
      <form onSubmit={submit}>
        <Field label="Mã công ty"><input required autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={e => setCode(e.target.value)} /></Field>
        {error}
        <button className="primary" disabled={busy}>Tiếp tục</button>
      </form>
      <Back onBack={onBack} />
    </Panel>
  );
}

export function Upgrade() {
  const { user } = useStore();
  const [token, setToken] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    await (await backend).takeSnapshot(true).catch(() => {}); // database cũ có thể chưa có phần sao lưu
    await I.upgrade(await caller(token), refOf(CLOUD?.url ?? ''), await I.sources());
    // API của Supabase cần vài giây mới thấy bảng và hàm mới.
    for (let i = 0; i < 15 && (await (await backend).me()).setup === 'upgrade'; i++) await new Promise(r => setTimeout(r, 1000));
    await connect();
  });
  return (
    <Panel wide title={user?.role === 'admin' ? 'Nâng cấp cơ sở dữ liệu' : 'Chờ quản trị nâng cấp cơ sở dữ liệu'}>
      {user?.role === 'admin' && CLOUD?.target === 'app' ? (
        <form onSubmit={submit}>
          <TokenGuide />
          <TokenField value={token} onChange={setToken} />
          {error}
          <button className="primary" disabled={busy}>{busy ? 'Đang nâng cấp' : 'Nâng cấp'}</button>
        </form>
      ) : <button type="button" className="primary" onClick={() => void connect()}>Thử lại</button>}
      <button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button>
    </Panel>
  );
}
