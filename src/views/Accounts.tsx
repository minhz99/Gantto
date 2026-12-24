import { useCallback, useEffect, useState } from 'react';
import { ROLES, type Role, type User } from '../access';
import { api, useStore } from '../store';
import { Field, Modal } from '../ui';
import { useSubmit } from './Gate';

interface Account extends User { active: boolean }
const NEW: Account = { id: '', username: '', name: '', role: 'nhanvien', person: '', active: true, mustChange: true };

export function Accounts() {
  const { db, user } = useStore();
  const [users, setUsers] = useState<Account[] | null>(null);
  const [edit, setEdit] = useState<Account | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setUsers((await api<{ users: Account[] }>('GET', '/api/users')).users); setError(''); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return (
    <>
      <div className="tools"><button type="button" className="primary" onClick={() => setEdit(NEW)}>Thêm tài khoản</button></div>
      <ul className="roles">{Object.values(ROLES).map(r => <li key={r.name}><b>{r.name}</b>{r.hint}</li>)}</ul>
      {error && <p className="warn" role="alert">{error}</p>}
      {users && (
        <div className="scroll" tabIndex={0} role="region" aria-label="Danh sách tài khoản">
          <table>
            <thead><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Quyền</th><th>Là ai trong Nhân sự</th><th>Tình trạng</th></tr></thead>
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
    if (u.id) { await api('PUT', `/api/users/${u.id}`, u); onClose(); } else setIssued((await api<{ password: string }>('POST', '/api/users', u)).password);
  });
  const reset = useSubmit(async () => { setIssued((await api<{ password: string }>('POST', `/api/users/${u.id}`, { reset: true })).password); });
  if (issued) return (
    <Modal title="Mật khẩu tạm" onClose={onClose}>
      <div className="body">
        <p>Gửi cho {u.name}: tên đăng nhập <b>{u.username.trim().toLowerCase()}</b>, mật khẩu tạm</p>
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
          <Field label="Tên đăng nhập"><input required disabled={!!u.id} autoCapitalize="none" value={u.username} onChange={e => setU({ ...u, username: e.target.value })} /></Field>
          <Field label="Quyền" wide><select value={u.role} onChange={e => setU({ ...u, role: e.target.value as Role })}>
            {(Object.keys(ROLES) as Role[]).map(r => <option key={r} value={r}>{ROLES[r].name}</option>)}
          </select></Field>
          <p className="wide hint">{ROLES[u.role].hint}</p>
          {u.role === 'nhanvien' && !u.person && <p className="wide hint">Chưa gắn với ai trong Nhân sự thì tài khoản này chỉ xem được.</p>}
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
