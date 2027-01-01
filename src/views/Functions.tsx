// Phần Hàm trên Supabase trong trang Bản web của Gantto Admin: ba hàm đang chạy bản nào, cập nhật bằng một nút, và tự cập nhật bằng mã quyền hẹp giữ trên máy.
import { useEffect, useState } from 'react';
import { DESKTOP } from '../backend';
import { browse, TOKENS } from '../external';
import { applyToken, FNS, forgetToken, isOld, refresh, rows as ask, useFunctionsError, useKeeping, type Row } from '../functions';
import { useStore } from '../store';
import { DeleteButton } from '../ui';
import { LoadError, useSubmit } from './Gate';
import { TokenField } from './NewCompany';

/** `rows` là null khi chưa biết: đang hỏi, hoặc hỏi không được thì `first` có lỗi. */
export function useFunctions() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = async () => { const next = await ask(); setRows(next); return next; };
  const first = useSubmit(async () => { await load(); });
  /** Vừa cập nhật hàm xong mà hỏi được thì lỗi của lần hỏi đầu không còn đúng nữa. */
  const reload = async () => { const next = await load(); first.setError(''); return next; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  return { rows, reload, first };
}

/** Nhãn theo mã nguồn mở của trang Supabase tháng 12/2026, xem AccessTokens/Scoped trong supabase/supabase. */
const Guide = () => (
  <ol className="how">
    <li><div>Mở trang mã truy cập, đăng nhập nếu được hỏi. Bấm <b>Generate new token</b>.<button type="button" className="open" onClick={() => void browse(TOKENS)}>Mở trang mã truy cập ↗</button></div></li>
    <li><div>Ô <b>Name</b> gõ <b>gantto</b>. Ô <b>Expires in</b> chọn <b>Custom</b> rồi chọn ngày xa nhất, tối đa một năm.</div></li>
    <li><div>Phần <b>Resource access</b> chọn <b>Project</b>, rồi chọn đúng dự án của công ty.</div></li>
    <li><div>Phần <b>Permissions</b>, mở <b>Application services</b>, dòng <b>Edge Functions</b> chọn <b>Read and write</b>. Các dòng khác để <b>No access</b>.</div></li>
    <li><div>Bấm <b>Review access</b>, <b>Create token</b>, rồi <b>Copy</b>. Mã chỉ hiện một lần.</div></li>
  </ol>
);

const stateOf = (r: Row) => (r.fn === 'push' && !r.ready ? 'Chưa bật' : isOld(r) ? (r.fn === 'mcp' && !r.have ? 'Chưa cài' : 'Còn bản cũ') : 'Bản mới nhất');

export function Functions({ rows, reload, first }: ReturnType<typeof useFunctions>) {
  const keeping = useKeeping(), failed = useFunctionsError();
  const [asking, setAsking] = useState(false), [token, setToken] = useState(''), [said, setSaid] = useState('');
  const old = rows?.filter(isOld) ?? [];
  /** Supabase cần vài giây mới chạy bản vừa đưa lên. */
  const settle = async () => { for (let i = 0; i < 10; i++) { if (!(await reload().catch(() => null))?.some(isOld)) return; await new Promise(r => setTimeout(r, 3000)); } };
  /** Hỏng giữa chừng thì các hàm trước đó đã lên rồi, nên xem lại bảng rồi mới báo. */
  const rest = async <T,>(job: Promise<T>): Promise<T> => { try { return await job; } catch (e) { await reload().catch(() => {}); throw e; } };
  const now = useSubmit(async () => { await rest(refresh()); await settle(); });
  const send = useSubmit(async () => {
    const kept = await rest(applyToken(token));
    now.setError('');
    setToken('');
    setAsking(false);
    setSaid(kept ? '' : DESKTOP ? 'Đã cập nhật. Mã này có nhiều quyền hơn mức cần nên Gantto không giữ lại, lần sau phải dán mã khác.' : 'Đã cập nhật.');
    await settle();
  });
  const busy = send.busy || now.busy;
  return (
    <section className="panel site">
      <div className="panel-head"><h2>Hàm trên Supabase</h2>{!first.error && <span className={rows && !old.length ? 'tag on' : 'tag near'}>{busy ? 'Đang cập nhật' : !rows ? 'Đang kiểm tra' : old.length ? 'Có bản mới' : 'Bản mới nhất'}</span>}</div>
      <LoadError load={first} />
      {rows && <table><tbody>{rows.map(r => <tr key={r.fn}><td>{FNS[r.fn]}</td><td>{stateOf(r)}</td></tr>)}</tbody></table>}
      {keeping ? <>
        <p>Tự cập nhật đang bật. Mã nằm trên máy này, Windows giữ kín theo tài khoản đang dùng.</p>
        <div className="row">
          {old.length > 0 && <button type="button" className="primary" disabled={busy} onClick={() => void now.submit()}>Cập nhật ngay</button>}
          {!asking && <button type="button" disabled={busy} onClick={() => { setSaid(''); setAsking(true); }}>Đổi mã</button>}
          <DeleteButton label="Ngừng tự cập nhật" sure="Xoá mã khỏi máy này" busy={busy} onDelete={() => { forgetToken(); setSaid('Đã xoá mã khỏi máy này. Xoá cả mã đó trên trang Supabase để không ai dùng được nữa.'); }} />
        </div>
      </> : !asking && <>
        <p>Dán mã một lần, từ đó Gantto Admin tự cập nhật các hàm này. Chưa cập nhật thì bản cũ vẫn chạy.</p>
        <div className="row"><button type="button" className="primary" onClick={() => { setSaid(''); setAsking(true); }}>Bật tự cập nhật</button></div>
      </>}
      {asking && <form data-unsaved={!!token || undefined} onSubmit={send.submit}>
        <Guide />
        <TokenField value={token} onChange={setToken} />
        <p className="hint">Mã này chỉ sửa được hàm của một dự án, nhưng hàm đọc được dữ liệu của công ty, nên đừng gửi mã cho ai.</p>
        {send.error}
        <div className="row"><button className="primary" disabled={busy}>{busy ? 'Đang cập nhật' : 'Bật'}</button><button type="button" disabled={busy} onClick={() => { setToken(''); send.setError(''); setAsking(false); }}>Huỷ</button></div>
      </form>}
      {said && <p role="status">{said}</p>}
      {now.error || (!asking && failed && <p className="warn" role="alert">{failed}</p>)}
    </section>
  );
}

const TEND = 30 * 60_000;
/** Chạy ngầm ở mọi trang của Gantto Admin: phần mềm vừa lên bản mới thì các hàm lên theo. */
export function FunctionsWork({ at }: { at: string }) {
  const { online } = useStore(), failed = useFunctionsError();
  useEffect(() => {
    if (!online) return;
    const run = () => void refresh().catch(() => {}), first = setTimeout(run, 20_000), t = setInterval(run, TEND);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [online]);
  if (!failed || at === 'ban-web') return null;
  return (
    <div className="warn no-manager" role="alert">
      <span>Chưa cập nhật được hàm trên Supabase: {failed}</span>
      <button type="button" className="primary" onClick={() => { location.hash = 'ban-web'; }}>Mở phần bản web</button>
    </div>
  );
}
