import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import '../account.css';
import { App } from '../App';
import { today } from '../logic';
import { makeSeed } from '../seed';
import { APP, CLOUD, DESKTOP, WRONG_PASSWORD } from '../backend';
import { forgetLink, inviteIn, linkOf, takeInvite } from '../connection';
import { MIN_PASSWORD } from '../install';
import { browse, projectPage, RELEASES } from '../external';
import { forgetSession, store, touch, useStored } from '../personal';
import { hold } from '../quiet';
import { backend, enter, logout, readLocal, REMOTE, replaceAll, useStore } from '../store';
import type { Db } from '../types';
import { Field, secondClick, useReturn } from '../ui';
import { Preview } from './Preview';
import { Recover } from './Recover';
import { Join, Start, Upgrade, Waiting } from './Start';
import { NewCompanyInAdmin, ToAdmin } from './ToAdmin';
import { drafting, UpdateButton } from './Update';

/** Vào bằng lời mời thì không phải gõ lại mật khẩu tạm lúc đặt mật khẩu mới. Chỉ nằm trong bộ nhớ. */
let temporary = '';

/** Công ty đã chọn Bắt đầu trống trên máy này. */
const STARTED = 'quan-ly-du-an/bat-dau-trong';
export function Gate() {
  const now = useStore(), id = now.user?.id ?? '';
  const started = useStored(STARTED) === (CLOUD?.url ?? '-');
  /** Người đang mở trang, và trang của họ có phải nằm chờ dưới màn hình Đăng nhập không. */
  const [open, setOpen] = useState(''), [covered, setCovered] = useState(false);
  useEffect(() => { if (now.user && !now.user.mustChange) temporary = ''; }, [now.user]);
  const held = !!id && open === id, door = REMOTE ? doorOf(now, started, held ? () => void enter() : () => location.reload()) : null, out = !!door;
  // Phải xét lúc trang còn nguyên và màn hình Đăng nhập chưa lấy mất con trỏ. Cả hai lần vẽ xong trước khi người dùng thấy.
  useLayoutEffect(() => {
    if (out && open === id && id && drafting()) return setCovered(true);
    setCovered(false);
    setOpen(out ? '' : id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ xét lúc vừa ra khỏi trang, đổi người hoặc vừa vào lại
  }, [out, id]);
  if (!REMOTE) return __PREVIEW__ ? <Preview /> : <App />;
  return <>{(!door || held) && <App key={id} />}{!door ? null : !held ? door : covered && <Cover>{door}</Cover>}</>;
}

/** Che kín trang đang mở. Vào lại đúng tài khoản thì phần đang gõ còn nguyên. */
function Cover({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const show = () => { if (ref.current && !ref.current.open) ref.current.showModal(); };
  useReturn();
  useEffect(show, []);
  return <dialog ref={ref} className="lock cover" aria-label="Đăng nhập" onCancel={e => { if (e.target === ref.current) e.preventDefault(); }} onClose={e => { if (e.target === ref.current) show(); }}
    onKeyDown={e => { if (e.key === 'Escape') e.preventDefault(); }}>{children}</dialog>;
}

/** Quyết định hiện gì trước khi vào phần mềm: chọn công ty, đăng nhập, đổi mật khẩu, chọn dữ liệu ban đầu. Vào được thì trả về null. */
function doorOf({ phase, user, db, unsaved, asleep }: ReturnType<typeof useStore>, started: boolean, again: () => void): ReactNode {
  if (!CLOUD?.url) return __EDITION__ === 'staff' ? <Join><NewCompanyInAdmin /></Join> : <Start />;
  if (phase === 'loading') return <Panel title="Đang mở..." />;
  if (phase === 'unreachable' && asleep) return (
    <Panel title="Supabase đang tạm dừng">
      {__EDITION__ === 'staff' ? <p>Dữ liệu vẫn còn. Báo người quản trị mở Gantto Admin để bật lại.</p>
        : <p>Dữ liệu vẫn còn. Mở trang Supabase, bấm <b>Resume project</b> rồi đợi vài phút.</p>}
      {__EDITION__ !== 'staff' && <button type="button" className="primary" onClick={() => void browse(projectPage())}>Mở trang Supabase</button>}
      <button type="button" onClick={again}>Thử lại</button>
      <OtherCompany key="doi-cong-ty" />
    </Panel>
  );
  if (phase === 'unreachable') return (
    <Panel title="Không kết nối được máy chủ">
      <p>Kiểm tra mạng rồi thử lại.</p>
      <p>Mạng vẫn tốt thì có thể Supabase đã tạm dừng vì lâu không ai dùng. Người quản trị mở trang Supabase, chọn dự án rồi bấm <b>Resume project</b>. Dữ liệu vẫn còn.</p>
      <button type="button" className="primary" onClick={again}>Thử lại</button>
      {__EDITION__ !== 'staff' && <button type="button" onClick={() => void browse(projectPage())}>Mở trang Supabase</button>}
      <OtherCompany key="doi-cong-ty" />
    </Panel>
  );
  if (__EDITION__ === 'staff' && phase !== 'login' && user?.role === 'admin') return <ToAdmin />;
  if (__EDITION__ === 'admin' && phase !== 'login' && user && user.role !== 'admin' && !user.heir) return <NotAdmin />;
  if (phase === 'busy') return <Busy />;
  if (phase === 'upgrade') return __EDITION__ !== 'staff' && user?.role === 'admin' && CLOUD.target === 'app' ? <Upgrade /> : <Waiting />;
  if (phase === 'login' || !user) return <Login unsaved={unsaved} />;
  if (user.mustChange) return <FirstPassword title={user.heir ? 'Nhận quyền quản trị' : 'Đặt mật khẩu mới'} />;
  if (!started && user.role !== 'dieuphoi' && !db.people.length && !db.projects.length) {
    return __EDITION__ !== 'staff' && user.role === 'admin' ? <FirstData onStart={() => store(STARTED, CLOUD?.url ?? '-')} />
      : <Panel title="Chưa có dữ liệu"><button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button></Panel>;
  }
  return null;
}

/** Đang đổi thì chưa đăng xuất được: máy chủ vẫn đổi mật khẩu mà người dùng không biết, còn mật khẩu tạm thì hết dùng. */
function FirstPassword({ title }: { title: string }) {
  const [busy, setBusy] = useState(false);
  return <Panel title={title}><PasswordForm known={temporary} onBusy={setBusy} onDone={() => { temporary = ''; void enter(); }} /><button type="button" className="link" disabled={busy} onClick={() => void logout()}>Đăng xuất</button></Panel>;
}

/** Phiên đăng nhập đi cùng công ty. Còn sót lại thì người dán lời mời sau đó vào thẳng bằng tài khoản của người trước. */
const leaveCompany = () => { forgetSession(); forgetLink(); location.reload(); };
/** Supabase của công ty có thể đã bị xoá hẳn, lúc đó máy phải nối sang công ty khác hoặc dựng lại công ty được. Cũng có thể chỉ là mất mạng nên hỏi lại trước. */
function OtherCompany() {
  const [ask, setAsk] = useState<boolean | null>(null);
  if (!DESKTOP) return null;
  if (!ask) return <button type="button" className="link" autoFocus={ask === false} onClick={() => setAsk(true)}>Đổi công ty</button>;
  return <>
    <p className="warn" role="alert">Máy này sẽ thôi nối với công ty đang dùng. Muốn vào lại thì cần lời mời.</p>
    <div className="row"><button type="button" className="danger solid" onClick={e => { if (!secondClick(e)) leaveCompany(); }}>Đổi công ty</button><button type="button" autoFocus onClick={() => setAsk(false)}>Giữ lại</button></div>
  </>;
}

/** Tài khoản quản trị đang mở ở máy khác. */
function Busy() {
  const { other } = useStore();
  const { submit, busy, error } = useSubmit(async () => { await (await backend).takeSeat(); await enter(); });
  return (
    <Panel title="Tài khoản quản trị đang mở ở máy khác">
      <p>Máy đang dùng: <b>{other}</b></p>
      <p>Chuyển sang máy này thì máy kia bị đăng xuất, thôi nhận hồ sơ và thôi tự sao lưu.</p>
      {error}
      <button type="button" className="primary" disabled={busy} onClick={() => void submit()}>Chuyển sang máy này</button>
      <button type="button" className="link" disabled={busy} onClick={() => void logout()}>Đăng xuất</button>
    </Panel>
  );
}

/** Nhân viên mở nhầm Gantto Admin. */
function NotAdmin() {
  return (
    <Panel title="Tài khoản này dùng Gantto">
      <p>Gantto Admin chỉ dành cho tài khoản quản trị.</p>
      <button type="button" className="primary" onClick={() => void logout()}>Đăng nhập tài khoản khác</button>
      <button type="button" onClick={() => void browse(RELEASES)}>Tải Gantto</button>
    </Panel>
  );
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
  /** Nút gửi bị khoá trong lúc chờ nên con trỏ rơi về đầu trang. Chờ xong mà nút còn đó thì trả con trỏ về. */
  const stood = useRef<Element | null>(null);
  useEffect(() => {
    const at = stood.current;
    if (busy || !at) return;
    stood.current = null;
    if (at instanceof HTMLElement && at.isConnected && document.activeElement === document.body) at.focus();
  }, [busy]);
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    stood.current = document.activeElement;
    setBusy(true);
    setError('');
    try { await hold(send()); } catch (x) { setError(x instanceof Error ? x.message : 'Có lỗi, hãy thử lại.'); }
    setBusy(false);
  };
  return { submit, busy, error: error && <p className="warn wide" role="alert">{error}</p>, setError };
}

/** Tải lúc mở trang mà hỏng thì báo lỗi kèm nút thử lại. Đang thử lại thì nút vẫn còn, để con trỏ không rơi về đầu trang. */
export function LoadError({ load: { submit, busy, error } }: { load: ReturnType<typeof useSubmit> }) {
  const [again, setAgain] = useState(false);
  if (!error && !(again && busy)) return null;
  return <>{error}<div className="row"><button type="button" disabled={busy} onClick={() => { setAgain(true); void submit().then(() => setAgain(false)); }}>Thử lại</button></div></>;
}

function Login({ unsaved }: { unsaved: number }) {
  const { other, ended } = useStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [lost, setLost] = useState(false);
  const signIn = async (email: string, secret: string) => {
    await (await backend).login(email, secret);
    temporary = secret;
    touch();
    await enter();
  };
  const { submit, busy, error, setError } = useSubmit(() => signIn(username, password));
  const [invited] = useState(takeInvite);
  const first = useSubmit(async () => {
    if (!invited) return;
    setUsername(invited.email);
    setPassword(invited.password);
    await signIn(invited.email, invited.password);
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- thư mời chỉ dùng một lần, lúc mở trang
  useEffect(() => { if (invited) void first.submit(); }, [invited]);
  if (__EDITION__ !== 'staff' && lost) return <Recover onBack={() => setLost(false)} />;
  return (
    <Panel title={APP}>
      {other && <p className="warn">Tài khoản quản trị đã chuyển sang máy {other}.</p>}
      {ended && !other && <p className="warn" role="alert">Tài khoản đã bị đăng xuất khỏi máy này từ nơi khác, hoặc phiên đã hết hạn.</p>}
      {unsaved > 0 && <p className="warn">Còn {unsaved} thay đổi chưa lưu. Đăng nhập lại đúng tài khoản cũ để lưu tiếp.</p>}
      <form onSubmit={submit} onPaste={e => {
        const found = inviteIn(e.clipboardData.getData('text'));
        if (!found) return;
        e.preventDefault();
        const to = linkOf(e.clipboardData.getData('text'));
        if (to && to.url !== CLOUD?.url) return setError('Lời mời này của công ty khác.');
        setError('');
        setUsername(found.email);
        setPassword(found.password);
      }}>
        <Field label="Email"><input required autoFocus type="email" autoComplete="username" autoCapitalize="none" value={username} onChange={e => setUsername(e.target.value)} /></Field>
        <Field label="Mật khẩu"><input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        {error || (!busy && first.error)}
        <button className="primary" disabled={busy || first.busy}>Đăng nhập</button>
      </form>
      {__EDITION__ !== 'staff' && CLOUD?.target === 'app' && <button type="button" className="link" onClick={() => setLost(true)}>Quản trị quên mật khẩu</button>}
      <OtherCompany />
    </Panel>
  );
}

export function PasswordForm({ known = '', onDone, onBusy }: { known?: string; onDone: () => void; onBusy?: (busy: boolean) => void }) {
  const [current, setCurrent] = useState(known), [ask, setAsk] = useState(!known);
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    if (next !== again) throw new Error('Hai lần nhập mật khẩu mới không giống nhau.');
    onBusy?.(true);
    try { await (await backend).password(current, next); } catch (e) {
      // Mật khẩu tạm vừa được cấp lại: cái đang nhớ không còn đúng, hiện ô để gõ cái mới.
      if (!ask && e instanceof Error && e.message === WRONG_PASSWORD) { setAsk(true); setCurrent(''); }
      throw e;
    } finally { onBusy?.(false); }
    onDone();
  });
  return (
    <form onSubmit={submit}>
      {ask && <Field label="Mật khẩu hiện tại"><input required autoFocus type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} /></Field>}
      <Field label={`Mật khẩu mới, ít nhất ${MIN_PASSWORD} ký tự`}><input required autoFocus={!!known} type="password" minLength={MIN_PASSWORD} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} /></Field>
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
  return (
    <Panel title="Bắt đầu với dữ liệu nào?">
      <div className="choices">
        {local && <button type="button" className="primary" onClick={() => replaceAll(keep(local))}>Dùng dữ liệu đã nhập trong trình duyệt này
          <small>{local.projects.length} dự án, {local.people.length} người, {local.assignments.length} lượt phân công</small></button>}
        <button type="button" onClick={onStart}>Bắt đầu trống</button>
        <button type="button" onClick={() => replaceAll(keep(makeSeed(today())))}>Dùng dữ liệu mẫu</button>
      </div>
    </Panel>
  );
}
