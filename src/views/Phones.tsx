// Trong Gantto trên máy tính: hiện mã QR cho điện thoại quét, xác nhận, xem và gỡ các điện thoại đã nối.
import { useCallback, useEffect, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import type { Pairing, Phone } from '../backend';
import { today } from '../logic';
import { pairUrl, secret } from '../pairing';
import { backend, useStore } from '../store';
import { Copy, DeleteButton, dmy, Modal } from '../ui';
import { useSubmit } from './Gate';

const ASK_MS = 1500;
/** Được cho vào rồi mà sau chừng này lần hỏi, khoảng 20 giây, vẫn chưa thấy điện thoại trong danh sách thì coi như hỏng. */
const WAITS = 13;

/** Địa chỉ bản web của công ty, rỗng là chưa có hoặc tài khoản này không dùng. */
export function useSite() {
  const { user, online } = useStore();
  const [site, setSite] = useState('');
  const may = online && !!user && user.role !== 'admin';
  useEffect(() => {
    if (!may) return;
    let live = true;
    const ask = () => void backend.then(b => b.siteAddress()).then(s => { if (live) setSite(s); }, () => {});
    ask();
    const t = setInterval(ask, 3_600_000);
    return () => { live = false; clearInterval(t); };
  }, [may]);
  return may ? site : '';
}

export function Phones({ site, onClose }: { site: string; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const [pair, setPair] = useState<{ id: string; url: string } | null>(null);
  const [state, setState] = useState<Pairing | null>(null);
  /** Đã bấm Cho vào, chờ điện thoại mở xong. */
  const [step, setStep] = useState<'' | 'wait' | 'in' | 'gone'>('');
  const [list, setList] = useState<Phone[]>([]), [error, setError] = useState('');
  /** Số người dùng gõ lại từ điện thoại. Không hiện số ở đây, để ai chụp được mã QR mà quét trước cũng không lọt vào chỉ vì một cú bấm nhầm. */
  const [typed, setTyped] = useState('');
  /** Những máy đã nối từ trước lúc bấm Cho vào, null là chưa bấm. */
  const had = useRef<Set<string> | null>(null);
  const { submit, busy, error: refused, setError: setRefused } = useSubmit(async () => {
    setError('');
    if (!pair || !state) return;
    if (typed !== state.number) throw new Error('Số không khớp. Nếu điện thoại của bạn đang báo lỗi thì có máy khác vừa quét mã: bấm Không phải tôi rồi tạo mã mới.');
    const b = await backend;
    had.current = new Set((await b.phones()).map(p => p.id));
    // Mất mạng lúc chờ trả lời thì có thể máy chủ đã cho vào rồi, nên vẫn coi như đã bấm.
    try { await b.pairAnswer(pair.id, typed, true); } catch (e) { if ((e as { status?: number }).status !== 0) had.current = null; throw e; }
    if (had.current) setStep(s => s || 'wait');
  });
  const load = useCallback(() => backend.then(b => b.phones()).then(setList, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load, step]);

  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout>, waits = 0;
    had.current = null;
    setPair(null); setState(null); setStep(''); setError(''); setRefused(''); setTyped('');
    void (async () => {
      const b = await backend, code = secret();
      const id = await b.pairStart(code);
      if (!live) return void b.pairAnswer(id, '', false).catch(() => {});
      setPair({ id, url: pairUrl(site, code) });
      const ask = async () => {
        try {
          const s = await b.pairState(id);
          if (!live) return;
          if (s) { setState(s); if (s.allowed) setStep('wait'); }
          else {
            // Máy chủ xoá mã ngay khi điện thoại vào, cũng như khi mã hết hạn. Chỉ danh sách máy mới cho biết là trường hợp nào.
            const before = had.current, now = before && await b.phones();
            if (!live) return;
            const joined = now?.some(p => !before?.has(p.id));
            if (joined || !now || ++waits > WAITS) { setError(''); return setStep(joined ? 'in' : 'gone'); }
          }
        } catch { /* mất mạng thì hỏi lại */ }
        if (live) timer = setTimeout(() => void ask(), ASK_MS);
      };
      await ask();
    })().catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; clearTimeout(timer); };
  }, [round, site, setRefused]);
  // Đóng hộp thoại hoặc tạo mã khác thì mã đang hiện hết tác dụng, trừ khi đã cho vào.
  useEffect(() => () => { if (pair) void backend.then(b => b.pairState(pair.id).then(s => (s && !s.allowed && !had.current ? b.pairAnswer(pair.id, '', false) : undefined))).catch(() => {}); }, [pair]);

  const refuse = async () => {
    if (!pair) return;
    setError('');
    setRefused('');
    try { await (await backend).pairAnswer(pair.id, '', false); setRound(round + 1); } catch (e) { setError((e as Error).message); }
  };
  const drop = async (id: string) => { setError(''); try { await (await backend).dropPhone(id); await load(); } catch (e) { setError((e as Error).message); } };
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
              <form className="pair-type" onSubmit={submit}>
                <label>Gõ số đang hiện trên điện thoại của bạn<input inputMode="numeric" autoComplete="off" maxLength={3} value={typed} onChange={e => setTyped(e.target.value.replace(/\D/g, ''))} autoFocus /></label>
                <div className="row"><button className="primary" disabled={typed.length !== 3 || busy}>Cho vào</button><button type="button" className="danger" disabled={busy} onClick={() => void refuse()}>Không phải tôi</button></div>
                {refused}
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
