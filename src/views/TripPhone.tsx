// Lịch công tác trên điện thoại: đủ 7 ngày trong bề ngang, chạm một ngày thì các chuyến của ngày đó mở ra ngay dưới tuần ấy.
import { useKept } from '../kept';
import * as L from '../logic';
import type { Span } from '../period';
import { holidayOn, isOff, settingsOf } from '../settings';
import { useAccess } from '../store';
import { stateOf, toneOf, workNames, type Visit } from '../trips';
import { briefName, dm, wd } from '../ui';
import { openTrip, whenOf } from './TripForm';
import { crew, isMine, NoTrip, useVisits, weekOf } from './TripViews';

export function TripPhone({ span: { start, end }, find, unit }: { span: Span; find: string; unit?: string }) {
  const { me } = useAccess();
  const { db, shown, bad, names, none } = useVisits(find, unit);
  const s = settingsOf(db), now = L.today();
  const [day, setDay] = useKept('dieu-phoi/ngay', now);
  const look = (v: Visit) => `${toneOf(v, s)} s-${stateOf(v, now)}${bad.get(v.id)?.size ? ' bad' : ''}${isMine(v, me) ? ' mine' : ''}`;
  const card = (v: Visit) => (
    <button type="button" key={v.id} className={`trip ${look(v)}`} onClick={() => openTrip(v)}>
      <b>{v.title}</b>{v.place && <em>{v.place}</em>}
      <span>{crew(v, names, bad.get(v.id))}</span>
      <small>{[whenOf(v), workNames(v, s), !v.firm && 'Dự kiến'].filter(Boolean).join(', ')}</small>
    </button>
  );
  const undated = shown.filter(v => !v.from).sort((a, b) => a.month.localeCompare(b.month));
  return (
    <>
      {none(start, end) && <NoTrip />}
      <div className="tp" role="region" aria-label="Lịch công tác">
        <div className="tp-head" aria-hidden="true">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => <span key={d}>{d}</span>)}</div>
        {L.range(start, end).filter(d => L.weekday(d) === 1).map(w => {
          const last = L.addDays(w, 6), { list, count } = weekOf(shown, w), here = day >= w && day <= last;
          const today = here ? shown.filter(v => v.from && v.from <= day && v.to >= day).sort((a, b) => a.from.localeCompare(b.from)) : [];
          return (
            <section key={w}>
              <div className="tp-week" style={{ gridTemplateRows: `30px repeat(${Math.max(1, count)}, 20px) 4px` }}>
                {L.range(w, last).map((d, i) => {
                  const n = list.filter(x => x.a <= i && x.b >= i).length;
                  return (
                    <button type="button" key={d} aria-expanded={d === day} style={{ gridColumn: i + 1 }} onClick={() => setDay(d === day ? '' : d)}
                      aria-label={[`${wd(d)} ${dm(d)}`, holidayOn(s, d), `${n} chuyến`].filter(Boolean).join(', ')}
                      className={`tp-date${isOff(s, d) ? ' off' : ''}${d === now ? ' now' : d < now ? ' past' : ''}`}><span>{!i || d.endsWith('-01') ? dm(d) : Number(d.slice(8))}</span></button>
                  );
                })}
                {list.map(({ v, a, b, lane }) => (
                  <span key={v.id} aria-hidden="true" className={`trip ${look(v)}${v.from < w ? ' cut-l' : ''}${v.to > last ? ' cut-r' : ''}`} style={{ gridColumn: `${a + 1} / ${b + 2}`, gridRow: lane + 2 }}>{briefName(v.title)}</span>
                ))}
              </div>
              {here && <div className="tp-day"><h3>{wd(day)} {dm(day)}{holidayOn(s, day) && <small>{holidayOn(s, day)}</small>}</h3>
                {today.map(card)}{!today.length && <p>Không có chuyến nào</p>}</div>}
            </section>
          );
        })}
      </div>
      {undated.length > 0 && <div className="tp tp-day"><h3>Chưa có ngày</h3>{undated.map(card)}</div>}
    </>
  );
}
