// Trang Bản web của Gantto Admin: đưa bản web lên tài khoản Cloudflare của công ty.
import { useEffect, useRef, useState } from 'react';
import '../setup.css';
import '../site.css';
import { accountsOf, claimSubdomain, domainPage, KEY_PAGE, SIGN_UP, SUBDOMAIN, subdomainOf } from '../cloudflare';
import { browse } from '../external';
import { close, connect, keepFresh, keptKey, lookDomain, open, plainUrl, refresh, siteUrl, useKeyKept, useSite, useSiteError, type Site } from '../site';
import { tell, useStore } from '../store';
import { Copy, DeleteButton, Field } from '../ui';
import { ClaudeSetup } from './ClaudeSetup';
import { CAN_KEEP } from '../functions';
import { Functions, useFunctions } from './Functions';
import { useSubmit } from './Gate';
import { Keys } from './Keys';
import { PushSetup } from './PushSetup';

export function WebSite() {
  const site = useSite(), fns = useFunctions(), row = (fn: string) => fns.rows?.find(r => r.fn === fn);
  const [rekey, setRekey] = useState(false);
  return <>
    {site && !rekey ? <Live site={site} onKey={() => setRekey(true)} /> : <SetUp old={site} onDone={() => setRekey(false)} />}
    {CAN_KEEP && <Keys settle={fns.settle} rest={fns.rest} />}
    <Functions {...fns} />
    <ClaudeSetup site={!!site} row={row('mcp')} lost={!!fns.first.error} />
    <PushSetup site={!!site} row={row('push')} lost={!!fns.first.error} reload={fns.reload} />
  </>;
}

/** Đưa web lên chạy lâu: đã sang trang khác mà hỏng thì báo ở trang đang xem. */
function useUpload(send: () => Promise<void>) {
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  return useSubmit(() => send().catch((e: Error) => { if (gone.current) tell(`Chưa đưa được bản web lên Cloudflare: ${e.message}`); throw e; }));
}

function SetUp({ old, onDone }: { old: Site | null; onDone: () => void }) {
  const [key, setKey] = useState('');
  const [name, setName] = useState(old?.name ?? 'Gantto');
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([]);
  const [account, setAccount] = useState('');
  /** Tên tài khoản đang có trên workers.dev. null là chưa hỏi, rỗng là chưa có. */
  const [taken, setTaken] = useState<string | null>(null);
  const [wanted, setWanted] = useState('');
  const asked = useRef('');
  const change = useSubmit(async () => {});
  /** Đổi nhanh tài khoản thì câu trả lời của tài khoản trước về muộn bị bỏ. */
  const pick = async (id: string, pass = key) => {
    asked.current = id;
    setAccount(id);
    setTaken(null);
    change.setError('');
    try {
      const name = await subdomainOf(await connect(pass), id);
      if (asked.current === id) setTaken(name);
    } catch (e) { if (asked.current === id) change.setError((e as Error).message); }
  };
  const lookWith = async (pass: string) => {
    const list = await accountsOf(await connect(pass));
    setAccounts(list);
    await pick(list.find(a => a.id === old?.account)?.id ?? list[0].id, pass);
  };
  const look = useSubmit(() => lookWith(key)), kept = useKeyKept() && !old, [paste, setPaste] = useState(false);
  const reuse = useSubmit(async () => {
    const pass = await keptKey();
    if (!pass) throw new Error('Không mở được khoá đã lưu. Hãy dán khoá.');
    setKey(pass);
    await lookWith(pass);
  });
  const send = useUpload(async () => {
    let subdomain = taken;
    if (!subdomain) { subdomain = await claimSubdomain(await connect(key), account, wanted) || wanted; setTaken(subdomain); }
    await open(key, account, subdomain, name.trim());
    onDone();
  });
  if (!accounts.length) return (
    <section className="panel site">
      <h2>{old ? 'Đổi khoá Cloudflare' : 'Đưa bản web lên Cloudflare'}</h2>
      {kept && <div className="row"><button type="button" className={paste ? undefined : 'primary'} disabled={reuse.busy || look.busy} onClick={() => void reuse.submit()}>{reuse.busy ? 'Đang kiểm tra' : 'Dùng khoá đã lưu'}</button>{!paste && <button type="button" disabled={reuse.busy} onClick={() => setPaste(true)}>Dán khoá khác</button>}</div>}
      {reuse.error}
      {(!kept || paste) && <ol className="how">
        {!old && <li><div>Tạo tài khoản Cloudflare miễn phí. Đã có thì bỏ qua.<button type="button" onClick={() => void browse(SIGN_UP)}>Tạo tài khoản ↗</button></div></li>}
        <li><div>Mở trang lấy khoá, bấm <b>Continue to summary</b>, <b>Create Token</b> rồi <b>Copy</b>.<button type="button" onClick={() => void browse(KEY_PAGE)}>Lấy khoá ↗</button></div></li>
        <li><form data-unsaved={!!key || undefined} onSubmit={look.submit}>
          <Field label="Dán khoá vào đây (Ctrl+V)"><input required type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} /></Field>
          {look.error}
          <div className="row"><button className="primary" disabled={look.busy || reuse.busy}>{look.busy ? 'Đang kiểm tra' : 'Tiếp tục'}</button>{old && <button type="button" onClick={onDone}>Huỷ</button>}</div>
        </form></li>
      </ol>}
    </section>
  );
  return (
    <section className="panel site">
      <h2>Bản web của công ty</h2>
      <form data-unsaved onSubmit={send.submit}>
        {accounts.length > 1 && <Field label="Tài khoản Cloudflare"><select value={account} disabled={send.busy} onChange={e => void pick(e.target.value)}>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
        <Field label="Tên hiện trên điện thoại"><input required maxLength={30} value={name} onChange={e => setName(e.target.value)} /></Field>
        {taken === '' && <Field label="Địa chỉ web"><span className="address">gantto.<input required aria-label="Tên công ty trong địa chỉ web" pattern={SUBDOMAIN} title="Chữ thường không dấu, số và dấu gạch ngang" autoCapitalize="none" spellCheck={false} placeholder="ten-cong-ty" value={wanted} onChange={e => setWanted(e.target.value.toLowerCase())} />.workers.dev</span></Field>}
        {old && account !== old.account && <p className="warn">Đây là tài khoản Cloudflare khác nên địa chỉ web sẽ đổi. Địa chỉ cũ {plainUrl(old).replace(/^https:\/\/|\/$/g, '')} không tự gỡ.</p>}
        {change.error}{send.error}
        <div className="row">{change.error ? <button type="button" className="primary" onClick={() => void pick(account)}>Thử lại</button> : <button className="primary" disabled={send.busy || taken === null || !name.trim()}>{send.busy ? 'Đang đưa lên' : 'Đưa web lên'}</button>}
          <button type="button" disabled={send.busy} onClick={() => setAccounts([])}>Quay lại</button></div>
      </form>
    </section>
  );
}

function Live({ site, onKey }: { site: Site; onKey: () => void }) {
  const failed = useSiteError(), url = siteUrl(site), fresh = site.version === __VERSION__;
  const again = useUpload(async () => { drop.setError(''); await refresh(); }), drop = useSubmit(async () => { again.setError(''); await close(); }), busy = again.busy || drop.busy;
  // Vừa gắn tên miền trên Cloudflare rồi quay lại đây thì địa chỉ đổi theo.
  useEffect(() => {
    const ask = () => { if (!document.hidden) void lookDomain().catch(() => {}); };
    ask();
    addEventListener('focus', ask);
    return () => removeEventListener('focus', ask);
  }, []);
  return (
    <section className="panel site">
      <div className="panel-head"><h2>Bản web của công ty</h2><span className={fresh ? 'tag on' : 'tag near'}>{again.busy ? 'Đang đưa lên' : drop.busy ? 'Đang gỡ' : fresh ? `Đang chạy, bản ${site.version}` : `Chờ lên bản ${__VERSION__}`}</span></div>
      <div className="site-facts">
          <p className="site-url">{url.replace(/^https:\/\/|\/$/g, '')}</p>
          <div className="row"><Copy label="Chép địa chỉ" text={url} /><button type="button" onClick={() => void browse(plainUrl(site))}>Mở trang ↗</button></div>
          <div className="row">
            <button type="button" onClick={() => void browse(domainPage(site))}>{site.domain ? 'Đổi tên miền ↗' : 'Gắn tên miền riêng ↗'}</button>
            <button type="button" disabled={busy} onClick={() => void again.submit()}>Đưa lên lại</button>
            <button type="button" disabled={busy} onClick={onKey}>Đổi khoá Cloudflare</button>
          </div>
          <DeleteButton label="Gỡ bản web" sure="Gỡ hẳn, địa chỉ này không mở được nữa, khoá Cloudflare cũng bị xoá khỏi máy" busy={busy} onDelete={() => void drop.submit()} />
        </div>
      {again.error || drop.error || (failed && !fresh && <p className="warn" role="alert">{failed}</p>)}
    </section>
  );
}

const TEND = 30 * 60_000;
/** Chạy ngầm ở mọi trang của Gantto Admin: phần mềm vừa lên bản mới thì bản web lên theo. */
export function SiteWork({ at }: { at: string }) {
  const { online } = useStore(), site = useSite(), failed = useSiteError();
  useEffect(() => {
    if (!online) return;
    const first = setTimeout(() => void keepFresh(), 15_000), t = setInterval(() => void keepFresh(), TEND);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [online]);
  if (!site || !failed || site.version === __VERSION__ || at === 'ban-web') return null;
  return (
    <div className="warn no-manager" role="alert">
      <span>Chưa đưa được bản web mới lên Cloudflare: {failed}</span>
      <button type="button" className="primary" onClick={() => { location.hash = 'ban-web'; }}>Mở phần bản web</button>
    </div>
  );
}
