// Tạo khoá khôi phục. Khoá chỉ hiện ở đây một lần, nên phải gõ lại vài ký tự mới được dùng.
import { useEffect, useState } from 'react';
import { download } from '../download';
import { backend } from '../store';
import { Copy, Field, Modal } from '../ui';
import { keyId, newKey, type BackupKey } from '../vault';
import { useSubmit } from './Gate';

const note = (key: string, id: string) => `KHÓA KHÔI PHỤC, phần mềm Gantto
Mã khoá: ${id}

${key}

Khoá này mở được mọi file sao lưu .qlda có cùng mã khoá.
Cất ở nơi an toàn, không để chung với file sao lưu. Mất khoá thì không ai mở được file sao lưu.
`;

export function RecoveryKey({ replacing, onClose, onDone }: { replacing: boolean; onClose: () => void; onDone: (k: BackupKey) => void }) {
  const [made, setMade] = useState<{ key: string; id: string; stored: BackupKey } | null>(null);
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  useEffect(() => { void newKey().then(async k => setMade({ ...k, id: await keyId(k.stored) })); }, []);
  const { submit, busy, error } = useSubmit(async () => {
    if (!made) return;
    if (typed.toUpperCase().replace(/[^0-9A-Z]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1') !== made.key.slice(-4)) throw new Error('Bốn ký tự cuối chưa đúng.');
    await (await backend).setBackupKey(made.stored, replacing ? password : undefined);
    onDone(made.stored);
  });
  return (
    <Modal guard title={replacing ? 'Đổi khoá khôi phục' : 'Khoá khôi phục'} busy={busy} onClose={onClose}>
      {made && <form onSubmit={submit}>
        <div className="body backup">
          <p>Mất khoá này thì không ai mở được file sao lưu, kể cả nhà phát triển. Khoá chỉ hiện một lần.{replacing && ' File đã lưu trước đây vẫn cần khoá cũ.'}</p>
          <p className="issued key">{made.key}</p>
          <div className="row"><Copy text={made.key} label="Chép khoá" /><button type="button" onClick={() => download(note(made.key, made.id), `khoa-khoi-phuc-${made.id}.txt`)}>Lưu khoá ra file</button></div>
          <Field label="Gõ lại 4 ký tự cuối của khoá"><input required autoComplete="off" spellCheck={false} maxLength={8} value={typed} onChange={e => setTyped(e.target.value)} /></Field>
          {replacing && <Field label="Mật khẩu của bạn"><input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>}
          {error}
        </div>
        <footer><button className="primary" disabled={busy}>Tôi đã cất khoá</button></footer>
      </form>}
    </Modal>
  );
}
