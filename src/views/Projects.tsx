import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import '../track.css';
import { CLOUD } from '../backend';
import { calledOf, clientOf, clientsOf, plain } from '../customers';
import { useKept } from '../kept';
import * as L from '../logic';
import { dropMenu, openDialog } from '../menu';
import { during, spanOf, type Period } from '../period';
import { store, useStored } from '../personal';
import { usePhone } from '../phone';
import { say, useAccess, useStore } from '../store';
import { allStages, hasPart, inText, inUnit, isMine, settingsOf, stageName, stageTone, stagesOf } from '../settings';
import { isTask, leadsIn, leadsOf } from '../units';
import type { Db, Project, Dept } from '../types';
import { progress, takesPart, urgency } from '../track';
import { dmy, leftText } from '../ui';
import { Board } from './Board';
import { CustomerForm, Customers, matches, openClient } from './Customers';
import { Gantt } from './Gantt';
import { OpenUp } from './OpenUp';
import { PeriodPicker } from './PeriodPicker';
import { ProjectForm } from './ProjectForm';
import { UnitPick, useUnit } from './UnitPick';

type View = 'gantt' | 'board' | 'table' | 'customers';
const VIEWS: [View, string][] = [['gantt', 'Tiến độ dự án'], ['board', 'Việc từng người'], ['table', 'Bảng'], ['customers', 'Khách hàng']];
/** Tên ngắn trên các nút, để cả hàng công cụ vừa bề ngang. */
const SHORT: Record<View, string> = { gantt: 'Tiến độ', board: 'Từng người', table: 'Bảng', customers: 'Khách hàng' };
/** Việc từng người là để người quản lý chia việc, nhân viên không cần. */
export const viewsOf = (me: string) => VIEWS.filter(v => !me || v[0] !== 'board');
/** Dự án kèm những gì suy ra từ mốc và lịch, để các góc nhìn không phải tính lại. */
export interface Row extends Project { stage: string; steps: readonly L.Step[]; next?: L.Step }

/** Gấp nhất ở trên: xếp theo mốc kế tiếp, dự án tạm dừng và đã xong xuống cuối. */
export function rowsOf(db: Db, now: string): Row[] {
  const key = (r: Row) => (r.stage === 'xong' ? '3' : r.stage === 'tamdung' ? '2' : r.next?.plan ? '0' + r.next.plan : '1');
  return db.projects.map((p): Row => {
    const steps = L.steps(db, p, now);
    return { ...p, steps, next: L.nextStep(steps), stage: L.stageOf(db, p, now) };
  }).sort((a, b) => key(a).localeCompare(key(b)));
}

type Filter = '' | 'open' | 'behind' | 'late' | 'near' | 'waiting' | (string & {});
const QUICK: [Filter, string][] = [['open', 'Chưa kết thúc'], ['behind', 'Có mốc trễ'], ['late', 'Quá hạn hợp đồng'], ['near', 'Sắp đến hạn hợp đồng'], ['waiting', 'Đang chờ'], ['', 'Tất cả']];
/** Bộ lọc khớp với hai con số ghi cạnh tên một người, chỉ có trong danh sách khi mở từ con số đó: cột ở trang Nhân sự, và số đem so với mức tối đa (L.openCount). */
const COUNTED: [Filter, string][] = [['phu-trach', 'Đang phụ trách'], ['lam-bao-cao', 'Còn phải làm báo cáo'], ['da-phu-trach', 'Phụ trách']];
/** Khoảng thời gian trong địa chỉ, như `quy.2026-10-01`. */
const periodIn = (text: string): Period | null => { const m = /^(thang|quy|nam)\.(\d{4}-\d{2}-\d{2})$/.exec(text); return m && { unit: m[1] as Period['unit'], at: m[2] }; };
/** Góc nhìn dùng lần trước, nhớ trên từng máy. */
export const VIEW = 'quan-ly-du-an/goc-nhin';

export function Projects() {
  const { db } = useStore(), set = settingsOf(db);
  const access = useAccess(), phone = usePhone();
  const { me } = access, views = viewsOf(me);
  const seen = useStored(VIEW), view = views.find(v => v[0] === seen)?.[0] ?? 'gantt';
  // Trang Tổng quan mở trang này kèm bộ lọc: #du-an/<giai đoạn>/<người>/<khoảng thời gian>.
  const [, asked = '', askedPerson = '', askedPeriod = ''] = location.hash.split('/');
  const filters: [Filter, string][] = [...QUICK, ...COUNTED.filter(f => f[0] === asked), ...allStages(set).map((k): [Filter, string] => [k, stageName(set, k)])];
  // Mở từ một con số thì luôn theo đúng địa chỉ, không nhớ bộ lọc đổi lần trước, kẻo danh sách khác con số vừa bấm. Bấm thẻ Dự án là về bộ lọc mình đang dùng.
  const spot = (name: string) => (asked ? null : `du-an/${name}`);
  const [q, setQ] = useKept(spot('tim'), '');
  const [chosenStage, setStage] = useKept<Filter>(spot('giai-doan'), () => filters.find(f => f[0] && f[0] === asked)?.[0] ?? 'open');
  const stage = filters.some(f => f[0] === chosenStage) ? chosenStage : 'open'; // giai đoạn đang lọc có thể vừa bị xoá trong Cài đặt
  /** Nhân viên bấm thẻ Dự án là thấy dự án của mình trước. Mở từ một con số thì theo đúng địa chỉ. */
  const home = asked ? askedPerson : me;
  const [chosen, setPerson] = useKept(spot('nguoi'), home), person = chosen === me || db.people.some(p => p.id === chosen) ? chosen : ''; // người đang lọc có thể vừa bị xoá
  /** Bộ phận: dự án có người của bộ phận đó tham gia. */
  const [unit, setUnit] = useUnit(spot('bo-phan')), staff = unit ? db.people.filter(p => inUnit(set, p, unit)) : [];
  const [period, setPeriod] = useKept<Period | null>(spot('thoi-gian'), () => periodIn(askedPeriod));
  const [sort, setSort] = useKept<{ by: number; down: boolean } | null>('du-an/xep', null);
  /** Trên điện thoại các ô lọc nằm gọn sau nút Lọc. */
  const [unfold, setUnfold] = useState(false);
  const [edit, setEdit] = useState<Project | null>(null);
  const now = L.today();
  // Thứ tự chỉ tính lại khi bấm "Làm mới" hoặc đổi góc nhìn, để dự án không nhảy chỗ lúc đang xem hay sửa. Dự án vừa thêm nằm trên cùng.
  const [fresh, setFresh] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const order = useMemo(() => new Map(rowsOf(db, now).map((r, i) => [r.id, i])), [fresh, view]);
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  const words = plain(useDeferredValue(q).trim()), found = words ? clientsOf(db).filter(c => matches(c, words)) : [], span = period && spanOf(period);
  const fits = (p: Row, f: Filter) => {
    switch (f) {
      case '': return true;
      case 'open': return p.stage !== 'xong';
      case 'behind': return L.dueSteps(db, p, now, -1).some(s => !me || person !== me || isTask(set, p, s, me));
      case 'late': return L.isOpen(p) && L.deadlineState(p, now, set) === 'qua';
      case 'near': return L.isOpen(p) && L.deadlineState(p, now, set) === 'sap';
      case 'waiting': return L.waited(p, now) !== null;
      case 'phu-trach': return L.isOpen(p) && leadsOf(p).some(x => !person || x === person);
      case 'lam-bao-cao': return L.isWorking(p, set) && leadsIn(set, p, 'KT').some(x => !person || x === person);
      case 'da-phu-trach': return leadsIn(set, p, 'KT').some(x => !person || x === person);
      default: return p.stage === f;
    }
  };
  /** Mọi dự án khớp các ô lọc khác, để ghi số dự án cạnh từng lựa chọn. */
  const planned = useMemo(() => new Set(L.withTrips(db).assignments.map(a => `${a.person} ${a.project}`)), [db]);
  const joins = (p: Project, id: string) => takesPart(p, id) || planned.has(`${id} ${p.id}`);
  const matched = rowsOf(db, now)
    .sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1))
    .filter(p => (!span || during(db, p, span, now))
      // "Của tôi" theo các vai đặt trong Cài đặt, khớp với Việc của tôi. Lọc một người khác thì kể cả nơi họ chỉ có lịch đi.
      && (!person || (person === me ? isMine(set, p, me) : joins(p, person)))
      && (!unit || staff.some(x => joins(p, x.id)))
      && (!words || plain(`${p.company} ${clientOf(db, p.id)?.name ?? ''} ${p.industry} ${p.type}`).includes(words)));
  const rows = matched.filter(p => fits(p, stage));
  const names = (r: Project, base: Dept) => leadsIn(set, r, base).map(name).join(', ');
  const sales = hasPart(set, 'banhang') || db.projects.some(p => p.sales);
  // Bảng: bấm tên cột để xếp, bấm lần nữa để đảo chiều. Ô trống luôn nằm cuối.
  const cols: [string, (r: Row) => string][] = [['Công ty', r => r.company], ['Giai đoạn', r => String(allStages(set).indexOf(r.stage)).padStart(2, '0')],
    ['Việc kế tiếp', r => (r.stage === 'xong' || r.stage === 'tamdung' ? '' : r.next?.plan ?? '')], ['Tiến độ', r => { const { done, total } = progress(r.steps); return total ? (done / total).toFixed(3) : ''; }],
    [set.tech, r => names(r, 'KT')], ...(sales ? [[set.sales, (r: Row) => names(r, 'KD')] as [string, (r: Row) => string]] : []), ['Ngày ký hợp đồng', r => r.signed], ['Thời hạn', r => L.dueOf(r, set)], ['Loại hình', r => r.type]];
  const sorted = !sort || !cols[sort.by] ? rows : [...rows].sort((a, b) => {
    const x = cols[sort.by][1](a), y = cols[sort.by][1](b);
    return !x || !y ? Number(!x) - Number(!y) : x.localeCompare(y, 'vi') * (sort.down ? -1 : 1);
  });
  const periods = <PeriodPicker compact none="Mọi thời gian" units={['thang', 'quy', 'nam']} value={period} onChange={setPeriod} />;
  const used = [stage !== 'open', person !== (asked ? '' : me), unit, period].filter(Boolean).length;
  const clear = () => { setQ(''); setStage('open'); setPerson(asked ? '' : me); setUnit(''); setPeriod(null); };
  // Dự án vừa lưu mà không khớp bộ lọc: mới thêm thì bỏ lọc cho thấy, đang sửa thì báo đã lưu.
  const [just, setJust] = useState<{ id: string; isNew: boolean } | null>(null), hidden = just && !rows.some(r => r.id === just.id) && db.projects.find(p => p.id === just.id);
  useEffect(() => {
    if (!just) return;
    setJust(null);
    if (!hidden) return;
    if (just.isNew) { setQ(''); setStage('open'); setPerson(''); setUnit(''); setPeriod(null); } else say(`Đã lưu ${hidden.company}`);
  }, [just, hidden, setQ, setStage, setPerson, setUnit, setPeriod]);
  const open = (id: string) => setEdit(db.projects.find(p => p.id === id) ?? null);
  return (
    <>
      <div className="tools">
        <div className="seg" role="group" aria-label="Góc nhìn">
          {views.map(([k, label]) => <button type="button" key={k} aria-pressed={k === view} aria-label={label} title={phone ? undefined : label} onClick={() => store(VIEW, k)}>{SHORT[k]}</button>)}
        </div>
        <input type="search" aria-label="Tìm dự án" placeholder="Tìm khách hàng, loại hình" value={q} onChange={e => setQ(e.target.value)} />
        {view !== 'customers' && <>
        <button type="button" className="fold" aria-expanded={unfold} onClick={() => setUnfold(!unfold)}>Lọc{used > 0 && <b>{used}</b>}</button>
        <div className={unfold ? 'filters on' : 'filters'}><select aria-label="Giai đoạn" value={stage} onChange={e => setStage(e.target.value as typeof stage)}>
          {filters.filter(([k]) => k === stage || !allStages(set).includes(k) || stagesOf(set).some(x => x[0] === k) || matched.some(p => p.stage === k)).map(([k, label]) => <option key={k} value={k}>{label} ({matched.filter(p => fits(p, k)).length})</option>)}
        </select>
        <UnitPick value={unit} onChange={u => { setUnit(u); if (person !== me && !db.people.some(p => p.id === person && inUnit(set, p, u))) setPerson(''); }} />
        <select aria-label="Người tham gia" value={person} onChange={e => setPerson(e.target.value)}>
          <option value="">Mọi người</option>
          {me && <option value={me}>Của tôi</option>}
          {db.people.filter(p => p.id !== me && (inUnit(set, p, unit) || p.id === person)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {view !== 'gantt' && periods}</div>
        {(used > 0 || q) && <button type="button" className="icon" title="Xoá lọc" aria-label="Xoá lọc" onClick={clear}><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2.5 3.5h11L9.5 9v5l-3-1.5V9zM12 11.5l4 4M16 11.5l-4 4" /></svg></button>}
        <button type="button" className="icon" title="Làm mới" aria-label="Làm mới" onClick={() => setFresh(fresh + 1)}><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M14.5 7A6 6 0 1 0 15 10M15 3v4h-4" /></svg></button></>}
        {view === 'customers' && access.edit && <button type="button" onClick={() => openDialog(close => <CustomerForm initial={{ id: '', name: '', short: '', projects: [] }} onClose={close} />)}>Thêm khách hàng</button>}
        {CLOUD && access.edit && db.projects.some(p => !p.shared) && <button type="button" className="icon" title="Thêm lựa chọn" aria-label="Thêm lựa chọn" aria-haspopup="menu" onClick={e => dropMenu(e, '', [{ label: 'Quyền xem', run: () => openDialog(close => <OpenUp onClose={close} />) }])}><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9h.01M9 9h.01M14 9h.01" strokeWidth="2.6" /></svg></button>}
        {access.edit && <button type="button" className="primary" onClick={() => setEdit(L.newProject(set, now))}>Thêm dự án</button>}
      </div>
      {view !== 'customers' && found.length > 0 && found.length <= 8 && <div className="found" role="group" aria-label="Khách hàng tìm thấy">
        {found.map(c => <button type="button" key={c.id || c.name} title={c.name} onClick={() => openClient(c)}>{calledOf(c)} <small>{c.projects.length} dự án</small></button>)}
      </div>}
      {view === 'customers' && <Customers words={words} />}
      {view === 'gantt' && <Gantt rows={rows} open={open} fresh={fresh} span={span} tools={periods} />}
      {view === 'board' && <Board rows={rows} person={person} unit={unit} filtered={!!words || !!unit || !!span || stage !== 'open'} open={open} />}
      {view === 'table' && phone && <div className="sort-row">
        <select aria-label="Xếp theo" value={sort?.by ?? ''} onChange={e => setSort(e.target.value === '' ? null : { by: Number(e.target.value), down: false })}>
          <option value="">Gấp nhất ở trên</option>{cols.map(([label], i) => <option key={i} value={i}>Xếp theo {inText(label)}</option>)}
        </select>
        {sort && <button type="button" onClick={() => setSort({ ...sort, down: !sort.down })}>{sort.down ? 'Giảm dần ↓' : 'Tăng dần ↑'}</button>}
      </div>}
      {view === 'table' && (
        <div className="scroll" tabIndex={0} role="region" aria-label="Bảng danh sách dự án">
          <table className="projects">
            <thead><tr>{cols.map(([label], i) => (
              <th key={i} aria-sort={sort?.by === i ? (sort.down ? 'descending' : 'ascending') : undefined}>
                <button type="button" className="sort" onClick={() => setSort({ by: i, down: sort?.by === i && !sort.down })}>{label}<i aria-hidden="true">{sort?.by === i ? (sort.down ? '↓' : '↑') : ''}</i></button></th>
            ))}</tr></thead>
            <tbody>{sorted.map(p => {
              const s = L.deadlineState(p, now, set), due = L.dueOf(p, set), { done, total } = progress(p.steps), next = p.stage !== 'xong' && p.stage !== 'tamdung' && p.next;
              return (
                <tr key={p.id} data-project={p.id}>
                  <td className="name"><button type="button" className="link" onClick={() => open(p.id)}>{p.company}</button>{clientOf(db, p.id)?.short && <small>{clientOf(db, p.id)!.name}</small>}</td>
                  <td><span className={'tag s-' + stageTone(p.stage)}>{stageName(set, p.stage)}</span></td>
                  <td data-label="Việc kế tiếp">{next && <span className="next-cell">{next.name}{next.plan && <span className={`tag ${urgency(next.plan, now)}`}>{leftText(next.plan, now)}</span>}</span>}</td>
                  <td data-label="Tiến độ">{total > 0 && <span className="meter" role="img" aria-label={`${done} trên ${total} mốc đã xong`}><i><b style={{ width: `${(done / total) * 100}%` }} /></i>{done}/{total}</span>}</td>
                  <td data-label={set.tech}>{names(p, 'KT')}</td>{sales && <td data-label={set.sales}>{names(p, 'KD')}</td>}
                  <td data-label="Ngày ký hợp đồng">{dmy(p.signed)}</td>
                  <td data-label="Thời hạn"><span className="next-cell">{dmy(due)}{s && <span className={`tag ${urgency(due, now)}`}>{leftText(due, now)}</span>}</span></td>
                  <td data-label="Loại hình">{p.type}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {!db.projects.length && view !== 'customers' && <p>Chưa có dự án nào.</p>}
      {db.projects.length > 0 && !rows.length && view !== 'customers' && <p>Không có dự án nào khớp bộ lọc.{me && person === me && <> <button type="button" className="link" onClick={() => setPerson('')}>Tìm trong dự án của mọi người</button></>}</p>}
      {edit && <ProjectForm key={edit.id} initial={edit} onSaved={id => setJust({ id, isNew: !edit.id })} onClose={() => setEdit(null)} />}
    </>
  );
}
