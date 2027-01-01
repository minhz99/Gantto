// Thông tin dự án cho người chỉ xem: bản web trên điện thoại, và nhân viên mở dự án của người khác.
import { useEffect, useRef, useState } from 'react';
import '../gantt.css';
import '../project.css';
import { dialOf, findClient } from '../customers';
import * as L from '../logic';
import { roleName, settingsOf, stageName, stageTone, waitName } from '../settings';
import { baseOf, unitRows } from '../units';
import { stepHue } from '../stepcolor';
import { useStore } from '../store';
import { urgency } from '../track';
import type { OwnField, Project } from '../types';
import { Clash, dm, dmy, leftText, Modal } from '../ui';
import { ClientDialog } from './Customers';

const ownText = (f: OwnField, v: string) => (f.kind === 'co' && v === '1' ? 'Có' : f.kind === 'ngay' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? dmy(v) : v);

export function ProjectFacts({ initial, onClose }: { initial: Project; onClose: () => void }) {
  const { db } = useStore(), s = settingsOf(db), now = L.today(), hue = stepHue(s);
  const [past, setPast] = useState(false);
  const found = db.projects.find(x => x.id === initial.id), last = useRef(initial), p = found ?? last.current, stage = L.stageOf(db, p, now), open = stage !== 'xong' && stage !== 'tamdung';
  // Dự án vừa bị xoá thì vẫn hiện bản thấy lần cuối, không phải bản lúc mở hộp.
  useEffect(() => { if (found) last.current = found; }, [found]);
  const client = findClient(db, p.company), before = client?.projects.filter(x => x.id !== p.id).length ?? 0;
  const name = (id: string) => db.people.find(x => x.id === id)?.name ?? '';
  const steps = L.steps(db, p, now).filter(x => !L.isEdge(x) || L.kindOf(x) === 'han');
  const waited = L.waited(p, now);
  const facts = (list: [string, string | false][]) => {
    const has = list.filter((x): x is [string, string] => !!x[1]);
    return has.length > 0 && <dl>{has.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
  };
  const contact = facts([['Người liên hệ', p.contact], ['Số điện thoại', p.phone], ['Địa chỉ', p.address], ['Ngành nghề', p.industry]]);
  const more = facts([...s.fields.map((f): [string, string] => [f.name, ownText(f, p.extra[f.key] ?? '')]), ['Ghi chú', p.note]]);
  return (
    <>
      <Modal title={p.company} onClose={onClose}>
        <div className="body facts">
          <Clash on={false} gone={!found} />
          <div className="facts-top">
            <span className={'tag s-' + stageTone(stage)}>{stageName(s, stage)}</span>
            {p.type && <span>{p.type}</span>}
            {p.waiting && <span className="tag wait">{waitName(s, p.waiting)}{waited !== null && ` ${waited} ngày`}</span>}
            {before > 0 && <button type="button" onClick={() => setPast(true)}>Dự án đã làm ({before})</button>}
          </div>
          {facts([...unitRows(s, p).filter(u => u.people.length || baseOf(s, u.key) === 'KT').map((u): [string, string] => [roleName(s, u.key), u.people.map(name).join(', ') || 'Chưa phân công']), [roleName(s, 'helpers'), p.helpers.map(name).filter(Boolean).join(', ')], ['Ngày ký hợp đồng', dmy(p.signed)]])}
          {steps.length > 0 && <section><h3>Các mốc</h3>
            <ul className="facts-steps">{steps.map(x => {
              const { from, to } = L.extent(x), day = (d: string) => (d.slice(0, 4) === now.slice(0, 4) ? dm(d) : dmy(d));
              return (
                <li key={x.key}>
                  <i className={`mark c-${hue(x)} ${x.state}`} />
                  <span>{L.kindOf(x) === 'han' && !x.product ? 'Thời hạn' : x.name}</span>
                  <time>{!to ? 'Chưa có ngày' : from !== to ? `${day(from)} – ${day(to)}` : day(to)}</time>
                  {x.state === 'done' ? <span className="tag">Đã xong</span> : open && x.plan ? <span className={`tag ${urgency(x.plan, now)}`}>{leftText(x.plan, now)}</span> : <span />}
                </li>
              );
            })}</ul></section>}
          {contact && <section><h3>Khách hàng</h3>{contact}
            {__WEB__ && dialOf(p.phone) && <a className="call" href={`tel:${dialOf(p.phone)}`}>Gọi {p.contact || p.phone}</a>}</section>}
          {p.data.length > 0 && <section><h3>Số liệu cần xin (có {p.data.filter(x => x.state === 'co').length}/{p.data.filter(x => x.state !== 'khong').length})</h3>
            {facts([['Còn thiếu', p.data.filter(x => x.state === 'thieu').map(x => x.name).join(', ')]])}</section>}
          {more && <section><h3>Thông tin thêm</h3>{more}</section>}
        </div>
      </Modal>
      {past && client && <ClientDialog client={client} onClose={() => setPast(false)} />}
    </>
  );
}
