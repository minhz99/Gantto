// Trang Lưu trữ của quản trị. Tách riêng khỏi các trang nghiệp vụ, để sau này chuyển sang ứng dụng quản trị được.
import { useCallback, useEffect, useRef, useState } from 'react';
import '../storage.css';
import { AUTO, oldProjects, type Archive, type Archives } from '../archive';
import { sameDrive } from '../disk';
import { HAS_DOCS, useDocs } from '../docs';
import { folder } from '../folder';
import { archive, auto, AUTO_KEY, bringBack, setAuto, tend, useWorking, type Failed } from '../hub';
import { today } from '../logic';
import { useStored } from '../personal';
import { levelOf, megabytes, partsOf, percent, PLANS, quotaOf, share, type Use } from '../storage';
import { backend, REMOTE, useAccess, useStore } from '../store';
import { dmy, Field, Modal } from '../ui';
import { useHere } from './Docs';
import { useSubmit } from './Gate';

export function Storage() {
  return <>{HAS_DOCS && <OldProjects />}<Space /></>;
}

const STATE: Record<Archive['state'], string> = { dang: 'Dở dang', giu: 'Chờ sao chép', xong: 'Đã lưu trữ', mo: 'Chờ trả lịch sử' };
/** Dự án đã xong và lâu không ai sửa: chuyển lịch sử sang máy lưu hồ sơ. Với người dùng thì dự án vẫn như cũ. */
function OldProjects() {
  const { db } = useStore(), { docs: d } = useDocs(), here = useHere(), busy = useWorking();
  useStored(AUTO_KEY);
  const [all, setAll] = useState<Archives | null>(null), [off, setOff] = useState<Set<string>>(new Set()), [failed, setFailed] = useState<Failed[]>([]);
  const [asking, setAsking] = useState<'' | 'now' | 'auto'>('');
  const load = useCallback(async () => setAll(await (await backend).archives()), []);
  const first = useSubmit(load);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!busy) void first.submit(); }, [busy]);
  const go = useSubmit(async () => { setAsking(''); setFailed(await archive(picked.map(x => x.project), db)); await load(); });
  if (!all || !d) return first.error || null;
  const old = oldProjects(db, all), picked = old.filter(x => !off.has(x.project.id)), size = picked.reduce((n, x) => n + x.bytes, 0);
  const names = new Map(db.projects.map(p => [p.id, p.company])), f = folder(), ready = !!f || __DEMO__;
  const toggle = (id: string) => setOff(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <section className="panel space">
      <h2>Lịch sử của dự án cũ</h2>
      {!d.hub ? <p>Chưa có máy lưu hồ sơ. <a href="#ho-so">Chọn máy</a></p> : !here ? <p>Mở trang này trên máy lưu hồ sơ: <b>{d.hub.name}</b></p> : <>
        {!ready && <p className="warn">Chưa chọn thư mục lưu bản sao trong phần Sao lưu.</p>}
        {f && sameDrive(f.dir, here.dir) && <p className="warn">Thư mục sao lưu cùng ổ đĩa với kho hồ sơ. Hỏng ổ là mất cả hai.</p>}
        <label className="row"><input type="checkbox" checked={auto()} disabled={!ready} onChange={e => (e.target.checked ? setAsking('auto') : setAuto(false))} /> Tự lưu trữ khi database dùng quá {percent(AUTO.from)}</label>
        {!old.length && !all.list.length && <p>Chưa có dự án nào đủ cũ để lưu trữ.</p>}
        {old.length > 0 && <>
          <div className="old"><table>
            <tbody>{old.map(x => <tr key={x.project.id}>
              <td><label><input type="checkbox" checked={!off.has(x.project.id)} onChange={() => toggle(x.project.id)} /> {x.project.company}</label></td>
              <td>Sửa lần cuối {dmy(today(new Date(x.last)))}</td><td className="num">{megabytes(x.bytes)}</td>
            </tr>)}</tbody>
          </table></div>
          <div className="row"><button type="button" className="primary" disabled={!picked.length || busy || go.busy || !ready} onClick={() => setAsking('now')}>Lưu trữ {picked.length} dự án, {megabytes(size)}</button></div>
        </>}
        {go.error}
        {failed.length > 0 && <div className="warn" role="alert">{failed.map((x, i) => <div key={i}>{x.name}: {x.error}</div>)}</div>}
        {all.list.length > 0 && <><h3>Đã lưu trữ</h3><div className="old"><table>
          <tbody>{all.list.map(a => <Shelved key={a.id} a={a} name={names.get(a.project) ?? 'Dự án đã xoá'} busy={busy || go.busy} onDone={load} />)}</tbody>
        </table></div></>}
      </>}
      {asking && <Modal title={asking === 'auto' ? 'Tự lưu trữ dự án cũ?' : `Lưu trữ ${picked.length} dự án?`} onClose={() => setAsking('')}>
        <div className="body space">
          {asking === 'auto' && <p>Khi database dùng quá {percent(AUTO.from)}, các dự án đã xong và lâu không sửa nhất sẽ được lưu trữ, tới khi còn dưới {percent(AUTO.to)}.</p>}
          <p>Lịch sử thay đổi của các dự án này sẽ chuyển sang máy lưu hồ sơ và bị xoá khỏi Supabase sau khi đã có thêm một bản sao.</p>
          <p>Mọi người vẫn xem và sửa dự án như cũ.</p>
        </div>
        <footer><button type="button" onClick={() => setAsking('')}>Huỷ</button><button type="button" className="primary" onClick={() => { if (asking === 'now') return void go.submit(); setAuto(true); setAsking(''); }}>{asking === 'auto' ? 'Bật' : 'Lưu trữ'}</button></footer>
      </Modal>}
    </section>
  );
}

function Shelved({ a, name, busy, onDone }: { a: Archive; name: string; busy: boolean; onDone: () => Promise<void> }) {
  const [lost, setLost] = useState(false), [secret, setSecret] = useState('');
  const open = useSubmit(async () => { try { await bringBack(a); } catch (e) { setLost(a.state === 'xong' || a.state === 'mo'); throw e; } await onDone(); });
  const copy = useSubmit(async () => { await bringBack(a, { secret }); await onDone(); });
  const drop = useSubmit(async () => { await bringBack(a, { drop: true }); await onDone(); });
  return (
    <tr>
      <td>{name}{open.error}{lost && <form className="row" onSubmit={copy.submit}>
        <Field label="Khoá khôi phục"><input type="password" autoComplete="off" required value={secret} onChange={e => setSecret(e.target.value)} /></Field>
        <button type="submit" className="primary" disabled={copy.busy}>Lấy từ bản sao</button>
        <button type="button" className="danger" disabled={drop.busy} onClick={() => void drop.submit()}>Bỏ lịch sử cũ</button>
        {copy.error}{drop.error}
      </form>}</td>
      <td><span className={a.state === 'xong' ? 'tag on' : 'tag near'}>{STATE[a.state]}</span></td>
      <td className="num"><button type="button" disabled={busy || open.busy} onClick={() => void open.submit()}>Lấy lại lịch sử</button></td>
    </tr>
  );
}

const TEND = 30 * 60_000;
/** Chạy ngầm ở mọi trang trên máy lưu hồ sơ. */
export function HubWork() {
  const { db, online } = useStore(), here = useHere(), { docs: d } = useDocs(), may = online && !!here && !!d?.hub;
  const now = useRef(db);
  now.current = db;
  useEffect(() => {
    if (!may) return;
    // Lỗi không chặn ai: việc còn lại nằm ở trang Lưu trữ và lần sau làm tiếp.
    const run = () => void tend(now.current).catch(() => {}), first = setTimeout(run, 20_000), t = setInterval(run, TEND);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [may]);
  return null;
}

function Space() {
  const [use, setUse] = useState<Use | null>(null);
  const load = useCallback(async () => setUse(await (await backend).storageUse()), []);
  const first = useSubmit(load);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  const plan = useSubmit(async () => {});
  const pick = async (bytes: number) => {
    plan.setError('');
    try { await (await backend).setQuota(bytes); await load(); } catch (e) { plan.setError((e as Error).message); }
  };
  const level = use && levelOf(use), quota = use ? quotaOf(use) : 0;
  return (
    <section className="panel space">
      <div className="panel-head">
        <h2>Dung lượng database</h2>
        {use && <span className={level === 'full' ? 'tag bad' : level === 'near' ? 'tag near' : 'tag on'}>{percent(share(use))}</span>}
      </div>
      {use && <>
        <p><b>{megabytes(use.total)}</b> / {megabytes(quota)}</p>
        <progress className={level ?? ''} max={quota} value={Math.min(use.total, quota)} aria-label="Dung lượng đã dùng" />
        <table>
          <tbody>{partsOf(use).map(p => <tr key={p.key}><td>{p.name}</td><td className="num">{megabytes(p.size)}</td></tr>)}</tbody>
        </table>
        <div className="row"><Field label="Gói Supabase">
          <select value={quota} onChange={e => void pick(Number(e.target.value))}>
            {PLANS.map(([bytes, name]) => <option key={bytes} value={bytes}>{name}</option>)}
            {!PLANS.some(p => p[0] === quota) && <option value={quota}>{megabytes(quota)}</option>}
          </select>
        </Field></div>
      </>}
      {first.error}{plan.error}
    </section>
  );
}

const EVERY = 6 * 3_600_000;
/** Báo cho quản trị ở mọi trang khi database gần đầy. */
export function SpaceAlert() {
  const access = useAccess(), { online } = useStore();
  const [use, setUse] = useState<Use | null>(null);
  const may = REMOTE && access.admin && online;
  useEffect(() => {
    if (!may) return;
    let live = true;
    const ask = () => void backend.then(b => b.storageUse()).then(u => { if (live) setUse(u); }, () => {});
    ask();
    const t = setInterval(ask, EVERY);
    return () => { live = false; clearInterval(t); };
  }, [may]);
  if (!use || !access.admin || levelOf(use) === 'ok') return null;
  return (
    <div className="warn no-manager" role="alert">
      <span>Database đã dùng {percent(share(use))} dung lượng.</span>
      <button type="button" className="primary" onClick={() => { location.hash = 'luu-tru'; }}>Mở phần lưu trữ</button>
    </div>
  );
}
