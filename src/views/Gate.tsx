import { useState, type FormEvent, type ReactNode } from 'react';
import '../account.css';
import { App } from '../App';
import { today } from '../logic';
import { makeSeed } from '../seed';
import { CLOUD, DESKTOP } from '../backend';
import { forgetLink } from '../connection';
import { browse, DASHBOARD } from '../external';
import { backend, connect, logout, readLocal, REMOTE, replaceAll, useStore, VIEW_ONLY } from '../store';
import type { Db } from '../types';
import { Field } from '../ui';
import { ImportOld } from './ImportOld';
import { Preview } from './Preview';
import { Start, Upgrade } from './Start';
import { Tv } from './Tv';
import { UpdateButton } from './Update';

/** Quyết định hiện gì trước khi vào phần mềm: tạo quản trị, đăng nhập, đổi mật khẩu, chọn dữ liệu ban đầu. */
export function Gate() {
  const { phase, user, db, unsaved } = useStore();
  const [started, setStarted] = useState(false);
  if (!REMOTE) return __PREVIEW__ ? <Preview /> : <App />;
  if (CLOUD && !CLOUD.url) return <Start />;
  if (phase === 'loading') return <Panel title="Đang mở..." />;
  if (phase === 'unreachable') return (
    <Panel title="Không kết nối được máy chủ">
      <p>Kiểm tra mạng rồi thử lại.</p>
      {CLOUD && <p>Mạng vẫn tốt thì có thể Supabase đã tạm dừng vì lâu không ai dùng. Người quản trị mở trang Supabase, chọn dự án rồi bấm <b>Resume project</b>. Dữ liệu vẫn còn.</p>}
      <button type="button" className="primary" onClick={() => location.reload()}>Thử lại</button>
      {CLOUD && <button type="button" onClick={() => void browse(DASHBOARD)}>Mở trang Supabase</button>}
    </Panel>
  );
  if (phase === 'setup-elsewhere') return <Panel title="Phần mềm chưa có tài khoản" />;
  if (phase === 'setup') return <Setup />;
  if (phase === 'upgrade') return <Upgrade />;
  if (phase === 'login' || !user) return <Login unsaved={unsaved} />;
  if (user.mustChange) return (
    <Panel title="Đặt mật khẩu mới"><PasswordForm onDone={() => void connect()} /><button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button></Panel>
  );
  if (VIEW_ONLY) return <Tv />;
  if (!started && !db.people.length && !db.projects.length) {
    return user.role === 'admin' ? <FirstData onStart={() => setStarted(true)} />
      : <Panel title="Chưa có dữ liệu" />;
  }
  return <App />;
}

export function Panel({ title, children, wide }: { title: string; children?: ReactNode; wide?: boolean }) {
  const { unsaved } = useStore();
  return <main className={wide ? 'gate setup' : 'gate'}><section className="panel"><h1>{title}</h1>{children}
    {DESKTOP && <UpdateButton admin={false} unsaved={unsaved > 0} signedIn={false} />}
  </section></main>;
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
    await (await backend).setup(name, username, password);
    await connect();
  });
  return (
    <Panel title="Tạo tài khoản quản trị">
      <form onSubmit={submit}>
        <Field label="Họ tên"><input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Tên đăng nhập"><input required autoComplete="username" autoCapitalize="none" value={username} onChange={e => setUsername(e.target.value)} /></Field>
        <Field label="Mật khẩu, ít nhất 10 ký tự"><input required type="password" minLength={10} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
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
    await (await backend).login(username, password);
    await connect();
  });
  return (
    <Panel title="Quản lý dự án">
      {unsaved > 0 && <p className="warn">Còn {unsaved} thay đổi chưa lưu. Đăng nhập lại đúng tài khoản cũ để lưu tiếp.</p>}
      <form onSubmit={submit}>
        <Field label={CLOUD ? 'Email' : 'Tên đăng nhập'}><input required autoFocus type={CLOUD ? 'email' : 'text'} autoComplete="username" autoCapitalize="none" value={username} onChange={e => setUsername(e.target.value)} /></Field>
        <Field label="Mật khẩu"><input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {error}
        <button className="primary" disabled={busy}>Đăng nhập</button>
      </form>
      {DESKTOP && <button type="button" className="link" onClick={() => { forgetLink(); location.reload(); }}>Đổi công ty</button>}
    </Panel>
  );
}

export function PasswordForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    if (next !== again) throw new Error('Hai lần nhập mật khẩu mới không giống nhau.');
    await (await backend).password(current, next);
    onDone();
  });
  return (
    <form onSubmit={submit}>
      <Field label="Mật khẩu hiện tại"><input required type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} /></Field>
      <Field label="Mật khẩu mới, ít nhất 10 ký tự"><input required type="password" minLength={10} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} /></Field>
      <Field label="Nhập lại mật khẩu mới"><input required type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
      {error}
      <button className="primary" disabled={busy}>Đổi mật khẩu</button>
    </form>
  );
}

function FirstData({ onStart }: { onStart: () => void }) {
  const { settings } = useStore().db;
  const [local] = useState(readLocal);
  /** Công ty đã có cài đặt thì giữ, không lấy theo dữ liệu chọn ở đây. */
  const keep = (d: Db): Db => (settings.length ? { ...d, settings } : d);
  const [excel, setExcel] = useState(false);
  return (
    <Panel title="Bắt đầu với dữ liệu nào?">
      <div className="choices">
        {local && <button type="button" className="primary" onClick={() => replaceAll(keep(local))}>Dùng dữ liệu đã nhập trong trình duyệt này
          <small>{local.projects.length} dự án, {local.people.length} người, {local.assignments.length} lượt phân công</small></button>}
        <button type="button" onClick={() => setExcel(true)}>Nhập từ hai file Excel cũ</button>
        <button type="button" onClick={onStart}>Bắt đầu trống</button>
        <button type="button" onClick={() => replaceAll(keep(makeSeed(today())))}>Dùng dữ liệu mẫu</button>
      </div>
      {excel && <ImportOld onClose={() => setExcel(false)} />}
    </Panel>
  );
}
