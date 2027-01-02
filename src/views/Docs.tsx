import { useDeferredValue, useRef, useState } from 'react';
import '../docs.css';
import { bytes } from '../disk';
import { becomeHub, docs, hubHere, pick, reveal, useDocs } from '../docs';
import { clientOf, kindYear, labelOf, plain } from '../customers';
import { useKept } from '../kept';
import { today } from '../logic';
import { dropMenu, openDialog } from '../menu';
import { useStored } from '../personal';
import { useAccess, useStore } from '../store';
import { isTemp, type Doc, type Job, type Live } from '../transfer';
import type { Project } from '../types';
import { DeleteButton, dmy, Modal } from '../ui';
import { useSubmit } from './Gate';

const KIND: Record<Doc['kind'], string> = { nop: 'Đã nộp', cu: 'Tài liệu cũ' };
export const openDocs = (p: Pick<Project, 'id' | 'company'>) => openDialog(close => <ProjectDocs project={p} onClose={close} />);

/** Máy này đang là máy lưu hồ sơ. */
export function useHere() {
  const { docs: d, lost } = useDocs(), access = useAccess();
  useStored('quan-ly-du-an/may-luu-ho-so');
  const here = hubHere();
  if (__DEMO__) return access.admin ? { device: '', dir: 'D:\\Hồ sơ' } : null;
  return access.admin && !lost && here && d?.hub?.device === here.device ? here : null;
}

export function Docs() {
  const { db } = useStore(), { admin, me, can } = useAccess();
  const { docs: d, error, jobs, live } = useDocs();
  const [q, setQ] = useKept('ho-so/tim', '');
  const words = plain(useDeferredValue(q).trim());
  const of = (id: string) => d?.list.filter(x => x.project === id) ?? [];
  const known = new Set(db.projects.map(p => p.id));
  const latest = (id: string) => of(id)[0]?.at ?? '';
  /** Nhân viên thấy trước dự án mình còn phải nộp, rồi tới dự án mình đã nộp. */
  const rank = (p: Project) => (!me || !can(p, 'hoso') ? 2 : of(p.id).some(x => x.kind === 'nop') ? 1 : 0);
  const rows = db.projects.filter(p => !words || plain(`${p.company} ${clientOf(db, p.id)?.name ?? ''} ${kindYear(p)}`).includes(words) || of(p.id).some(x => plain(x.name).includes(words)))
    .sort((a, b) => rank(a) - rank(b) || latest(b.id).localeCompare(latest(a.id)) || a.company.localeCompare(b.company, 'vi'));
  const orphans = d?.list.filter(x => !known.has(x.project) && (!words || plain(x.name).includes(words))) ?? [];
  return (
    <>
      {admin && <Machine />}
      {error && !d && <p className="warn" role="alert">{error}</p>}
      {jobs.length > 0 && <section className="panel"><h2>Đang chuyển</h2><ul className="docs">{jobs.map(j => <JobRow key={j.id} job={j} live={live[j.id]} withProject />)}</ul></section>}
      <div className="tools"><input type="search" aria-label="Tìm dự án hoặc file" placeholder="Tìm dự án hoặc file" value={q} onChange={e => setQ(e.target.value)} />{!admin && <Machine />}</div>
      {!d ? !error && <p role="status">Đang mở...</p> : !rows.length && !orphans.length ? <p className="empty-note">{words ? 'Không có dự án hay file nào khớp' : 'Chưa có dự án nào'}</p> : <div className="scroll" tabIndex={0} role="region" aria-label="Hồ sơ theo dự án">
        <table className="docs-table">
          <thead><tr><th>Dự án</th><th>Hồ sơ</th><th aria-label="Thao tác" /></tr></thead>
          <tbody>
            {rows.map(p => (
              <tr key={p.id} data-project={p.id}>
                <td className="name"><button type="button" className="link" onClick={() => openDocs(p)}>{p.company}</button>{kindYear(p) && <small>{kindYear(p)}</small>}</td>
                <td><DocList list={of(p.id)} company={p.company} /></td>
                <td><Add project={p} /></td>
              </tr>
            ))}
            {orphans.length > 0 && <tr><td className="name">Dự án đã xoá</td><td><DocList list={orphans} company="Dự án đã xoá" /></td><td /></tr>}
          </tbody>
        </table>
      </div>}
    </>
  );
}

/** Máy lưu hồ sơ là máy nào, đang bật không. */
function Machine() {
  const { user } = useStore();
  const access = useAccess();
  const { docs: d, hubError } = useDocs(), here = useHere();
  const [moving, setMoving] = useState(false);
  const choose = useSubmit(async () => { if (user && await becomeHub(user)) setMoving(false); });
  if (!d) return null;
  const { hub } = d;
  if (!hub) return (
    <div className="warn no-manager" role="alert">
      <span>Chưa có máy lưu hồ sơ nên chưa gửi được file.</span>
      {access.admin && <button type="button" className="primary" disabled={choose.busy} onClick={() => void choose.submit()}>Dùng máy này để lưu hồ sơ</button>}
      {choose.error}
    </div>
  );
  const state = <span className={hub.on ? 'tag on' : 'tag bad'}>{hub.on ? 'Đang bật' : 'Đang tắt'}</span>;
  if (!access.admin) return <p className="machine-line" title={hub.name}>Máy lưu hồ sơ {state}</p>;
  return (
    <section className="panel machine">
      <div className="panel-head">
        <h2>Máy lưu hồ sơ</h2>
        {state}
      </div>
      <p>{here ? <>Máy này, thư mục <b>{here.dir}</b></> : hub.name}</p>
      {hubError && access.admin && <div className="warn no-manager" role="alert"><span>{hubError}</span><button type="button" onClick={() => docs()?.clearHubError()}>Đóng</button></div>}
      {access.admin && <div className="row">
        {here ? <>
          <button type="button" onClick={() => void reveal(here.dir)}>Mở thư mục</button>
          <button type="button" disabled={choose.busy} onClick={() => void choose.submit()}>Đổi thư mục</button>
        </> : moving ? <>
          <span className="warn">Hồ sơ cũ vẫn nằm ở {hub.name}. Sau khi đổi, nhân viên không tải được những file đó.</span>
          <button type="button" className="danger" disabled={choose.busy} onClick={() => void choose.submit()}>Vẫn đổi sang máy này</button>
          <button type="button" autoFocus onClick={() => setMoving(false)}>Giữ như cũ</button>
        </> : <button type="button" onClick={() => setMoving(true)}>Chuyển sang máy này</button>}
      </div>}
      {choose.error}
    </section>
  );
}

function ProjectDocs({ project, onClose }: { project: Pick<Project, 'id' | 'company'>; onClose: () => void }) {
  const { db } = useStore();
  const { docs: d, jobs, live, error } = useDocs();
  const p = db.projects.find(x => x.id === project.id), list = d?.list.filter(x => x.project === project.id) ?? [], mine = jobs.filter(j => j.project === project.id);
  return (
    <Modal title={`Hồ sơ ${p ? labelOf(db, p) : project.company}`} onClose={onClose}>
      <div className="body">
        {error && !d && <p className="warn" role="alert">{error}</p>}
        {d && !d.hub && <p className="warn">Chưa có máy lưu hồ sơ nên chưa gửi được file.</p>}
        {d?.hub && !d.hub.on && <p className="warn">Máy lưu hồ sơ đang tắt.</p>}
        {mine.length > 0 && <ul className="docs">{mine.map(j => <JobRow key={j.id} job={j} live={live[j.id]} />)}</ul>}
        {!d ? !error && <p role="status">Đang mở...</p> : list.length ? <DocList list={list} company={project.company} /> : !mine.length && <p>Chưa có hồ sơ</p>}
        {p && <Add project={p} />}
      </div>
    </Modal>
  );
}

/** Nút nộp, hoặc nút gắn file khi đang ngồi ở máy lưu hồ sơ. */
export function Add({ project: p }: { project: Project }) {
  const { db } = useStore(), access = useAccess(), here = useHere(), { docs: d } = useDocs(), name = labelOf(db, p);
  const run = useSubmit(async () => {});
  const go = async (folder: boolean) => {
    run.setError('');
    try {
      for (const from of await pick(folder, here ? `Gắn vào ${name}` : `Nộp hồ sơ ${name}`)) await (here ? docs()?.attach : docs()?.submit)?.(p.id, p.company, from, folder);
    } catch (e) { run.setError(e instanceof Error ? e.message : String(e)); }
  };
  if (!d?.hub || (!here && (access.admin || !access.can(p, 'hoso')))) return null;
  const verb = here ? 'Gắn' : 'Nộp';
  return <div className="row docs-add"><button type="button" aria-haspopup="menu" aria-label={`${verb} hồ sơ ${name}`} onClick={e => dropMenu(e, '', [{ label: `${verb} thư mục`, run: () => void go(true) }, { label: `${verb} file`, run: () => void go(false) }])}>{verb} hồ sơ</button>{run.error}</div>;
}

export function DocList({ list, company }: { list: Doc[]; company: string }) {
  /** File đã tải về mà không còn ở chỗ cũ, tải lại được. */
  const [lost, setLost] = useState<string[]>([]);
  const access = useAccess(), here = useHere(), { jobs } = useDocs();
  const drop = useSubmit(async () => {});
  const going = useRef(new Set<string>());
  const remove = (id: string) => {
    if (going.current.has(id)) return;
    going.current.add(id);
    drop.setError('');
    void docs()?.drop(id).catch(e => drop.setError((e as Error).message)).finally(() => going.current.delete(id));
  };
  return (
    <>
      <ul className="docs">
        {list.map(x => {
          const job = jobs.find(j => j.id === x.id);
          return (
            <li key={x.id}>
              <div><b>{x.name}</b><small>{x.ready ? KIND[x.kind] : 'Chưa gửi xong'}, {bytes(x.size)}, {x.who}, {dmy(today(new Date(x.at)))}</small></div>
              {here && x.ready ? <button type="button" onClick={() => void reveal(x.path).catch(() => drop.setError(`Không thấy ${x.path}`))}>Mở thư mục</button>
                : x.ready && (!job || job.saved) && (job?.saved && !lost.includes(job.saved) ? <button type="button" onClick={() => void reveal(job.saved).catch(() => { setLost([...lost, job.saved]); drop.setError(`Không thấy ${job.saved}`); })}>Mở thư mục</button>
                  : <button type="button" onClick={() => { drop.setError(''); void docs()?.fetchDoc(x, company).catch(e => drop.setError(`Chưa tải được: ${e instanceof Error ? e.message : String(e)}`)); }}>Tải về</button>)}
              {(access.edit || access.admin || (x.mine && !x.ready)) && !job && <DeleteButton label="Gỡ" sure="Gỡ khỏi dự án" onDelete={() => remove(x.id)} />}
            </li>
          );
        })}
      </ul>
      {drop.error}
    </>
  );
}

const STATE: Record<Live['state'], string> = { nen: 'Đang nén', cho: 'Chờ máy lưu hồ sơ', noi: 'Đang nối', chay: '', xong: 'Xong', loi: '' };
function JobRow({ job: j, live, withProject }: { job: Job; live?: Live; withProject?: boolean }) {
  const { db } = useStore(), p = db.projects.find(x => x.id === j.project);
  const { docs: d } = useDocs(), s = live?.state ?? 'cho', percent = live?.total ? Math.floor(live.done / live.total * 100) : 0;
  const off = useSubmit(async () => { await docs()?.cancel(j); });
  const waiting = s === 'loi' && !d?.hub?.on && !isTemp(j);
  const text = j.saved ? 'Đã tải về' : waiting ? STATE.cho : s === 'loi' ? live?.error : s === 'chay' ? `${j.op === 'gui' ? 'Đang gửi' : 'Đang tải'} ${percent}%, ${bytes(live?.done ?? 0)} / ${bytes(live?.total ?? 0)}`
    : s === 'nen' && live?.total ? `Đang nén ${percent}%` : s === 'cho' && d?.hub?.on ? 'Chờ tới lượt' : STATE[s];
  return (
    <li>
      <div><b>{j.name}</b><small className={s === 'loi' && !waiting ? 'red' : undefined}>{withProject && `${p ? labelOf(db, p) : j.company}. `}{text}</small>
        {!j.saved && (s === 'chay' || s === 'nen') && <progress max={100} value={percent} aria-label={`Tiến độ ${j.name}`} />}{off.error}</div>
      {j.saved ? <button type="button" onClick={() => void reveal(j.saved).catch(() => off.setError(`Không thấy ${j.saved}`))}>Mở thư mục</button> : <>
        {s === 'loi' && !waiting && <button type="button" onClick={() => docs()?.now(j)}>Thử lại</button>}
        {s !== 'xong' && <button type="button" className="danger" disabled={off.busy} onClick={() => void off.submit()}>Huỷ</button>}
      </>}
    </li>
  );
}
