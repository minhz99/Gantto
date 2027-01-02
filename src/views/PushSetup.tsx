// Phần Thông báo đẩy trong trang Bản web của Gantto Admin: bật lần đầu bằng mã toàn quyền, vì phải tạo khoá và đặt lịch chạy trong database.
// Cài mới công ty hay nâng cấp bằng mã truy cập thì đã tự bật. Từ đó cập nhật hàm ở phần Hàm trên Supabase. Xem docs/thong-bao.md.
import { useState } from 'react';
import { CLOUD } from '../backend';
import { refOf } from '../connection';
import { caller } from '../external';
import { isOld, useKeeping, withFullToken, type Row } from '../functions';
import * as I from '../install';
import { useSubmit } from './Gate';
import { useStay } from '../ui';
import { TokenField, TokenGuide } from './NewCompany';

export function PushSetup({ site, row, lost, reload }: { site: boolean; row?: Row; lost: boolean; reload: () => Promise<Row[]> }) {
  const [token, setToken] = useState(''), [asking, setAsking] = useState(false);
  const kept = useKeeping() === 'full', box = useStay<HTMLElement>(asking);
  const send = useSubmit(async () => {
    const source = (await I.sources()).push;
    if (!source) throw new Error('Bản Gantto Admin này không mang theo phần thông báo đẩy.');
    if (kept) await withFullToken((call, ref) => I.setUpPush(call, ref, source));
    else await I.setUpPush(await caller(token), refOf(CLOUD?.url ?? ''), source);
    setToken('');
    setAsking(false);
    // Supabase cần vài giây mới chạy bản vừa đưa lên và đọc biến bí mật mới.
    for (let i = 0; i < 10; i++) { if ((await reload().catch(() => null))?.some(r => r.fn === 'push' && r.ready)) break; await new Promise(r => setTimeout(r, 3000)); }
  });
  return (
    <section className="panel site" ref={box}>
      <div className="panel-head"><h2>Thông báo đẩy</h2>{(row || !lost) && <span className={row?.ready && !isOld(row) ? 'tag on' : 'tag near'}>{send.busy ? 'Đang bật' : !row ? 'Đang kiểm tra' : !row.ready ? 'Chưa bật' : isOld(row) ? `Chờ lên bản ${row.want}` : `Đang chạy, bản ${row.have}`}</span>}</div>
      {!site && <p className="warn">Đưa bản web lên trước, vì thông báo đi tới bản web trên điện thoại.</p>}
      {row && !asking && <div className="row"><button type="button" className={row.ready ? undefined : 'primary'} disabled={send.busy} onClick={() => { if (kept) void send.submit(); else { send.setError(''); setAsking(true); } }}>{row.ready ? 'Cài lại' : 'Bật thông báo đẩy'}</button></div>}
      {!asking && send.error}
      {asking && <form onSubmit={send.submit}>
        <TokenGuide />
        <TokenField value={token} onChange={setToken} />
        {send.error}
        <div className="row"><button className="primary" disabled={send.busy}>{send.busy ? 'Đang bật' : 'Bật'}</button><button type="button" disabled={send.busy} onClick={() => { setToken(''); send.setError(''); setAsking(false); }}>Huỷ</button></div>
      </form>}
    </section>
  );
}
