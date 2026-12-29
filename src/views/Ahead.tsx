import '../ahead.css';
import * as L from '../logic';
import { useAccess, useStore } from '../store';
import { holidayOn, isMine, isOff, settingsOf } from '../settings';
import { isTask } from '../units';
import { daysOf, visitsOf } from '../trips';
import { dm, wd } from '../ui';

const WEEKS = 5;
/** Quá số này thì ghi "+n" thay cho vẽ thêm. */
const MOST = 5;

/** Năm tuần kể từ thứ 2 tuần này: mỗi ngày có bao nhiêu mốc, bao nhiêu hạn hợp đồng, mấy người đi công tác. Bấm một ngày để xem riêng ngày đó. */
export function Ahead({ who, day, onDay }: { who: string; day: string; onDay: (d: string) => void }) {
  const { db, others } = useStore(), set = settingsOf(db);
  const access = useAccess(), now = L.today(), start = L.monday(now), end = L.addDays(start, WEEKS * 7 - 1);
  const projects = who ? db.projects.filter(p => isMine(set, p, who)) : db.projects;
  const jobs = L.groupBy(projects.flatMap(p => L.dueSteps(db, p, now, L.diffDays(now, end)).filter(s => s.plan >= start && (!who || isTask(set, p, s, who)))), s => s.plan);
  const away = L.groupBy(daysOf(visitsOf(db, others), start, end, set).filter(a => !who || a.person === who), a => a.date);
  return (
    <section className="panel ahead" aria-label={`${WEEKS} tuần tới`}>
      <div className="panel-head">
        <h2>{WEEKS} tuần tới</h2>
        <p className="legend"><span><i className="ahead-step" />Mốc</span><span><i className="ahead-due" />Hạn hợp đồng</span><span><i className="ahead-step late" />Trễ</span><span><i className="ahead-away" />Người đi công tác</span></p>
      </div>
      <div className="ahead-scroll" tabIndex={0} role="group" aria-label="Các ngày">
        <div className="ahead-days">
          {L.range(start, end).map(d => {
            const list = (jobs.get(d) ?? []).sort((a, b) => Number(L.kindOf(b) === 'han') - Number(L.kindOf(a) === 'han'));
            const due = list.filter(s => L.kindOf(s) === 'han').length, out = new Set(away.get(d)?.map(a => a.person)).size;
            const said = [holidayOn(set, d), `${list.length - due} mốc`, due > 0 && `${due} hạn hợp đồng`, `${out} người đi công tác`].filter(Boolean).join(', ');
            return (
              <button type="button" key={d} aria-pressed={d === day} title={`${wd(d)} ${dm(d)}: ${said}`} aria-label={`${wd(d)} ${dm(d)}: ${said}`}
                disabled={!list.length && !out && !access.edit} onClick={() => onDay(d === day ? '' : d)}
                className={[isOff(set, d) && 'off', L.weekday(d) === 1 && 'mon', d === now && 'now', d < now && 'past'].filter(Boolean).join(' ')}>
                <span className="ahead-marks">
                  {list.length > MOST && <small>+{list.length - MOST + 1}</small>}
                  {list.slice(0, list.length > MOST ? MOST - 1 : MOST).map((s, i) => <i key={i} className={`${L.kindOf(s) === 'han' ? 'ahead-due' : 'ahead-step'}${s.state === 'late' ? ' late' : ''}`} />)}
                </span>
                <span className="ahead-out">{out > 0 && out}</span>
                <span className="ahead-date"><small>{wd(d)}</small>{d.endsWith('-01') || d === start ? <b className="full">{dm(d)}</b> : <b>{Number(d.slice(8))}</b>}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
