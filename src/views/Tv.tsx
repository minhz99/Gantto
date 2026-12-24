import { useEffect, useRef, useState } from 'react';
import '../tv.css';
import * as L from '../logic';
import { logout, useStore } from '../store';
import type { Kind } from '../types';
import { dm, Stepper, wd } from '../ui';
import { ByPerson } from './ByPerson';
import { Gantt } from './Gantt';
import { rowsOf } from './Projects';

type View = 'gantt' | 'week';
const PAGE_MS = 15_000;

/** Trang chỉ xem. Địa chỉ kết thúc bằng #tv là kiểu chiếu: chữ lớn, tự cuộn và tự đổi giữa Gantt và lịch. */
export function Tv() {
  const { db, online } = useStore();
  const [clock, setClock] = useState(() => new Date());
  const [show, setShow] = useState(location.hash === '#tv');
  const [view, setView] = useState<View>('gantt');
  const [week, setWeek] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const now = L.today();
  const start = L.addDays(L.monday(now), (show ? 0 : week) * 7);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 10_000);
    const f = () => setShow(location.hash === '#tv');
    addEventListener('hashchange', f);
    return () => { clearInterval(t); removeEventListener('hashchange', f); };
  }, []);

  useEffect(() => {
    if (!show) return;
    const t = setInterval(() => {
      const el = body.current?.querySelector('.scroll');
      if (el && el.scrollTop + el.clientHeight < el.scrollHeight - 8) el.scrollBy({ top: el.clientHeight * 0.8, behavior: 'smooth' });
      else setView(v => (v === 'gantt' ? 'week' : 'gantt'));
    }, PAGE_MS);
    // Giữ màn hình sáng. Trình duyệt tự bỏ khi trang bị ẩn nên phải xin lại; không cho thì thôi.
    const awake = () => { if (!document.hidden) void navigator.wakeLock?.request('screen').catch(() => {}); };
    awake();
    document.addEventListener('visibilitychange', awake);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', awake); };
  }, [show]);

  const project = () => { location.hash = 'tv'; void document.documentElement.requestFullscreen?.().catch(() => {}); };
  const leave = () => { history.replaceState(null, '', location.pathname + location.search); setShow(false); if (document.fullscreenElement) void document.exitFullscreen(); };
  const rows = rowsOf(db, now).filter(r => r.stage !== 'xong');
  const kinds = Object.entries(L.KINDS) as [Kind, (typeof L.KINDS)[Kind]][];
  return (
    <div className={show ? 'viewer tv' : 'viewer'}>
      <div className="top"><div className="bar">
        <h1>{show ? (view === 'gantt' ? 'Tiến độ dự án' : 'Lịch hai tuần') : 'Quản lý dự án'}</h1>
        <p className="clock" role="status">{online ? '' : 'Mất kết nối, đang hiện bản cũ. '}{wd(now)} {dm(now)}, <b>{clock.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</b></p>
        <div className="actions">
          {show ? <button type="button" onClick={leave}>Thoát chiếu</button> : <>
            <button type="button" onClick={project}>Chiếu lên TV</button>
            <button type="button" onClick={() => void logout()}>Đăng xuất</button></>}
        </div>
      </div></div>
      <main ref={body}>
        {!show && <div className="seg" role="group" aria-label="Góc nhìn">
          <button type="button" aria-pressed={view === 'gantt'} onClick={() => setView('gantt')}>Gantt</button>
          <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>Lịch</button>
        </div>}
        {view === 'gantt' ? (rows.length ? <Gantt key={now.slice(0, 7)} rows={rows} /> : <p>Chưa có dự án nào đang làm.</p>) : <>
          {!show && <div className="tools"><Stepper label={`${dm(start)} đến ${dm(L.addDays(start, 13))}`} now="Hiện tại"
            onPrev={() => setWeek(week - 1)} onNext={() => setWeek(week + 1)} onNow={() => setWeek(0)} /></div>}
          <p className="legend">{kinds.map(([k, v]) => <span key={k}><i className={'k-' + k} />{v.label}</span>)}</p>
          <ByPerson start={start} weeks={2} />
        </>}
        {!show && <p className="hint">Trang này chỉ để xem. Muốn sửa thì mở ứng dụng Quản lý dự án trên máy tính.</p>}
      </main>
    </div>
  );
}
