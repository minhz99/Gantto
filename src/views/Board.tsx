import * as L from '../logic';
import { extraOf } from '../customers';
import { useStore } from '../store';
import { allStages, inText, inUnit, isOver, roleOr, settingsOf, stageName, stagesOf } from '../settings';
import { boardPeople, leadsOf } from '../units';
import type { CSSProperties, ReactNode } from 'react';
import { urgency } from '../track';
import { leftText } from '../ui';
import type { Row } from './Projects';

export function Board({ rows, person, unit, filtered, open }: {
  rows: Row[]; person: string; unit: string; filtered: boolean; open: (id: string) => void;
}) {
  const { db } = useStore();
  const s = settingsOf(db);
  const now = L.today();
  /** Dự án tạm dừng nằm ở cột tên. Giai đoạn đã ngừng dùng mà còn dự án thì vẫn hiện. */
  const ended = rows.length > 0 && rows.every(r => r.stage === 'xong'); // đang lọc riêng dự án đã xong
  const cols = ended ? ['xong' as const] : allStages(s).filter(c => c !== 'tamdung' && c !== 'xong' && (stagesOf(s).some(([k]) => k === c) || rows.some(r => r.stage === c)));
  const joined = new Set(L.withTrips(db).assignments.map(a => a.person + '|' + a.project));
  const active = ended ? rows : rows.filter(r => r.stage !== 'xong');
  const people = (person ? db.people.filter(p => p.id === person) : unit ? db.people.filter(p => inUnit(s, p, unit)) : boardPeople(s, db.people, active)).map(p => {
    const leads = (r: Row) => leadsOf(r).includes(p.id);
    const mine = active.filter(r => leads(r) || r.helpers.includes(p.id) || joined.has(p.id + '|' + r.id)).map(r => ({ ...r, lead: leads(r), helps: r.helpers.includes(p.id) }));
    return { ...p, mine, n: L.openCount(db, p.id) };
  }).filter(p => p.mine.length || !filtered);
  const orphans = person || unit ? [] : active.filter(r => !r.tech);
  const card = (r: Row & { lead: boolean; helps?: boolean }) => (
    <button type="button" key={r.id} data-project={r.id} className={'card' + (r.next?.state === 'late' ? ' late' : '') + (r.lead ? '' : ' join')} onClick={() => open(r.id)}>
      <b>{r.company}</b>{extraOf(db, r) && <small>{extraOf(db, r)}</small>}
      {r.next && <span>{r.next.name}{r.next.plan && <em className={urgency(r.next.plan, now)}>{leftText(r.next.plan, now)}</em>}</span>}
      {!r.lead && <small>{r.helps ? roleOr(s, 'helpers', 'Hỗ trợ') : 'Tham gia'}</small>}
    </button>
  );
  const line = (key: string, title: string, sub: ReactNode, mine: (Row & { lead: boolean; helps?: boolean })[]) => {
    const paused = mine.filter(r => r.stage === 'tamdung');
    return (
      <div className="brow" key={key}>
        <div className="bname" data-person={key || undefined}><b>{title}</b>{sub}
          {paused.map(r => <small key={r.id} data-project={r.id}>{stageName(s, 'tamdung')}: <button type="button" className="link" onClick={() => open(r.id)}>{r.company}</button></small>)}</div>
        {cols.map(c => {
          const list = mine.filter(r => r.stage === c).sort((a, b) => Number(b.lead) - Number(a.lead));
          return <div key={c} className={list.length ? '' : 'none'}><h3>{stageName(s, c)}</h3>{list.map(card)}</div>;
        })}
      </div>
    );
  };
  return (
    <>
      <div className="board" style={{ '--cols': cols.length } as CSSProperties}>
        <div className="brow bhead"><div>Người</div>{cols.map(c => <div key={c}>{stageName(s, c)}</div>)}</div>
        {orphans.length > 0 && line('', `Chưa có ${inText(roleOr(s, 'KT', 'người phụ trách'))}`, null, orphans.map(r => ({ ...r, lead: true })))}
        {people.map(p => line(p.id, p.name,
          (p.dept === 'KT' || !person) && <small className={isOver(s, p.n) ? 'red' : ''}>{roleOr(s, 'KT', 'Phụ trách')} {p.n}{s.max > 0 && `/${s.max}`} dự án</small>, p.mine))}
      </div>
    </>
  );
}
