// Lần đầu mở ứng dụng: vào công ty đã có, hoặc cài cho một công ty mới. Và nâng cấp database khi ứng dụng mới hơn.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ASLEEP, isAsleep } from '../awake';
import { ApiError, APP, CLOUD, DESKTOP } from '../backend';
import type { Restored } from '../backup';
import { useHubMeanwhile } from '../docs';
import { inviteIn, keepInvite, linkOf, refOf, saveLink, type Link } from '../connection';
import { forgetSession } from '../personal';
import { caller } from '../external';
import { hasFullToken, useKeeping, withFullToken } from '../functions';
import * as I from '../install';
import { hold } from '../quiet';
import { backend, enter as open, logout, useStore } from '../store';
import { Field } from '../ui';
import { OpenFile } from './Backup';
import { Panel, useSubmit } from './Gate';
import { NewCompany, TokenField, TokenGuide } from './NewCompany';

export function Start() {
  const [mode, setMode] = useState<'' | 'join' | 'new' | 'forgot' | 'rescue'>('');
  const [from, setFrom] = useState<Restored | null>(null);
  if (mode === 'join') return <Join onBack={() => setMode('')} onForgot={() => setMode('forgot')} />;
  if (mode === 'forgot') return <Forgot onBack={() => setMode('join')} />;
  if (mode === 'rescue' && !from) return (
    <Panel wide title="Dựng lại công ty từ file sao lưu">
      <OpenFile settings={[]} label="Tiếp tục" onOpen={setFrom} />
      <Back onBack={() => setMode('')} />
    </Panel>
  );
  if (mode === 'rescue' && from) return <NewCompany from={from} onBack={() => setFrom(null)} onDone={() => location.reload()} />;
  if (mode === 'new') return <NewCompany onBack={() => setMode('')} onDone={() => location.reload()} />;
  return (
    <Panel title={APP}>
      <div className="choices">
        <button type="button" className="primary" onClick={() => setMode('join')}>Vào công ty đã có</button>
        <button type="button" onClick={() => setMode('new')}>Cài đặt cho công ty mới</button>
        <button type="button" onClick={() => setMode('rescue')}>Dựng lại công ty từ file sao lưu</button>
      </div>
    </Panel>
  );
}
/** Máy chưa nối công ty nào mà còn phiên đăng nhập thì đó là phiên cũ bỏ lại. */
const enter = (link: Link) => { forgetSession(); saveLink(link); location.reload(); };
const Back = ({ busy, onBack }: { busy?: boolean; onBack: () => void }) => <button type="button" className="link" disabled={busy} onClick={onBack}>Quay lại</button>;

/** Không còn máy nào đăng nhập để xem mã công ty: tìm lại bằng tài khoản Supabase đã dùng lúc cài. */
function Forgot({ onBack }: { onBack: () => void }) {
  const [token, setToken] = useState('');
  const [found, setFound] = useState<{ name: string; link: Link }[]>([]);
  const { submit, busy, error } = useSubmit(async () => {
    const list = await I.findCompanies(await caller(token));
    if (list.length === 1) enter(list[0].link); else setFound(list);
  });
  if (found.length) return (
    <Panel title="Chọn công ty">
      <div className="choices">{found.map(x => <button key={x.link.url} type="button" onClick={() => enter(x.link)}>{x.name}</button>)}</div>
      <Back onBack={onBack} />
    </Panel>
  );
  return (
    <Panel wide title="Tìm lại công ty">
      <p>Dùng tài khoản Supabase đã tạo lúc cài đặt. Phần mềm không lưu mã truy cập này.</p>
      <form onSubmit={submit}>
        <TokenGuide />
        <TokenField value={token} onChange={setToken} />
        {error}
        <button className="primary" disabled={busy}>{busy ? 'Đang tìm' : 'Tìm công ty'}</button>
      </form>
      <Back busy={busy} onBack={onBack} />
    </Panel>
  );
}

/** Gantto mở thẳng màn hình này, `children` là phần thêm ở dưới. */
export function Join({ onBack, onForgot, children }: { onBack?: () => void; onForgot?: () => void; children?: ReactNode }) {
  const [code, setCode] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    const link = linkOf(code);
    if (!link) throw new Error('Không thấy mã công ty. Chép lại cả lời mời rồi dán vào đây.');
    const r = await fetch(`${link.url}/auth/v1/settings`, { headers: { apikey: link.key } }).catch(() => null);
    if (r ? r.status === 540 : await isAsleep(link.url, DESKTOP)) throw new Error(ASLEEP);
    if (!r) throw new Error('Không kết nối được. Kiểm tra mạng rồi thử lại.');
    if (r.status === 429 || r.status >= 500) throw new Error('Máy chủ đang bận. Đợi vài phút rồi thử lại.');
    if (!r.ok) throw new Error('Mã công ty không còn dùng được.');
    const mine = inviteIn(code);
    if (mine) keepInvite(mine);
    enter(link);
  });
  return (
    <Panel title="Vào công ty đã có">
      <form onSubmit={submit}>
        <Field label="Dán lời mời hoặc mã công ty"><textarea required autoFocus rows={5} autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={e => setCode(e.target.value)} /></Field>
        {error}
        <button className="primary" disabled={busy}>Tiếp tục</button>
      </form>
      {children}
      {onForgot && <button type="button" className="link" disabled={busy} onClick={onForgot}>Quên mã công ty</button>}
      {onBack && <Back busy={busy} onBack={onBack} />}
    </Panel>
  );
}

const SignOut = () => <button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button>;

/** API của Supabase cần vài giây mới thấy bảng và hàm mới. false là chờ mãi vẫn chưa thấy. */
async function enterUpgraded(here: () => boolean): Promise<boolean> {
  let old = true;
  for (let i = 0; i < 15 && (old = (await (await backend).me()).upgrade); i++) await new Promise(r => setTimeout(r, 1000));
  if (here()) await open(); // đã đăng xuất trong lúc chờ thì thôi
  return !old;
}
/** Nâng cấp bằng mã truy cập đã lưu, xem functions.ts. */
const byToken = (here: () => boolean) => withFullToken(async (call, ref) => I.upgrade(call, ref, await I.sources())).then(() => enterUpgraded(here));
/** Database tự nâng cấp bằng các file đã ký, bản nào cần mã thì dùng mã đã lưu. false là phải dán mã truy cập. */
async function byItself(here: () => boolean): Promise<boolean> {
  const { schemaVersion, upgradeDatabase } = await import('../cloud');
  // Database cũ tới mức chưa có sổ ghi thì phải nâng cấp bằng tay.
  const have = await schemaVersion().catch(e => { if (e instanceof ApiError && e.status === 422) return ''; throw e; });
  const steps = I.selfSteps(have, await I.sources());
  if (!steps) return hasFullToken() && byToken(here);
  // Lần trước nâng cấp xong rồi mới mất mạng thì không còn gì để chạy, chỉ cần vào.
  if (steps.length) await upgradeDatabase(steps);
  return enterUpgraded(here);
}
const RETRY_MS = 60_000;

export function Upgrade() {
  useHubMeanwhile(useStore().user);
  const [token, setToken] = useState(''), kept = useKeeping() === 'full';
  const gone = useRef(false), here = () => !gone.current;
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const [turn, setTurn] = useState(0);
  const [trying, setTrying] = useState(true);
  const [failed, setFailed] = useState(''), [later, setLater] = useState(false);
  useEffect(() => {
    let over = false;
    hold(byItself(here)).then(done => { if (!done && !over) setTrying(false); }, e => {
      if (over) return;
      setFailed(e instanceof Error ? e.message : String(e));
      setTrying(false);
      // Máy lưu hồ sơ thường không có ai ngồi trước, nên mất mạng thì tự thử lại.
      if ((e instanceof ApiError || e instanceof I.InstallError) && (e.status === 0 || e.status >= 500)) setLater(true);
    });
    return () => { over = true; };
  }, [turn]);
  const { submit, busy, error } = useSubmit(async () => {
    await hold(I.upgrade(await caller(token), refOf(CLOUD?.url ?? ''), await I.sources()));
    await enterUpgraded(here);
  });
  const saved = useSubmit(async () => { await hold(byToken(here)); });
  const working = busy || saved.busy, [paste, setPaste] = useState(false);
  // Đang nâng cấp bằng mã thì máy không tự thử chen vào, hai lần chạy cùng lúc là một lần báo hỏng.
  useEffect(() => {
    if (!later || working) return;
    const t = setTimeout(() => { setLater(false); setTurn(n => n + 1); }, RETRY_MS);
    return () => clearTimeout(t);
  }, [later, working]);
  if (trying) return <Panel title="Đang nâng cấp cơ sở dữ liệu" />;
  return (
    <Panel wide title="Nâng cấp cơ sở dữ liệu">
      {failed && !working && !error && !saved.error && <p className="warn" role="alert">{failed}</p>}
      {failed && <button type="button" disabled={working} onClick={() => { setFailed(''); setLater(false); setTrying(true); setTurn(n => n + 1); }}>Thử lại</button>}
      {kept && <button type="button" className="primary" disabled={working} onClick={() => void saved.submit()}>{saved.busy ? 'Đang nâng cấp' : 'Nâng cấp bằng mã đã lưu'}</button>}
      {saved.error}
      {kept && !paste ? <button type="button" className="link" disabled={working} onClick={() => setPaste(true)}>Dán mã khác</button> : <form onSubmit={submit}>
        <TokenGuide />
        <TokenField value={token} onChange={setToken} />
        {error}
        <button className={kept ? undefined : 'primary'} disabled={working}>{busy ? 'Đang nâng cấp' : 'Nâng cấp'}</button>
      </form>}
      <SignOut />
    </Panel>
  );
}

/** Không phải quản trị thì chỉ chờ. */
export function Waiting() {
  return (
    <Panel wide title="Chờ quản trị nâng cấp cơ sở dữ liệu">
      <button type="button" className="primary" onClick={() => void open()}>Thử lại</button>
      <SignOut />
    </Panel>
  );
}
