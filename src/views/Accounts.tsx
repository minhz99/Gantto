import { useCallback, useEffect, useState } from 'react';
import { ROLES, type Role } from '../access';
import { CLOUD, type Account } from '../backend';
import { backend, useStore } from '../store';
import { Field, Modal } from '../ui';
import { useSubmit } from './Gate';

const NAME = CLOUD ? 'Email' : 'Tên đăng nhập';
// Tài khoản chỉ xem cần board() của Supabase để không gửi thông tin khách hàng ra TV.
const CHOICES = (Object.keys(ROLES) as Role[]).filter(r => CLOUD || r !== 'xem');
const SCOPE: Partial<Record<Role, string>> = { nhanvien: CLOUD ? ' Thấy dự án của mình, dự án công khai và dự án được cho xem.' : ' Xem được mọi thứ.' };
const hint = (r: Role) => ROLES[r].hint + (SCOPE[r] ?? '');
const NEW: Account = { id: '', username: '', name: '', role: 'nhanvien', person: '', active: true, mustChange: true };

export function Accounts() {
  const { db, user } = useStore();
  const [users, setUsers] = useState<Account[] | null>(null);
  const [edit, setEdit] = useState<Account | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setUsers(await (await backend).users()); setError(''); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return (
    <>
      <div className="tools"><button type="button" className="primary" onClick={() => setEdit(NEW)}>Thêm tài khoản</button></div>
      <ul className="roles">{CHOICES.map(r => <li key={r}><b>{ROLES[r].name}</b>{hint(r)}</li>)}</ul>
      {error && <p className="warn" role="alert">{error}</p>}
      {users && (
        <div className="scroll" tabIndex={0} role="region" aria-label="Danh sách tài khoản">
          <table>
            <thead><tr><th>Họ tên</th><th>{NAME}</th><th>Quyền</th><th>Là ai trong Nhân sự</th><th>Tình trạng</th></tr></thead>
            <tbody>{users.map(u => (
              <tr key={u.id}>
                <td className="name"><button type="button" className="link" onClick={() => setEdit(u)}>{u.name}</button>{u.id === user?.id && <small>Bạn</small>}</td>
                <td>{u.username}</td><td>{ROLES[u.role].name}</td>
                <td>{db.people.find(p => p.id === u.person)?.name ?? ''}</td>
                <td>{!u.active ? 'Đã khoá' : u.mustChange ? 'Chưa đổi mật khẩu tạm' : 'Đang dùng'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {edit && <AccountForm key={edit.id} initial={edit} onClose={() => { setEdit(null); void load(); }} />}
    </>
  );
}

function AccountForm({ initial, onClose }: { initial: Account; onClose: () => void }) {
  const { db, user } = useStore();
  const [u, setU] = useState(initial);
  const [issued, setIssued] = useState('');
  const save = useSubmit(async () => {
    if (u.id) { await (await backend).updateUser(u); onClose(); } else setIssued(await (await backend).createUser(u));
  });
  const reset = useSubmit(async () => { setIssued(await (await backend).resetPassword(u.id)); });
  if (issued) return (
    <Modal title="Mật khẩu tạm" onClose={onClose}>
      <div className="body">
        <p>Gửi cho {u.name}: {NAME.toLowerCase()} <b>{u.username.trim().toLowerCase()}</b>, mật khẩu tạm</p>
        <p className="issued">{issued}</p>
        <p className="hint">Chỉ hiện một lần. Người này sẽ phải đặt mật khẩu mới khi đăng nhập.</p>
      </div>
    </Modal>
  );
  return (
    <Modal title={u.id ? 'Sửa tài khoản' : 'Thêm tài khoản'} onClose={onClose}>
      <form onSubmit={save.submit}>
        <div className="body grid">
          <Field label="Là ai trong Nhân sự" wide><select value={u.person} onChange={e => {
            const p = db.people.find(x => x.id === e.target.value);
            setU({ ...u, person: e.target.value, name: u.name || (p?.name ?? '') });
          }}>
            <option value="">Không gắn với ai</option>
            {db.people.filter(p => p.active || p.id === u.person).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></Field>
          <Field label="Họ tên"><input required value={u.name} onChange={e => setU({ ...u, name: e.target.value })} /></Field>
          <Field label={NAME}><input required type={CLOUD ? 'email' : 'text'} disabled={!!u.id} autoCapitalize="none" value={u.username} onChange={e => setU({ ...u, username: e.target.value })} /></Field>
          <Field label="Quyền" wide><select value={u.role} onChange={e => setU({ ...u, role: e.target.value as Role })}>
            {CHOICES.map(r => <option key={r} value={r}>{ROLES[r].name}</option>)}
          </select></Field>
          <p className="wide hint">{hint(u.role)}</p>
          {u.role === 'nhanvien' && !u.person && <p className="wide hint">Chưa gắn với ai trong Nhân sự thì tài khoản này không sửa được dự án nào{CLOUD ? ', và không thấy dự án nào' : ''}.</p>}
          {u.id && <label className="check wide"><input type="checkbox" checked={u.active} onChange={e => setU({ ...u, active: e.target.checked })} />Được phép đăng nhập</label>}
          {save.error}{reset.error}
        </div>
        <footer>
          {u.id && u.id !== user?.id && <button type="button" onClick={() => void reset.submit()} disabled={reset.busy}>Cấp mật khẩu tạm mới</button>}
          <button className="primary" disabled={save.busy}>{u.id ? 'Lưu' : 'Tạo tài khoản'}</button>
        </footer>
      </form>
    </Modal>
  );
}
