// Phần Tự động cập nhật trong trang Bản web của Gantto Admin: lưu mã Supabase và khoá Cloudflare một lần, từ đó mọi thứ trên mạng lên theo phần mềm.
import { useState, type ReactNode } from 'react';
import { browse } from '../external';
import { forgetToken, refresh, saveFullToken, useKeeping } from '../functions';
import { KEY_PAGE } from '../cloudflare';
import { forgetKey, keepFresh, saveKey, useKeyKept, useSite } from '../site';
import { DeleteButton, Field, useStay } from '../ui';
import type { useFunctions } from './Functions';
import { useSubmit } from './Gate';
import { TokenField, TokenGuide } from './NewCompany';

export function Keys({ settle, rest }: Pick<ReturnType<typeof useFunctions>, 'settle' | 'rest'>) {
  const supabase = useKeeping(), cloudflare = useKeyKept(), site = useSite();
  const [asking, setAsking] = useState<'' | 'supabase' | 'cloudflare'>(''), [text, setText] = useState(''), [said, setSaid] = useState('');
  /** Lưu xong mới cập nhật, nên cập nhật hỏng thì mã vẫn còn và lần chạy ngầm sau thử lại. */
  const now = useSubmit(async () => { await rest(refresh()); await settle(); });
  const save = useSubmit(async () => {
    const kind = asking;
    await (kind === 'supabase' ? saveFullToken(text) : saveKey(text));
    setText('');
    setAsking('');
    if (kind === 'supabase') await now.submit(); else await keepFresh();
  });
  const box = useStay<HTMLElement>(!!asking);
  const busy = save.busy || now.busy, kept = supabase === 'full' && cloudflare, ready = kept && !!site;
  const start = (kind: 'supabase' | 'cloudflare') => { setSaid(''); setText(''); save.setError(''); setAsking(kind); };
  const row = (kind: 'supabase' | 'cloudflare', name: string, kept: boolean, state: string, forget: () => void): ReactNode => (
    <tr><td>{name[0].toUpperCase() + name.slice(1)}</td><td>{state}</td><td>{!asking && <div className="row">
      <button type="button" className={kept ? undefined : 'primary'} disabled={busy} aria-label={`${kept ? 'Đổi' : 'Lưu'} ${name}`} onClick={() => start(kind)}>{kept ? 'Đổi' : 'Lưu'}</button>
      {kept && <DeleteButton label="Xoá" name={`Xoá ${name}`} sure="Xoá khỏi máy" busy={busy} onDelete={() => { forget(); setSaid(`Đã xoá ${name} khỏi máy này. Xoá cả trên trang ${kind === 'supabase' ? 'Supabase' : 'Cloudflare'} để vô hiệu hẳn.`); }} />}
    </div>}</td></tr>
  );
  return (
    <section className="panel site" ref={box}>
      <div className="panel-head"><h2>Tự động cập nhật</h2><span className={ready ? 'tag on' : 'tag near'}>{busy ? 'Đang cập nhật' : ready ? 'Đang bật' : kept ? 'Chưa có bản web' : 'Chưa đủ mã'}</span></div>
      <table className="keys"><tbody>
        {row('supabase', 'mã Supabase', supabase === 'full', supabase === 'full' ? 'Đã lưu' : supabase ? 'Chỉ cập nhật hàm' : 'Chưa lưu', forgetToken)}
        {row('cloudflare', 'khoá Cloudflare', cloudflare, cloudflare ? 'Đã lưu' : 'Chưa lưu', forgetKey)}
      </tbody></table>
      {asking && <form data-unsaved={!!text || undefined} onSubmit={save.submit}>
        {asking === 'supabase' ? <>
          <TokenGuide forever />
          <TokenField value={text} onChange={setText} />
          <p className="hint">Mã có toàn quyền trên tài khoản Supabase. Chỉ lưu trên máy riêng, đừng gửi cho ai.</p>
        </> : <>
          <p>Mở trang lấy khoá, để trống mục <b>TTL</b>, bấm <b>Continue to summary</b>, <b>Create Token</b> rồi <b>Copy</b>.</p>
          <div className="row"><button type="button" onClick={() => void browse(KEY_PAGE)}>Lấy khoá ↗</button></div>
          <Field label="Dán khoá Cloudflare vào đây (Ctrl+V)"><input required type="password" autoComplete="off" value={text} onChange={e => setText(e.target.value)} /></Field>
          <p className="hint">Khoá sửa được mọi trang Workers trong tài khoản. Đừng gửi cho ai.</p>
        </>}
        {save.error}
        <div className="row"><button className="primary" disabled={busy}>{busy ? 'Đang kiểm tra' : 'Lưu'}</button><button type="button" disabled={busy} onClick={() => { setText(''); setAsking(''); }}>Huỷ</button></div>
      </form>}
      {said && <p role="status">{said}</p>}
      {now.error}
    </section>
  );
}
