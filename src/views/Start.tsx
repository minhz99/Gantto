// Lần đầu mở ứng dụng: vào công ty đã có, hoặc cài cho một công ty mới. Và nâng cấp database khi ứng dụng mới hơn.
import { useState } from 'react';
import { DESKTOP, CLOUD } from '../backend';
import { linkOf, refOf, saveLink, type Link } from '../connection';
import * as I from '../install';
import { backend, connect, logout, useStore } from '../store';
import { Field } from '../ui';
import { Panel, useSubmit } from './Gate';

const TOKENS = 'https://supabase.com/dashboard/account/tokens', SIGN_UP = 'https://supabase.com/dashboard/sign-up';
const browse = async (url: string) => { if (DESKTOP) await (await import('@tauri-apps/plugin-opener')).openUrl(url); else window.open(url, '_blank', 'noopener'); };
/** Trong ứng dụng .exe phải gọi qua Rust, vì API quản lý không cho trang web gọi thẳng. */
const caller = async (token: string) => I.apiCall(token.trim(), DESKTOP ? (await import('@tauri-apps/plugin-http')).fetch : (...a) => fetch(...a));

function Token({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <>
      <Field label="Mã truy cập Supabase"><input required type="password" autoComplete="off" placeholder="sbp_..." value={value} onChange={e => onChange(e.target.value)} /></Field>
      <div className="row"><button type="button" onClick={() => void browse(TOKENS)}>Lấy mã truy cập</button></div>
    </>
  );
}

export function Start() {
  const [mode, setMode] = useState<'' | 'join' | 'new'>('');
  if (mode === 'join') return <Join onBack={() => setMode('')} />;
  if (mode === 'new') return <NewCompany onBack={() => setMode('')} />;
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

function NewCompany({ onBack }: { onBack: () => void }) {
  const [token, setToken] = useState('');
  const [found, setFound] = useState<{ projects: I.Remote[]; orgs: { slug: string; name: string }[] } | null>(null);
  const [target, setTarget] = useState(''); // rỗng là tạo mới
  const [org, setOrg] = useState('');
  const [company, setCompany] = useState('');
  const [admin, setAdmin] = useState<I.Admin>({ name: '', email: '', password: '' });
  const [again, setAgain] = useState('');
  const [step, setStep] = useState<I.StepName | null>(null);
  const [link, setLink] = useState<Link | null>(null);

  const look = useSubmit(async () => {
    const call = await caller(token);
    const [projects, orgs] = await Promise.all([I.projects(call), I.organizations(call)]);
    if (!orgs.length) throw new Error('Tài khoản Supabase này chưa có tổ chức nào.');
    setOrg(orgs[0].slug);
    setFound({ projects, orgs });
  });
  const run = useSubmit(async () => {
    if (admin.password !== again) throw new Error('Hai lần nhập mật khẩu không giống nhau.');
    try {
      const done = await I.setUp({ target: target ? { ref: target } : { name: company.trim(), organization: org }, admin },
        { call: await caller(token), sources: await I.sources(), send: (...a) => fetch(...a), on: setStep },
        ref => { setTarget(ref); setFound(f => f && { ...f, projects: [...f.projects, { ref, name: company.trim(), status: '' }] }); });
      saveLink(done);
      setToken('');
      setLink(done);
    } catch (e) { setStep(null); throw e; }
  });

  if (link) return (
    <Panel title="Đã cài xong">
      <button type="button" className="primary" onClick={() => location.reload()}>Đăng nhập</button>
      <button type="button" onClick={() => void browse(TOKENS)}>Xoá mã truy cập trên Supabase</button>
    </Panel>
  );
  if (!found) return (
    <Panel title="Cài đặt cho công ty mới">
      <form onSubmit={look.submit}>
        <button type="button" onClick={() => void browse(SIGN_UP)}>Tạo tài khoản Supabase</button>
        <Token value={token} onChange={setToken} />
        {look.error}
        <button className="primary" disabled={look.busy}>Tiếp tục</button>
      </form>
      <Back onBack={onBack} />
    </Panel>
  );
  if (step) {
    const names = (Object.keys(I.STEPS) as I.StepName[]).filter(s => s !== 'project' || !target || step === 'project');
    return (
      <Panel title="Đang cài đặt">
        <ol className="progress" aria-live="polite">{names.map(s => (
          <li key={s} className={s === step ? 'now' : names.indexOf(s) < names.indexOf(step) ? 'done' : ''}>{I.STEPS[s]}</li>
        ))}</ol>
      </Panel>
    );
  }
  return (
    <Panel title="Cài đặt cho công ty mới">
      <form onSubmit={run.submit}>
        <Field label="Dự án Supabase"><select value={target} onChange={e => setTarget(e.target.value)}>
          <option value="">Tạo dự án mới</option>
          {found.projects.map(p => <option key={p.ref} value={p.ref}>{p.name}</option>)}
        </select></Field>
        {!target && <>
          <Field label="Tên công ty"><input required value={company} onChange={e => setCompany(e.target.value)} /></Field>
          {found.orgs.length > 1 && <Field label="Tổ chức trên Supabase"><select value={org} onChange={e => setOrg(e.target.value)}>{found.orgs.map(o => <option key={o.slug} value={o.slug}>{o.name}</option>)}</select></Field>}
        </>}
        <h2>Tài khoản quản trị</h2>
        <Field label="Họ tên"><input required autoComplete="name" value={admin.name} onChange={e => setAdmin({ ...admin, name: e.target.value })} /></Field>
        <Field label="Email"><input required type="email" autoComplete="username" value={admin.email} onChange={e => setAdmin({ ...admin, email: e.target.value })} /></Field>
        <Field label="Mật khẩu, ít nhất 10 ký tự"><input required type="password" minLength={10} autoComplete="new-password" value={admin.password} onChange={e => setAdmin({ ...admin, password: e.target.value })} /></Field>
        <Field label="Nhập lại mật khẩu"><input required type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
        {run.error}
        <button className="primary" disabled={run.busy}>Cài đặt</button>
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
    <Panel title={user?.role === 'admin' ? 'Nâng cấp cơ sở dữ liệu' : 'Chờ quản trị nâng cấp cơ sở dữ liệu'}>
      {user?.role === 'admin' && CLOUD?.target === 'app' ? (
        <form onSubmit={submit}>
          <Token value={token} onChange={setToken} />
          {error}
          <button className="primary" disabled={busy}>{busy ? 'Đang nâng cấp' : 'Nâng cấp'}</button>
        </form>
      ) : <button type="button" className="primary" onClick={() => void connect()}>Thử lại</button>}
      <button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button>
    </Panel>
  );
}
