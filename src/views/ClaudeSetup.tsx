// Phần Kết nối MCP trong trang Bản web của Gantto Admin: cài hoặc cập nhật hàm mcp trên Supabase bằng một lần dán mã truy cập.
// Cài mới công ty hay nâng cấp bằng mã truy cập thì hàm đã được cài sẵn, phần này cho những lúc database tự nâng cấp. Xem docs/mcp.md.
import { useEffect, useState } from 'react';
import { CLOUD } from '../backend';
import { refOf } from '../connection';
import { caller } from '../external';
import * as I from '../install';
import { Copy } from '../ui';
import { claudeUrl } from './Claude';
import { useSubmit } from './Gate';
import { TokenField, TokenGuide } from './NewCompany';

/** Bản đang chạy trên Supabase. Rỗng là chưa cài, null là chưa biết. */
async function running(): Promise<string> {
  const r = await fetch(`${claudeUrl()}/version`).catch(() => null);
  if (!r) throw new Error('Không kết nối được Supabase.');
  const data = r.ok ? await r.json().catch(() => null) as { version?: string } | null : null;
  return typeof data?.version === 'string' ? data.version : '';
}

export function ClaudeSetup({ site }: { site: boolean }) {
  const [version, setVersion] = useState<string | null>(null), [token, setToken] = useState(''), [asking, setAsking] = useState(false);
  const look = () => running().then(setVersion, () => setVersion(null));
  useEffect(() => { void look(); }, []);
  const send = useSubmit(async () => {
    const source = (await I.sources()).mcp;
    if (!source) throw new Error('Bản Gantto Admin này không mang theo phần kết nối MCP.');
    await I.deployMcp(await caller(token), refOf(CLOUD?.url ?? ''), source);
    setToken('');
    setAsking(false);
    // Supabase cần vài giây mới chạy bản vừa đưa lên.
    for (let i = 0; i < 10; i++) { const v = await running().catch(() => ''); setVersion(v); if (v === __VERSION__) break; await new Promise(r => setTimeout(r, 3000)); }
  });
  const fresh = version === __VERSION__;
  return (
    <section className="panel site">
      <div className="panel-head"><h2>Kết nối MCP</h2><span className={fresh ? 'tag on' : 'tag near'}>{send.busy ? 'Đang cài' : version === null ? 'Đang kiểm tra' : fresh ? `Đang chạy, bản ${version}` : version ? `Chờ lên bản ${__VERSION__}` : 'Chưa cài'}</span></div>
      <p>Claude: vào <b>Settings</b>, <b>Connectors</b>, bấm <b>Add custom connector</b> rồi dán địa chỉ này.</p>
      <p>ChatGPT: vào <b>Plugins</b>, bấm dấu <b>+</b>, chọn <b>Add custom MCP server</b> rồi dán địa chỉ này, Authentication chọn <b>OAuth</b>.</p>
      {!site && <p className="warn">Đưa bản web lên trước, vì trang đăng nhập cho MCP nằm ở bản web.</p>}
      <div className="site-facts">
        <p className="site-url">{claudeUrl().replace(/^https:\/\//, '')}</p>
        <div className="row">
          <Copy label="Chép địa chỉ" text={claudeUrl()} />
          {!fresh && !asking && version !== null && <button type="button" className="primary" onClick={() => setAsking(true)}>{version ? 'Cập nhật' : 'Cài kết nối MCP'}</button>}
        </div>
      </div>
      {asking && <form onSubmit={send.submit}>
        <TokenGuide />
        <TokenField value={token} onChange={setToken} />
        {send.error}
        <div className="row"><button className="primary" disabled={send.busy}>{send.busy ? 'Đang cài' : 'Cài'}</button><button type="button" disabled={send.busy} onClick={() => setAsking(false)}>Huỷ</button></div>
      </form>}
    </section>
  );
}
