// Màn hình vào của bản web: quét mã QR trong Gantto trên máy tính, không có ô email và mật khẩu.
import { useEffect, useRef, useState } from 'react';
import '../account.css';
import { codeIn, deviceName, elsewhere, secret } from '../pairing';
import { backend, enter, useStore } from '../store';
import { AddToHome } from './AddToHome';
import { Panel } from './Gate';

const ASK_MS = 2000;
/** Ứng dụng trên màn hình chính gắn với một địa chỉ, không tự sang địa chỉ khác được. */
const OTHER = 'Mã QR này là của một địa chỉ khác trang đang mở, có thể bản web vừa đổi tên miền. Quét mã bằng máy ảnh của điện thoại để mở đúng trang, rồi thêm lại Gantto vào màn hình chính.';
const GONE = 'Mã đã hết hạn hoặc bị từ chối. Tạo mã mới trong Gantto rồi quét lại.';

/** `onFail` nhận câu báo khi mã mở từ liên kết không dùng được, `why` là câu báo hiện sẵn. */
export function Pair({ code: first, why = '', onDone, onFail }: { code: string | null; why?: string; onDone: () => void; onFail?: (text: string) => void }) {
  const [code, setCode] = useState(first), [number, setNumber] = useState('');
  const [error, setError] = useState(why), [scanning, setScanning] = useState(false), { unsaved } = useStore();
  useEffect(() => {
    if (!code) return;
    let live = true, timer: ReturnType<typeof setTimeout>;
    const phone = secret();
    const stop = (text: string) => { if (!live) return; if (onFail) return onFail(text); setError(text); setCode(null); setNumber(''); };
    const ask = async () => {
      try {
        const state = await (await backend).pairEnter(code, phone);
        if (!live) return;
        if (state === 'gone') return stop(GONE);
        if (state === 'in') { const opening = enter(); onDone(); return await opening; }
      } catch (e) {
        // Mạng chập chờn thì hỏi tiếp, mã hết hạn thì máy chủ sẽ báo.
        if ((e as { status?: number }).status !== 0) return stop((e as Error).message);
      }
      if (live) timer = setTimeout(() => void ask(), ASK_MS);
    };
    // Chờ một nhịp: React chạy thử hiệu ứng hai lần lúc phát triển, mà mã chỉ nhận máy quét đầu tiên.
    timer = setTimeout(() => void backend.then(b => b.pairScan(code, phone, deviceName(navigator.userAgent))).then(n => { if (live) { setNumber(n); void ask(); } }, (e: Error) => stop(e.message)), 0);
    return () => { live = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  if (code) return (
    <Panel title={number ? 'Gõ số này trên máy tính' : 'Đang nối...'}>
      {number && <><p className="pair-number" role="status">{number}</p><p>Gõ số này vào Gantto trên máy tính rồi bấm <b>Cho vào</b>.</p></>}
    </Panel>
  );
  return (
    <Panel title={document.title}>
      {error && <p className="warn" role="alert">{error}</p>}
      {unsaved > 0 && <p className="warn">Còn {unsaved} thay đổi chưa gửi. Vào lại đúng tài khoản cũ để gửi tiếp.</p>}
      {scanning ? <Scanner onCode={c => { setScanning(false); setError(''); setCode(c); }} onFail={m => { setScanning(false); setError(m); }} onClose={() => setScanning(false)} /> : <>
        <ol className="pair-how"><li>Trên máy tính, mở Gantto</li><li>Bấm tên của bạn ở góc trên, chọn <b>Điện thoại</b></li><li>Quét mã QR hiện ra</li></ol>
        <button type="button" className="primary" onClick={() => setScanning(true)}>Quét mã QR</button>
        <AddToHome />
      </>}
    </Panel>
  );
}

/** Ứng dụng trên màn hình chính của iPhone không dùng chung phiên với Safari, nên phải tự quét được mã. */
function Scanner({ onCode, onFail, onClose }: { onCode: (code: string) => void; onFail: (why: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let live = true, stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout>;
    void (async () => {
      try {
        const [{ default: read }, s] = await Promise.all([import('jsqr'), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })]);
        stream = s;
        if (!live || !video.current) return s.getTracks().forEach(t => t.stop());
        video.current.srcObject = s;
        await video.current.play();
        const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true })!;
        const look = () => {
          const v = video.current;
          if (!live || !v) return;
          const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight, 1));
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          if (canvas.width && canvas.height) {
            pen.drawImage(v, 0, 0, canvas.width, canvas.height);
            const found = read(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
            const code = found && codeIn(found.data, location.href);
            if (code) return onCode(code);
            if (found && elsewhere(found.data, location.href)) return onFail(OTHER);
          }
          timer = setTimeout(look, 150);
        };
        look();
      } catch (e) { if (live) onFail((e as Error).name === 'NotAllowedError' ? 'Chưa cho phép dùng máy ảnh. Bật quyền máy ảnh cho trang này rồi thử lại.' : 'Không mở được máy ảnh.'); }
    })();
    return () => { live = false; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <><video ref={video} className="pair-video" muted playsInline aria-label="Máy ảnh" /><button type="button" onClick={onClose}>Huỷ</button></>;
}
