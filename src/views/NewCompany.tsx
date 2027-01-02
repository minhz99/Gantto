// Cài đặt cho công ty mới, viết cho người chưa từng biết Supabase: mỗi màn hình một việc.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import '../setup.css';
import type { Restored } from '../backup';
import { codeOf, saveLink, type Link } from '../connection';
import { browse, caller, SIGN_UP, TOKENS } from '../external';
import * as I from '../install';
import { fakeCall, fakeSend, quickWait, SAMPLE_TOKEN } from '../preview';
import { invite } from '../invite';
import { inviteAgain, revive, type Invited } from '../revive';
import { Copy, Field, NOT_BLANK } from '../ui';
import { useSubmit } from './Gate';
import { CopyShot, DeleteShot, GenerateShot, LegacyShot, NewTokenShot, SignUpShot } from './Shots';

const PAGES = ['Tài khoản Supabase', 'Mã truy cập', 'Công ty của bạn', 'Cài đặt'];

function Page({ at, title, children }: { at: number; title: string; children: ReactNode }) {
  return (
    <main className="gate setup"><section className="panel">
      <ol className="setup-steps" aria-label="Các bước">{PAGES.map((p, i) => (
        <li key={p} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><i>{i < at ? '✓' : i + 1}</i><span>{p}</span></li>
      ))}</ol>
      <h1>{title}</h1>
      {children}
    </section></main>
  );
}
const Open = ({ url, children }: { url: string; children: ReactNode }) => <button type="button" className="open" onClick={() => void browse(url)}>{children} ↗</button>;

/** Các bước lấy mã truy cập, dùng chung cho lúc cài mới và lúc nâng cấp. `forever`: mã để lưu lại nên không đặt hạn. */
export function TokenGuide({ forever }: { forever?: boolean }) {
  const name = forever ? 'gantto' : 'cai dat', expires = forever ? 'Never' : '24 hours';
  return (
    <ol className="how">
      <li><div>Mở trang mã truy cập, đăng nhập nếu được hỏi.<Open url={TOKENS}>Mở trang mã truy cập</Open></div></li>
      <li><div>Bấm <b>Generate new token</b>.</div><NewTokenShot /></li>
      <li><div>Ô <b>Name</b> gõ <b>{name}</b>. Ô <b>Expires in</b> chọn <b>{expires}</b>. Rồi bấm dòng chữ <b>Create legacy token</b>.</div><LegacyShot name={name} expires={expires} /></li>
      <li><div>Khung đổi sang dạng ngắn, có cảnh báo màu vàng. Đó là bình thường. Bấm <b>Generate token</b> ở góc dưới.</div><GenerateShot /></li>
      <li><div>Bấm <b>Copy</b>. Mã chỉ hiện một lần, lỡ đóng thì tạo mã khác.</div><CopyShot /></li>
    </ol>
  );
}

function Invites({ list, code, redo }: { list: Invited[]; code: string; redo: ReturnType<typeof useSubmit> }) {
  if (!list.length) return <p>File sao lưu này không kèm danh sách tài khoản. Vào trang <b>Tài khoản</b> để thêm từng người.</p>;
  const good = list.filter(x => x.password);
  return (
    <>
      <div className="scroll"><table className="invites">
        <thead><tr><th>Họ tên</th><th>Email</th><th>Mật khẩu tạm</th><th /></tr></thead>
        <tbody>{list.map(({ staff: s, password, error }) => (
          <tr key={s.username}><td className="name">{s.name}</td><td>{s.username}</td><td>{password || <span className="red">{error}</span>}</td><td>{password && <Copy label="Chép" text={invite(s, password, code)} />}</td></tr>
        ))}</tbody>
      </table></div>
      {redo.error}
      {good.length < list.length && <button type="button" disabled={redo.busy} onClick={() => void redo.submit()}>{redo.busy ? 'Đang thử lại' : 'Thử lại'}</button>}
      {good.length > 1 && <Copy label="Chép tất cả lời mời" text={good.map(x => invite(x.staff, x.password, code)).join('\n\n')} />}
    </>
  );
}

export function TokenField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Field label="Dán mã vào đây (Ctrl+V)"><input required data-unsaved={!!value || undefined} type="password" autoComplete="off" placeholder="sbp_..." value={value} onChange={e => onChange(e.target.value)} /></Field>;
}

/** Lần cài dở dang, giữ qua lần tải lại trang hay đóng phần mềm, để không tạo thêm dự án cùng tên. Chỉ có tên và mã dự án, không có mã truy cập. */
const HALF = 'quan-ly-du-an/cai-do-dang';
interface Half { tried?: I.Tried | null; ref?: string; name?: string }
const halfway = (): Half => { try { return JSON.parse(localStorage.getItem(HALF) ?? '{}') as Half; } catch { return {}; } };
const keepHalf = (h: Half) => (h.tried || h.ref ? localStorage.setItem(HALF, JSON.stringify(h)) : localStorage.removeItem(HALF));
/** Như useRef, kèm ghi xuống máy. */
const keptTried = () => { let now: I.Tried | null = null; return { get current() { return now; }, set current(t) { now = t; keepHalf(t ? { tried: t } : {}); } }; };

/** `from`: dựng lại công ty từ file sao lưu, cài xong thì đưa dữ liệu và tài khoản vào luôn. */
export function NewCompany({ from, onBack, onDone }: { from?: Restored; onBack: () => void; onDone: () => void }) {
  const boss = from?.staff.find(x => x.role === 'admin');
  const [page, setPage] = useState(0);
  const [token, setToken] = useState('');
  const [found, setFound] = useState<{ projects: I.Remote[]; orgs: { slug: string; name: string }[] }>({ projects: [], orgs: [] });
  const [target, setTarget] = useState(''); // rỗng là tạo mới
  const [org, setOrg] = useState('');
  const [company, setCompany] = useState('');
  const [admin, setAdmin] = useState<I.Admin>({ name: boss?.name ?? '', email: boss?.username ?? '', password: '' });
  const [invited, setInvited] = useState<Invited[]>([]);
  const [again, setAgain] = useState('');
  const [step, setStep] = useState<I.StepName | null>(null);
  const [link, setLink] = useState<Link | null>(null);
  const [tried] = useState(keptTried), looked = useRef('');
  const installing = step !== null;
  useEffect(() => { window.scrollTo(0, 0); }, [page, installing, link]);
  const connectTo = async () => (__PREVIEW__ ? fakeCall(token) : caller(token));

  const look = useSubmit(async () => {
    if (!token.trim().startsWith('sbp_')) throw new Error('Đây chưa phải mã truy cập. Mã đúng bắt đầu bằng sbp_. Quay lại trang Supabase, bấm Copy rồi dán lại.');
    const call = await connectTo();
    const [projects, orgs] = await Promise.all([I.projects(call), I.organizations(call)]);
    const half = looked.current ? {} : halfway();
    if (looked.current !== token.trim()) tried.current = null;
    looked.current = token.trim();
    // Lần trước cài dở rồi trang bị tải lại: nhận lại đúng dự án đó, nếu vẫn là tài khoản Supabase ấy.
    if (half.tried && orgs.some(o => o.slug === half.tried!.organization)) { tried.current = half.tried; setCompany(was => was || half.tried!.name); }
    const mine = projects.find(p => p.ref === half.ref);
    if (mine) { keepHalf(half); setTarget(mine.ref); setCompany(was => was || mine.name); }
    // Quay lại dán mã khác có thể là tài khoản Supabase khác: thứ đã chọn chỉ giữ khi vẫn còn trong danh sách mới.
    const slugs = orgs.map(o => o.slug), last = tried.current?.organization ?? ''; // nhóm phần mềm tự tạo ở lần dở dang
    setOrg(was => [was, last].find(s => slugs.includes(s)) ?? slugs[0] ?? '');
    setTarget(was => (projects.some(p => p.ref === was) ? was : ''));
    setFound({ projects, orgs });
    run.setError('');
    setPage(2);
  });
  const run = useSubmit(async () => {
    if (admin.password !== again) throw new Error('Hai lần nhập mật khẩu không giống nhau.');
    if (target) { const half = halfway(); tried.current = null; if (half.ref === target) keepHalf(half); } // đã chọn hẳn một dự án thì lần tạo dở dang không còn nghĩa gì
    try {
      const done = await I.setUp({ target: target ? { ref: target } : { name: company.trim(), organization: org, tried }, admin },
        { call: await connectTo(), sources: __PREVIEW__ ? { migrations: [], accounts: '' } : await I.sources(), send: (...a) => fetch(...a), on: setStep, ...(__PREVIEW__ ? { send: fakeSend, wait: quickWait } : {}) },
        (ref, name) => { keepHalf({ ref, name }); setTarget(ref); setFound(f => ({ ...f, projects: [...f.projects.filter(p => p.ref !== ref), { ref, name, status: '' }] })); });
      if (from) setInvited(await revive(done, admin, from, (...a) => fetch(...a), setStep));
      if (!__PREVIEW__) saveLink(done);
      keepHalf({});
      setToken('');
      setLink(done);
    } catch (e) {
      setStep(null);
      if (!(e instanceof I.InstallError && e.status === 401)) throw e;
      // Mã hết hạn giữa chừng thì về đúng trang có ô dán mã. Dự án vừa tạo vẫn được chọn sẵn.
      setToken('');
      setPage(1);
      look.setError(e.message);
    }
  });
  // Cài hỏng, hay mã hết hạn phải dán lại, thì trang hiện lại từ đầu còn câu báo nằm ở cuối.
  const broke = !installing && !!(page === 1 ? look.error : run.error);
  useEffect(() => { if (broke) document.querySelector('.setup form [role=alert]')?.scrollIntoView({ block: 'center' }); }, [broke]);
  /** Người đã có mật khẩu tạm thì giữ nguyên, vì có thể đã gửi lời mời cho họ. */
  const redo = useSubmit(async () => {
    const got = await inviteAgain(link!, admin, invited.filter(x => !x.password).map(x => x.staff), (...a) => fetch(...a));
    setInvited(list => list.map(x => got.find(g => g.staff === x.staff) ?? x));
  });

  const enter = <li><div><b>Đăng nhập</b> bằng email <b>{admin.email.trim().toLowerCase()}</b> và mật khẩu bạn vừa đặt.<button type="button" className="primary" disabled={redo.busy} onClick={onDone}>Đăng nhập</button></div></li>;
  if (link) return (
    <Page at={4} title="Đã cài xong">
      <ol className="how">
        {!from && enter}
        {from ? <li><div><b>Gửi lời mời mới cho nhân viên.</b> Dữ liệu đã vào đủ: {from.db.projects.length} dự án, {from.db.people.length} người. Mật khẩu cũ không còn dùng được, mỗi người cần mật khẩu tạm dưới đây, chỉ hiện ở màn hình này.
          <Invites list={invited} code={codeOf(link)} redo={redo} /></div></li>
          : <li><div><b>Mời nhân viên.</b> Vào trang <b>Tài khoản</b>, bấm <b>Thêm tài khoản</b> cho từng người, rồi bấm <b>Chép lời mời</b> và gửi qua Zalo hoặc email. Lời mời có sẵn mã công ty:<p className="issued code">{codeOf(link)}</p><Copy text={codeOf(link)} /></div></li>}
        <li><div><b>Xoá mã truy cập</b> cho an toàn. Bấm nút ba chấm ở dòng <b>cai dat</b>, chọn <b>Delete token</b>. Nếu quên, mã cũng tự hết hạn sau 24 giờ.<Open url={TOKENS}>Mở trang mã truy cập</Open></div><DeleteShot /></li>
        {from && enter}
      </ol>
      <p className="aside">Gói miễn phí của Supabase tạm dừng khi gần như không ai dùng trong 7 ngày. Dữ liệu vẫn còn, chỉ cần vào trang Supabase, chọn dự án rồi bấm <b>Resume project</b>.</p>
    </Page>
  );
  if (step) {
    const names = (Object.keys(I.STEPS) as I.StepName[]).filter(s => (s !== 'project' || !target || step === 'project') && (from || (s !== 'data' && s !== 'staff')));
    return (
      <Page at={3} title="Đang cài đặt">
        <p>Thường mất vài phút. Đừng tắt phần mềm.</p>
        <ol className="progress" aria-live="polite">{names.map(s => (
          <li key={s} className={s === step ? 'now' : names.indexOf(s) < names.indexOf(step) ? 'done' : ''}>{I.STEPS[s]}</li>
        ))}</ol>
      </Page>
    );
  }
  if (page === 0) return (
    <Page at={0} title="Tạo tài khoản Supabase">
      <p>Supabase là nơi cất dữ liệu của công ty bạn trên internet. Có gói miễn phí. Phần mềm sẽ tự cài mọi thứ ở đó, bạn chỉ cần có tài khoản.</p>
      <ol className="how">
        <li><div>Mở trang đăng ký.<Open url={SIGN_UP}>Mở trang đăng ký</Open></div></li>
        <li><div>Điền email và mật khẩu, bấm <b>Sign up</b>. Mật khẩu cần ít nhất 8 ký tự, có chữ hoa, chữ thường, số và ký hiệu như <b>@</b> hoặc <b>!</b></div><SignUpShot /></li>
        <li><div>Mở hộp thư, bấm vào đường dẫn Supabase vừa gửi trong vòng 10 phút. Không thấy thì tìm trong mục Thư rác.</div></li>
        <li><div>Supabase có thể hỏi <b>Create a new organization</b>. Không cần điền, quay lại đây bấm nút xanh bên dưới.</div></li>
      </ol>
      <footer className="setup-foot"><button type="button" onClick={onBack}>Quay lại</button><button type="button" className="primary" onClick={() => setPage(1)}>Tôi đã có tài khoản, tiếp tục</button></footer>
    </Page>
  );
  if (page === 1) return (
    <Page at={1} title="Lấy mã truy cập">
      <p>Mã này cho phép phần mềm cài đặt giúp bạn. Phần mềm chỉ dùng lúc cài, không lưu lại. Đừng gửi mã cho ai.</p>
      <TokenGuide />
      <form onSubmit={look.submit}>
        <TokenField value={token} onChange={setToken} />
        {__PREVIEW__ && <button type="button" onClick={() => setToken(SAMPLE_TOKEN)}>Dùng mã mẫu để xem thử</button>}
        {look.error}
        <footer className="setup-foot"><button type="button" disabled={look.busy} onClick={() => setPage(0)}>Quay lại</button><button className="primary" disabled={look.busy}>{look.busy ? 'Đang kiểm tra' : 'Tiếp tục'}</button></footer>
      </form>
    </Page>
  );
  return (
    <Page at={2} title="Công ty của bạn">
      <form onSubmit={run.submit}>
        {found.projects.length > 0 && <Field label="Nơi cất dữ liệu"><select value={target} onChange={e => setTarget(e.target.value)}>
          <option value="">Tạo mới (nên chọn)</option>
          {found.projects.map(p => <option key={p.ref} value={p.ref}>Dùng dự án có sẵn: {p.name}</option>)}
        </select></Field>}
        {!target && <>
          <Field label="Tên công ty"><input required {...NOT_BLANK} autoFocus value={company} onChange={e => setCompany(e.target.value)} /></Field>
          {found.orgs.length > 1 && <Field label="Nhóm trên Supabase"><select value={org} onChange={e => setOrg(e.target.value)}>{found.orgs.map(o => <option key={o.slug} value={o.slug}>{o.name}</option>)}</select></Field>}
        </>}
        <h2>Tài khoản quản trị</h2>
        <p>Đây là tài khoản để đăng nhập phần mềm này, khác với tài khoản Supabase. Người quản trị lo tài khoản, cài đặt và sao lưu. Người quản lý dự án và nhân viên dùng tài khoản riêng, tạo sau khi cài xong.</p>
        <Field label="Họ tên"><input required {...NOT_BLANK} autoComplete="name" value={admin.name} onChange={e => setAdmin({ ...admin, name: e.target.value })} /></Field>
        <Field label="Email"><input required type="email" autoComplete="username" value={admin.email} onChange={e => setAdmin({ ...admin, email: e.target.value })} /></Field>
        <Field label={`Mật khẩu, ít nhất ${I.MIN_PASSWORD} ký tự`}><input required type="password" minLength={I.MIN_PASSWORD} autoComplete="new-password" value={admin.password} onChange={e => setAdmin({ ...admin, password: e.target.value })} /></Field>
        <Field label="Nhập lại mật khẩu"><input required type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
        {run.error}
        <footer className="setup-foot"><button type="button" disabled={run.busy} onClick={() => setPage(1)}>Quay lại</button><button className="primary" disabled={run.busy}>Cài đặt</button></footer>
      </form>
    </Page>
  );
}
