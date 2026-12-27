// Trong Gantto trên máy tính: hiện mã QR cho điện thoại quét, xác nhận, xem và gỡ các điện thoại đã nối.
import { useCallback, useEffect, useState } from 'react';
import qrcode from 'qrcode-generator';
import type { Pairing, Phone } from '../backend';
import { today } from '../logic';
import { pairUrl, secret } from '../pairing';
import { backend, useStore } from '../store';
import { Copy, DeleteButton, dmy, Modal } from '../ui';

const ASK_MS = 1500;

/** Nút chỉ hiện khi công ty đã có bản web. */
export function PhoneButton() {
  const { user, online } = useStore();
  const [site, setSite] = useState(''), [open, setOpen] = useState(false);
  const may = online && !!user && user.role !== 'admin';
  useEffect(() => {
    if (!may) return;
    let live = true;
    const ask = () => void backend.then(b => b.siteAddress()).then(s => { if (live) setSite(s); }, () => {});
    ask();
    const t = setInterval(ask, 3_600_000);
    return () => { live = false; clearInterval(t); };
  }, [may, open]);
  if (!site) return null;
  return <><button type="button" onClick={() => setOpen(true)}>Điện thoại</button>{open && <Phones site={site} onClose={() => setOpen(false)} />}</>;
}

function Phones({ site, onClose }: { site: string; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const [pair, setPair] = useState<{ id: string; url: string } | null>(null);
  const [state, setState] = useState<Pairing | null>(null);
  /** Đã bấm Cho vào, chờ điện thoại mở xong. */
  const [step, setStep] = useState<'' | 'wait' | 'in' | 'gone'>('');
  const [list, setList] = useState<Phone[]>([]), [error, setError] = useState('');
  /** Số người dùng gõ lại từ điện thoại. Không hiện số ở đây, để ai chụp được mã QR mà quét trước cũng không lọt vào chỉ vì một cú bấm nhầm. */
  const [typed, setTyped] = useState('');
  const load = useCallback(() => backend.then(b => b.phones()).then(setList, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load, step]);

  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout>, seen = false;
    setPair(null); setState(null); setStep(''); setError(''); setTyped('');
    void (async () => {
      const b = await backend, code = secret();
      const id = await b.pairStart(code);
      if (!live) return void b.pairAnswer(id, '', false).catch(() => {});
      setPair({ id, url: pairUrl(site, code) });
      const ask = async () => {
        try {
          const s = await b.pairState(id);
          if (!live) return;
          if (!s) return setStep(seen ? 'in' : 'gone');
          seen = s.allowed;
          setState(s);
        } catch { /* mất mạng thì hỏi lại */ }
        if (live) timer = setTimeout(() => void ask(), ASK_MS);
      };
      await ask();
    })().catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; clearTimeout(timer); };
  }, [round, site]);
  // Đóng hộp thoại hoặc tạo mã khác thì mã đang hiện hết tác dụng, trừ khi đã cho vào.
  useEffect(() => () => { if (pair) void backend.then(b => b.pairState(pair.id).then(s => (s && !s.allowed ? b.pairAnswer(pair.id, '', false) : undefined))).catch(() => {}); }, [pair]);

  const answer = async (allow: boolean) => {
    if (!pair || !state) return;
    setError('');
    if (allow && typed.trim() !== state.number) return setError('Số không khớp. Nếu điện thoại của bạn đang báo lỗi thì có máy khác vừa quét mã: bấm Không phải tôi rồi tạo mã mới.');
    try {
      await (await backend).pairAnswer(pair.id, typed.trim(), allow);
      if (allow) setStep(__DEMO__ ? 'in' : 'wait'); else setRound(round + 1);
    } catch (e) { setError((e as Error).message); }
  };
  const drop = async (id: string) => { try { await (await backend).dropPhone(id); await load(); } catch (e) { setError((e as Error).message); } };
  const again = <button type="button" className="primary" onClick={() => setRound(round + 1)}>Tạo mã mới</button>;
  return (
    <Modal title="Điện thoại" onClose={onClose}>
      <div className="body phones">
        <div className="pair-box">
          {step === 'in' ? <><p className="pair-title" role="status">Đã nối {state?.device}</p>{again}</>
            : step === 'gone' ? <><p className="pair-title" role="status">Mã đã hết hạn</p>{again}</>
            : step === 'wait' ? <p className="pair-title" role="status">Đang mở trên {state?.device}...</p>
            : state?.number ? <>
              <p className="pair-title" role="alert">{state.device} đang xin vào</p>
              <form className="pair-type" onSubmit={e => { e.preventDefault(); void answer(true); }}>
                <label>Gõ số đang hiện trên điện thoại của bạn<input inputMode="numeric" autoComplete="off" maxLength={3} value={typed} onChange={e => setTyped(e.target.value.replace(/\D/g, ''))} data-first /></label>
                <div className="row"><button className="primary" disabled={typed.length !== 3}>Cho vào</button><button type="button" className="danger" onClick={() => void answer(false)}>Không phải tôi</button></div>
              </form>
            </> : pair ? <>
              <Qr text={pair.url} />
              <p>Mở máy ảnh trên điện thoại và quét mã</p>
              <Copy label="Chép liên kết" text={pair.url} />
            </> : !error && <p>Đang tạo mã...</p>}
          {error && <><p className="warn" role="alert">{error}</p>{!state && again}</>}
        </div>
        {list.length > 0 && <section>
          <h3>Đã nối</h3>
          <ul className="list">{list.map(p => <li key={p.id}><div>{p.device}<small>Từ {dmy(today(new Date(p.at)))}</small></div><DeleteButton label="Gỡ" sure="Gỡ điện thoại này" onDelete={() => void drop(p.id)} /></li>)}</ul>
        </section>}
      </div>
    </Modal>
  );
}

/** Viền trắng bốn ô quanh mã là phần bắt buộc để máy ảnh nhận ra, kể cả khi màn hình đang ở chế độ tối. */
function Qr({ text }: { text: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), all = [...Array(n).keys()];
  return (
    <svg className="qr" viewBox={`-4 -4 ${n + 8} ${n + 8}`} role="img" aria-label="Mã QR để nối điện thoại" shapeRendering="crispEdges">
      <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="#fff" /><path fill="#000" d={all.flatMap(y => all.filter(x => qr.isDark(y, x)).map(x => `M${x} ${y}h1v1h-1z`)).join('')} />
    </svg>
  );
}
