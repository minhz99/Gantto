import { useState, type FormEvent, type ReactNode } from 'react';
import '../account.css';
import { App } from '../App';
import { today } from '../logic';
import { makeSeed } from '../seed';
import { api, connect, logout, readLocal, REMOTE, replaceAll, useStore } from '../store';
import { Field } from '../ui';
import { ImportOld } from './ImportOld';

/** Quyết định hiện gì trước khi vào phần mềm: tạo quản trị, đăng nhập, đổi mật khẩu, chọn dữ liệu ban đầu. */
export function Gate() {
  const { phase, user, db, unsaved } = useStore();
  const [started, setStarted] = useState(false);
  if (!REMOTE) return <App />;
  if (phase === 'loading') return <Panel title="Đang mở..." />;
  if (phase === 'unreachable') return <Panel title="Không kết nối được máy chủ"><p>Kiểm tra cửa sổ chạy phần mềm còn mở không. Trang sẽ tự thử lại.</p></Panel>;
  if (phase === 'setup-elsewhere') return <Panel title="Phần mềm chưa có tài khoản"><p>Hãy mở phần mềm ngay trên máy đang chạy nó để tạo tài khoản quản trị đầu tiên.</p></Panel>;
  if (phase === 'setup') return <Setup />;
  if (phase === 'login' || !user) return <Login unsaved={unsaved} />;
  if (user.mustChange) return (
    <Panel title="Đặt mật khẩu mới"><p>Bạn đang dùng mật khẩu tạm. Hãy đặt mật khẩu của riêng bạn để tiếp tục.</p>
      <PasswordForm onDone={() => void connect()} /><button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button></Panel>
  );
  if (!started && !db.people.length && !db.projects.length) {
    return user.role === 'admin' ? <FirstData onStart={() => setStarted(true)} />
      : <Panel title="Chưa có dữ liệu"><p>Quản trị chưa nhập dữ liệu. Trang sẽ tự cập nhật khi có.</p></Panel>;
  }
  return <App />;
}

function Panel({ title, children }: { title: string; children?: ReactNode }) {
  return <main className="gate"><section className="panel"><h1>{title}</h1>{children}</section></main>;
}

/** Gửi biểu mẫu và hiện lỗi máy chủ trả về. */
export function useSubmit(send: () => Promise<void>) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try { await send(); } catch (x) { setError(x instanceof Error ? x.message : 'Có lỗi, hãy thử lại.'); }
    setBusy(false);
  };
  return { submit, busy, error: error && <p className="warn wide" role="alert">{error}</p>, setError };
}

function Setup() {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    if (password !== again) throw new Error('Hai lần nhập mật khẩu không giống nhau.');
    await api('POST', '/api/setup', { name, username, password });
    await connect();
  });
  return (
    <Panel title="Tạo tài khoản quản trị">
      <p>Đây là lần chạy đầu tiên. Tài khoản này sẽ tạo tài khoản cho những người khác.</p>
      <form onSubmit={submit}>
        <Field label="Họ tên"><input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Tên đăng nhập"><input required autoComplete="username" autoCapitalize="none" value={username} onChange={e => setUsername(e.target.value)} /></Field>
        <Field label="Mật khẩu, ít nhất 8 ký tự"><input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <Field label="Nhập lại mật khẩu"><input required type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
        {error}
        <button className="primary" disabled={busy}>Tạo tài khoản</button>
      </form>
    </Panel>
  );
}

function Login({ unsaved }: { unsaved: number }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    await api('POST', '/api/login', { username, password });
    await connect();
  });
  return (
    <Panel title="Quản lý dự án">
      {unsaved > 0 && <p className="warn">Còn {unsaved} thay đổi chưa lưu. Đăng nhập lại đúng tài khoản cũ để lưu tiếp.</p>}
      <form onSubmit={submit}>
        <Field label="Tên đăng nhập"><input required autoFocus autoComplete="username" autoCapitalize="none" value={username} onChange={e => setUsername(e.target.value)} /></Field>
        <Field label="Mật khẩu"><input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {error}
        <button className="primary" disabled={busy}>Đăng nhập</button>
      </form>
      <p className="hint">Quên mật khẩu thì nhờ quản trị cấp lại.</p>
    </Panel>
  );
}

export function PasswordForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    if (next !== again) throw new Error('Hai lần nhập mật khẩu mới không giống nhau.');
    await api('POST', '/api/password', { current, next });
    onDone();
  });
  return (
    <form onSubmit={submit}>
      <Field label="Mật khẩu hiện tại"><input required type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} /></Field>
      <Field label="Mật khẩu mới, ít nhất 8 ký tự"><input required type="password" minLength={8} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} /></Field>
      <Field label="Nhập lại mật khẩu mới"><input required type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
      {error}
      <button className="primary" disabled={busy}>Đổi mật khẩu</button>
    </form>
  );
}

function FirstData({ onStart }: { onStart: () => void }) {
  const [local] = useState(readLocal);
  const [excel, setExcel] = useState(false);
  return (
    <Panel title="Bắt đầu với dữ liệu nào?">
      <div className="choices">
        {local && <button type="button" className="primary" onClick={() => replaceAll(local)}>Dùng dữ liệu đã nhập trong trình duyệt này
          <small>{local.projects.length} dự án, {local.people.length} người, {local.assignments.length} lượt phân công. Bản trong trình duyệt vẫn được giữ.</small></button>}
        <button type="button" onClick={() => setExcel(true)}>Nhập từ hai file Excel cũ<small>File quản lý dự án và file trực thứ 7. Được xem trước khi nhập.</small></button>
        <button type="button" onClick={onStart}>Bắt đầu trống<small>Tự thêm người ở trang Nhân sự rồi thêm dự án.</small></button>
        <button type="button" onClick={() => replaceAll(makeSeed(today()))}>Dùng dữ liệu mẫu<small>Người và công ty đều là giả, để tập dùng.</small></button>
      </div>
      {excel && <ImportOld onClose={() => setExcel(false)} />}
    </Panel>
  );
}
