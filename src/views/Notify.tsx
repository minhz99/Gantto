// Bật, tắt và chọn giờ cho thông báo đẩy trên điện thoại.
import { useEffect, useState } from 'react';
import type { PushPrefs } from '../backend';
import { canPush, keepUp, turnOff, turnOn, type Can } from '../notify';
import { settingsOf, staffMay, tabOn } from '../settings';
import { backend, useStore } from '../store';
import { Modal } from '../ui';
import { LoadError, useSubmit } from './Gate';

const WHY: Record<Exclude<Can, 'ok'>, string> = {
  inside: 'Trang đang mở trong Zalo hoặc Facebook nên không nhận được thông báo. Mở bằng Chrome hoặc Safari rồi bật ở đó.',
  'ios-home': 'Trên iPhone và iPad, thông báo chỉ tới khi đã thêm trang ra màn hình chính, từ iOS 16.4 trở lên. Bấm Tạo ứng dụng, mở ứng dụng vừa tạo rồi bật thông báo ở đó.',
  old: 'Trình duyệt này không nhận được thông báo. Trên iPhone và iPad cần iOS 16.4 trở lên và đã thêm trang ra màn hình chính.',
  denied: 'Bạn đã chặn thông báo của trang này. Mở cài đặt trang web của trình duyệt, cho phép Thông báo, rồi quay lại bật.',
};
const HOURS = [5, 6, 7, 8, 9, 10];

export function Notify() {
  const [open, setOpen] = useState(false);
  useEffect(() => { void keepUp().catch(() => {}); }, []);
  return (
    <>
      <button type="button" className="to-notify" aria-label="Thông báo" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.8V3a1.5 1.5 0 0 0-3 0v1.2A7 7 0 0 0 5 11v5l-2 2v1h18v-1z" /></svg><span>Thông báo</span>
      </button>
      {open && <Modal title="Thông báo" onClose={() => setOpen(false)}><Body /></Modal>}
    </>
  );
}

function Body() {
  const { db, user } = useStore(), s = settingsOf(db);
  const [key, setKey] = useState<string | null>(null), [on, setOn] = useState(false), [prefs, setPrefs] = useState<PushPrefs>({ morning: 7, remind: false });
  const [said, setSaid] = useState('');
  // Cho phép lại trong cài đặt trình duyệt rồi quay về thì xem lại.
  const [, look] = useState(0), can = canPush();
  useEffect(() => { const f = () => look(n => n + 1); addEventListener('focus', f); document.addEventListener('visibilitychange', f); return () => { removeEventListener('focus', f); document.removeEventListener('visibilitychange', f); }; }, []);
  // Hỏi hỏng, như lúc mất mạng, thì chưa biết quản trị đã bật hay chưa.
  const first = useSubmit(async () => {
    const b = await backend, k = await b.pushKey(), mine = k ? await b.pushMine() : null; // không đọc được lựa chọn cũ thì chưa cho bật, kẻo ghi đè
    setKey(k);
    if (mine) { setOn(true); setPrefs({ morning: mine.morning, remind: mine.remind }); }
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  /** Câu báo của lần bấm trước không còn đúng khi đã bấm việc khác. */
  const fresh = () => { setSaid(''); for (const x of [save, stop, test]) x.setError(''); };
  const save = useSubmit(async () => { fresh(); await turnOn(key ?? '', prefs); setOn(true); setSaid('Đã lưu.'); });
  const stop = useSubmit(async () => { fresh(); await turnOff(); setOn(false); });
  const test = useSubmit(async () => { fresh(); await (await backend).pushTest(); setSaid('Đã gửi thử. Thông báo sẽ hiện sau vài giây.'); });
  const busy = save.busy || stop.busy || test.busy;
  return (
    <div className="body notify">
      {!user?.person ? <p className="warn">Tài khoản này chưa gắn với ai trong Nhân sự nên không nhận được thông báo.</p>
        : can !== 'ok' ? <p className="warn">{WHY[can]}</p>
        : key === null ? <>{!first.error && <p>Đang kiểm tra...</p>}<LoadError load={first} /></>
        : !key ? <p className="warn">Người quản trị chưa bật thông báo đẩy. Báo họ mở Gantto Admin, trang Bản web.</p>
        : <form onSubmit={save.submit}>
          <label>Báo mốc cần lo lúc
            <select value={prefs.morning} onChange={e => { setSaid(''); setPrefs({ ...prefs, morning: Number(e.target.value) }); }}>{HOURS.map(h => <option key={h} value={h}>{h} giờ sáng</option>)}</select>
          </label>
          {tabOn(s, 'cham-cong') && staffMay(s, 'cong') && <label className="check"><input type="checkbox" checked={prefs.remind} onChange={e => { setSaid(''); setPrefs({ ...prefs, remind: e.target.checked }); }} />Nhắc lúc 17 giờ 30 nếu hôm nay chưa chấm công</label>}
          {save.error}{stop.error}{test.error}
          {said && <p role="status">{said}</p>}
          <div className="row">
            <button className="primary" disabled={busy}>{on ? 'Lưu' : 'Bật thông báo'}</button>
            {on && <button type="button" disabled={busy} onClick={() => void test.submit()}>Gửi thử</button>}
            {on && <button type="button" disabled={busy} onClick={() => void stop.submit()}>Tắt</button>}
          </div>
        </form>}
    </div>
  );
}
