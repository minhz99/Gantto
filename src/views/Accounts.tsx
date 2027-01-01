import { useEffect, useState } from 'react';
import { useDocs } from '../docs';
import { ROLES, type Role } from '../access';
import { ApiError, CLOUD, type Account } from '../backend';
import { backend, useStore } from '../store';
import { codeOf } from '../connection';
import { invite, inviteAdmin } from '../invite';
import { Copy, DeleteButton, Field, Modal, NOT_BLANK } from '../ui';
import { same } from '../changes';
import { LoadError, useSubmit } from './Gate';

const CHOICES = (Object.keys(ROLES) as Role[]).filter(r => r !== 'admin'); // quản trị chỉ có một, đổi người bằng nút Chuyển quyền
const NEW: Account = { id: '', username: '', name: '', role: 'nhanvien', person: '', active: true, mustChange: true };

const MANAGER: Account = { ...NEW, role: 'dieuphoi' };

export function Accounts() {
  const { db, user } = useStore();
  const [users, setUsers] = useState<Account[] | null>(null);
  const [edit, setEdit] = useState<Account | null>(null);
  const [signup, setSignup] = useState(false);
  const [code, setCode] = useState(false);
  const [giving, setGiving] = useState(false);
  const heir = users?.find(u => u.heir);
  const bosses = users?.filter(u => u.role === 'admin' && u.active).length ?? 0;
  useEffect(() => { void backend.then(b => b.openSignup()).then(setSignup, () => {}); }, []);
  const load = async () => setUsers(await (await backend).users());
  const first = useSubmit(load);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  /** Vừa sửa xong thì hỏi lại ngay, kể cả khi lần tải đầu còn chưa xong. */
  const reload = () => void load().then(() => first.setError(''), (e: Error) => first.setError(e.message));
  return (
    <>
      <div className="tools"><button type="button" className="primary" onClick={() => setEdit(NEW)}>Thêm tài khoản</button>{CLOUD && <button type="button" onClick={() => setCode(true)}>Mã công ty</button>}{users && <button type="button" onClick={() => setGiving(true)}>Chuyển quyền quản trị</button>}</div>
      {giving && users && <HandOver heir={heir} onClose={() => { setGiving(false); reload(); }} />}
      {bosses > 1 && <p className="warn" role="alert">Công ty đang có {bosses} tài khoản quản trị. Hãy đổi quyền để chỉ còn một.</p>}
      {code && CLOUD && <Modal title="Mã công ty" onClose={() => setCode(false)}><div className="body"><p className="issued code">{codeOf(CLOUD)}</p><div><Copy text={codeOf(CLOUD)} /></div></div></Modal>}
      <LoadError load={first} />
      {signup && <p className="warn" role="alert">Supabase đang cho người lạ tự đăng ký tài khoản. Tắt "Allow new users to sign up" trong Authentication.</p>}
      {users && !users.some(u => u.role === 'dieuphoi' && u.active) && <div className="warn no-manager" role="alert">
        <span>Công ty chưa có tài khoản quản lý dự án.</span>
        <button type="button" className="primary" onClick={() => setEdit(MANAGER)}>Tạo tài khoản quản lý dự án</button>
      </div>}
      {!users && !first.error && <p role="status">Đang mở...</p>}
      {users && (
        <div className="scroll" tabIndex={0} role="region" aria-label="Danh sách tài khoản">
          <table>
            <thead><tr><th>Họ tên</th><th>Email</th><th>Quyền</th><th>Là ai trong Nhân sự</th><th>Tình trạng</th></tr></thead>
            <tbody>{users.map(u => (
              <tr key={u.id}>
                <td className="name"><button type="button" className="link" onClick={() => (u.heir ? setGiving(true) : setEdit(u))}>{u.name}</button>{u.id === user?.id && <small>Bạn</small>}</td>
                <td>{u.username}</td><td>{ROLES[u.heir ? 'admin' : u.role].name}</td>
                <td>{db.people.find(p => p.id === u.person)?.name ?? ''}</td>
                <td>{!u.active ? 'Đã khoá' : u.heir ? (u.expired ? 'Lời mời đã hết hạn' : 'Chờ nhận quyền') : u.expired ? 'Mật khẩu tạm đã hết hạn' : u.mustChange ? 'Chưa đổi mật khẩu tạm' : 'Đang dùng'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {edit && <AccountForm key={edit.id} initial={edit} only={edit.role === 'admin' && edit.active && bosses === 1} onClose={() => { setEdit(null); reload(); }} />}
    </>
  );
}

/** Quản trị mới luôn là một tài khoản mới. Người đang làm dự án giữ nguyên tài khoản của mình. */
function HandOver({ heir, onClose }: { heir?: Account; onClose: () => void }) {
  const { docs } = useDocs();
  const [to, setTo] = useState({ name: '', username: '' });
  const [password, setPassword] = useState('');
  const [issued, setIssued] = useState('');
  const { submit, busy, error } = useSubmit(async () => { setIssued(await (await backend).handOver(to, password)); });
  const cancel = useSubmit(async () => { await (await backend).cancelHandOver(); onClose(); });
  if (issued) return (
    <Modal title="Lời mời nhận quyền quản trị" onClose={onClose}>
      <div className="body">
        <p>Gửi cho {to.name}: email <b>{to.username.trim().toLowerCase()}</b>, mật khẩu tạm</p>
        <p className="issued">{issued}</p>
        {CLOUD && <div><Copy label="Chép lời mời" text={inviteAdmin(to, issued, codeOf(CLOUD))} /></div>}
      </div>
    </Modal>
  );
  if (heir) return (
    <Modal title="Chuyển quyền quản trị" onClose={onClose}>
      <form onSubmit={cancel.submit}>
        <div className="body">
          <p>{heir.expired ? 'Lời mời đã hết hạn' : 'Đang chờ nhận quyền'}: <b>{heir.name}</b> ({heir.username})</p>
          {cancel.error}
        </div>
        <footer><button className="solid danger" disabled={cancel.busy}>Huỷ lời mời</button></footer>
      </form>
    </Modal>
  );
  return (
    <Modal guard title="Chuyển quyền quản trị" busy={busy} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="body">
          <Field label="Họ tên quản trị mới"><input required data-first {...NOT_BLANK} maxLength={200} value={to.name} onChange={e => setTo({ ...to, name: e.target.value })} /></Field>
          <Field label="Email chưa dùng trong Gantto"><input required type="email" autoCapitalize="none" value={to.username} onChange={e => setTo({ ...to, username: e.target.value })} /></Field>
          {CLOUD && <Field label="Mật khẩu của bạn"><input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>}
          <p className="warn">Khi người mới đặt xong mật khẩu, tài khoản quản trị của bạn bị khoá.{docs?.hub && ' Máy lưu hồ sơ ngừng nhận file cho tới khi quản trị mới đăng nhập trên máy đó hoặc chọn máy khác.'}</p>
          {error}
        </div>
        <footer><button className="solid danger" disabled={busy}>Tạo lời mời</button></footer>
      </form>
    </Modal>
  );
}

function AccountForm({ initial, only, onClose }: { initial: Account; /** Quản trị duy nhất, chỉ đổi được bằng cách chuyển quyền. */ only: boolean; onClose: () => void }) {
  const { db, user } = useStore();
  const [draft, setU] = useState(initial), u = db.people.some(p => p.id === draft.person) ? draft : { ...draft, person: '' }; // người đang gắn có thể vừa bị xoá
  const [issued, setIssued] = useState('');
  const save = useSubmit(async () => {
    if (u.id) { await (await backend).updateUser(u); onClose(); } else setIssued(await (await backend).createUser(u).catch(async e => {
      // Mất mạng giữa chừng thì máy chủ có thể đã tạo xong rồi, chỉ là câu trả lời không về tới.
      const email = u.username.trim().toLowerCase(), made = e instanceof ApiError && e.status === 0 && await (await backend).users().then(l => l.some(x => x.username === email), () => false);
      throw made ? new Error('Tài khoản đã được tạo nhưng chưa nhận được mật khẩu tạm. Đóng hộp này, mở tài khoản đó rồi bấm Cấp mật khẩu tạm mới.') : e;
    }));
  });
  const reset = useSubmit(async () => { setIssued(await (await backend).resetPassword(u.id)); });
  const busy = save.busy || reset.busy;
  /** Cấp mật khẩu lúc đang sửa dở: xem xong mật khẩu thì về lại phần đang sửa, chưa lưu. */
  const back = () => (u.id && !same(draft, initial) ? setIssued('') : onClose()), to = u.id ? initial : u;
  if (issued) return (
    <Modal title="Mật khẩu tạm" onClose={back}>
      <div className="body">
        <p>Gửi cho {to.name}: email <b>{u.username.trim().toLowerCase()}</b>, mật khẩu tạm</p>
        <p className="issued">{issued}</p>
        {CLOUD && <><p>Mã công ty</p><p className="issued code">{codeOf(CLOUD)}</p></>}
        <div><Copy label="Chép lời mời" text={CLOUD ? invite(to, issued, codeOf(CLOUD)) : `Email: ${u.username.trim().toLowerCase()}\nMật khẩu tạm: ${issued}`} /></div>
      </div>
    </Modal>
  );
  return (
    <Modal guard dirty={!same(draft, initial)} title={u.id ? 'Sửa tài khoản' : 'Thêm tài khoản'} busy={busy} onClose={onClose}>
      <form onSubmit={save.submit}>
        <div className="body grid">
          <Field label="Là ai trong Nhân sự" wide><select value={u.person} onChange={e => {
            const p = db.people.find(x => x.id === e.target.value);
            // Tên đang là tên của một người trong Nhân sự thì đổi theo người vừa chọn, tên tự gõ thì giữ.
            setU({ ...u, person: e.target.value, name: p && (!u.name.trim() || db.people.some(x => x.name === u.name)) ? p.name : u.name });
          }}>
            <option value="">Không gắn với ai</option>
            {db.people.filter(p => p.active || p.id === u.person).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></Field>
          <Field label="Họ tên"><input required data-first {...NOT_BLANK} value={u.name} onChange={e => setU({ ...u, name: e.target.value })} /></Field>
          <Field label="Email"><input required type="email" disabled={!!u.id} autoCapitalize="none" value={u.username} onChange={e => setU({ ...u, username: e.target.value })} /></Field>
          <Field label="Quyền" wide><select value={u.role} disabled={only} onChange={e => setU({ ...u, role: e.target.value as Role })}>
            {[...(initial.role === 'admin' ? ['admin' as const] : []), ...CHOICES].map(r => <option key={r} value={r}>{ROLES[r].name}</option>)}
          </select></Field>
          {u.id && !only && <label className="check wide"><input type="checkbox" checked={u.active} onChange={e => setU({ ...u, active: e.target.checked })} />Được phép đăng nhập</label>}
          {save.error}{reset.error}
        </div>
        <footer>
          {u.id && u.id !== user?.id && <DeleteButton label="Cấp mật khẩu tạm mới" sure="Cấp mới, mọi máy bị đăng xuất" busy={busy} onDelete={() => void reset.submit()} />}
          <button className="primary" disabled={busy}>{u.id ? 'Lưu' : 'Tạo tài khoản'}</button>
        </footer>
      </form>
    </Modal>
  );
}
