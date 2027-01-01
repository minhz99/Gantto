import { useEffect, useRef, useState } from 'react';
import '../tv.css';
import * as L from '../logic';
import { useStore } from '../store';
import { dm, wd } from '../ui';
import { ByPerson } from './ByPerson';
import { Gantt } from './Gantt';
import { rowsOf } from './Projects';
import { Legend } from './TripViews';

type View = 'gantt' | 'week';
const PAGE_MS = 15_000;

/** Kiểu chiếu của bản web, khi địa chỉ kết thúc bằng #tv: chữ lớn, tự cuộn và tự đổi giữa tiến độ và lịch. */
export function Tv() {
  const { db, online } = useStore();
  const [clock, setClock] = useState(() => new Date());
  const [view, setView] = useState<View>('gantt');
  const body = useRef<HTMLDivElement>(null);
  const now = L.today();
  const start = L.monday(now);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      const el = body.current?.querySelector('.scroll');
      if (el && el.scrollTop + el.clientHeight < el.scrollHeight - 8) el.scrollBy({ top: el.clientHeight * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      else setView(v => (v === 'gantt' ? 'week' : 'gantt'));
    }, PAGE_MS);
    // Giữ màn hình sáng. Trình duyệt tự bỏ khi trang bị ẩn nên phải xin lại; không cho thì thôi.
    const awake = () => { if (!document.hidden) void navigator.wakeLock?.request('screen').catch(() => {}); };
    awake();
    document.addEventListener('visibilitychange', awake);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', awake); };
  }, []);

  const leave = () => { location.hash = ''; if (document.fullscreenElement) void document.exitFullscreen(); };
  const rows = rowsOf(db, now).filter(r => r.stage !== 'xong');
  return (
    <div className="viewer tv">
      <div className="top"><div className="bar">
        <h1>{view === 'gantt' ? 'Tiến độ dự án' : 'Lịch hai tuần'}</h1>
        <p className="clock"><span role="status">{online ? '' : 'Mất kết nối, đang hiện bản cũ. '}</span>{wd(now)} {dm(now)}, <b>{clock.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</b></p>
        <div className="actions"><button type="button" onClick={leave}>Thoát chiếu</button></div>
      </div></div>
      <main ref={body}>
        {view === 'gantt' ? (rows.length ? <Gantt key={now} rows={rows} /> : <p>Chưa có dự án nào đang làm.</p>) : <>
          <Legend others />
          <ByPerson span={{ start, end: L.addDays(start, 13) }} />
        </>}
      </main>
    </div>
  );
}
