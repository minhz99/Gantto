// Phần Thông báo đẩy trong trang Bản web của Gantto Admin: bật hoặc cập nhật hàm push trên Supabase bằng một lần dán mã truy cập.
// Cài mới công ty hay nâng cấp bằng mã truy cập thì đã tự bật, phần này cho những lúc database tự nâng cấp hoặc bật bị hỏng. Xem docs/thong-bao.md.
import { useEffect, useState } from 'react';
import { CLOUD } from '../backend';
import { refOf } from '../connection';
import { caller } from '../external';
import * as I from '../install';
import { useSubmit } from './Gate';
import { TokenField, TokenGuide } from './NewCompany';

interface State { version: string; ready: boolean }
/** Bản đang chạy trên Supabase. Rỗng là chưa cài. */
async function running(): Promise<State> {
  const r = await fetch(`${CLOUD?.url ?? ''}/functions/v1/push/version`).catch(() => null);
  if (!r) throw new Error('Không kết nối được Supabase.');
  const data = r.ok ? await r.json().catch(() => null) as Partial<State> | null : null;
  return { version: typeof data?.version === 'string' ? data.version : '', ready: data?.ready === true };
}

export function PushSetup({ site }: { site: boolean }) {
  const [state, setState] = useState<State | null>(null), [token, setToken] = useState(''), [asking, setAsking] = useState(false);
  useEffect(() => { void running().then(setState, () => setState(null)); }, []);
  const send = useSubmit(async () => {
    const source = (await I.sources()).push;
    if (!source) throw new Error('Bản Gantto Admin này không mang theo phần thông báo đẩy.');
    await I.setUpPush(await caller(token), refOf(CLOUD?.url ?? ''), source);
    setToken('');
    setAsking(false);
    // Supabase cần vài giây mới chạy bản vừa đưa lên và đọc biến bí mật mới.
    for (let i = 0; i < 10; i++) { const v = await running().catch(() => null); setState(v); if (v?.ready && v.version === __VERSION__) break; await new Promise(r => setTimeout(r, 3000)); }
  });
  const fresh = !!state?.ready && state.version === __VERSION__;
  return (
    <section className="panel site">
      <div className="panel-head"><h2>Thông báo đẩy</h2><span className={fresh ? 'tag on' : 'tag near'}>{send.busy ? 'Đang bật' : state === null ? 'Đang kiểm tra' : fresh ? `Đang chạy, bản ${state.version}` : state.ready ? `Chờ lên bản ${__VERSION__}` : 'Chưa bật'}</span></div>
      <p>Nhân viên mở bản web trên điện thoại, bấm nút chuông để nhận thông báo: mốc sắp đến hạn mỗi sáng, thay đổi ở dự án của mình, chuyến công tác ngày mai. Android nhận ngay trong Chrome. iPhone cần iOS 16.4 trở lên và phải thêm trang ra màn hình chính.</p>
      {!site && <p className="warn">Đưa bản web lên trước, vì thông báo đi tới bản web trên điện thoại.</p>}
      {!fresh && !asking && state !== null && <div className="row"><button type="button" className="primary" onClick={() => setAsking(true)}>{state.ready ? 'Cập nhật' : 'Bật thông báo đẩy'}</button></div>}
      {asking && <form onSubmit={send.submit}>
        <TokenGuide />
        <TokenField value={token} onChange={setToken} />
        {send.error}
        <div className="row"><button className="primary" disabled={send.busy}>{send.busy ? 'Đang bật' : 'Bật'}</button><button type="button" disabled={send.busy} onClick={() => setAsking(false)}>Huỷ</button></div>
      </form>}
    </section>
  );
}
