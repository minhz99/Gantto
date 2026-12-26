// Trang Lưu trữ của quản trị. Tách riêng khỏi các trang nghiệp vụ, để sau này chuyển sang ứng dụng quản trị được.
import { useCallback, useEffect, useRef, useState } from 'react';
import '../storage.css';
import { AUTO, oldProjects, type Archive, type Archives } from '../archive';
import { sameDrive } from '../disk';
import { HAS_DOCS, pick as pickPlace, useDocs } from '../docs';
import type { Returned } from '../filebackup';
import { archive, backUp, backupDue, bringBack, chooseTarget, forgetTarget, reopen, setAuto, target, tend, TARGET_KEY, useProgress } from '../hub';
import { today } from '../logic';
import { useStored } from '../personal';
import { levelOf, megabytes, partsOf, percent, PLANS, quotaOf, share, type Use } from '../storage';
import { backend, REMOTE, useAccess, useStore } from '../store';
import { dmy, Field, Modal } from '../ui';
import { useHere } from './Docs';
import { useSubmit } from './Gate';

export function Storage() {
  return <>{HAS_DOCS && <><FullBackup /><OldProjects /></>}<Space /></>;
}

const when = (at: string) => { const d = new Date(at); return `${dmy(today(d))} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`; };

function Doing() {
  const p = useProgress();
  if (!p) return null;
  return <div><progress max={p.total || undefined} value={p.total ? p.done : undefined} aria-label="Tiến độ" />{p.name && <small>{p.name}</small>}</div>;
}

/** Dữ liệu và file hồ sơ cùng vào một thư mục. Chỉ chạy trên máy lưu hồ sơ, vì file nằm ở đó. */
function FullBackup() {
  const { db } = useStore(), { docs: d } = useDocs(), here = useHere(), busy = useProgress();
  useStored(TARGET_KEY);
  const [returning, setReturning] = useState(false);
  const t = target();
  const choose = useSubmit(async () => { if (await chooseTarget()) void backUp(db); });
  if (!d) return null;
  return (
    <section className="panel space">
      <div className="panel-head">
        <h2>Sao lưu dữ liệu và hồ sơ</h2>
        {here && <span className={!t || t.error ? 'tag bad' : t.at ? 'tag on' : 'tag near'}>{!t ? 'Chưa bật' : t.error ? 'Bị lỗi' : t.at ? 'Đang bật' : 'Đang chạy'}</span>}
      </div>
      {!d.hub ? <p>Chưa có máy lưu hồ sơ. <a href="#ho-so">Chọn máy</a></p> : !here ? <p>Mở trang này trên máy lưu hồ sơ: <b>{d.hub.name}</b></p> : <>
        {t && <p>Thư mục <b>{t.dir}</b>{t.at && <><br />Lần gần nhất {when(t.at)}, {t.safe} file hồ sơ</>}</p>}
        {t && sameDrive(t.dir, here.dir) && <p className="warn">Thư mục này cùng ổ đĩa với kho hồ sơ. Hỏng ổ là mất cả hai.</p>}
        {t?.error && <p className="warn" role="alert">{t.error}</p>}
        {!!t?.missing.length && <details><summary>{t.missing.length} file không còn ở chỗ cũ</summary><ul>{t.missing.map((n, i) => <li key={i}>{n}</li>)}</ul></details>}
        {!returning && <Doing />}
        <div className="row">
          {t && <button type="button" className="primary" disabled={!!busy} onClick={() => void backUp(db)}>Sao lưu ngay</button>}
          <button type="button" className={t ? undefined : 'primary'} disabled={!!busy || choose.busy} onClick={() => void choose.submit()}>{t ? 'Đổi thư mục' : 'Chọn thư mục sao lưu'}</button>
          {t && <button type="button" onClick={forgetTarget}>Ngừng sao lưu</button>}
          <button type="button" disabled={!!busy} onClick={() => setReturning(true)}>Khôi phục hồ sơ</button>
        </div>
        {choose.error}
      </>}
      {returning && <BringBack from={t?.dir ?? ''} onClose={() => setReturning(false)} />}
    </section>
  );
}

function BringBack({ from, onClose }: { from: string; onClose: () => void }) {
  const [dir, setDir] = useState(from), [secret, setSecret] = useState(''), [out, setOut] = useState<Returned | null>(null);
  const go = useSubmit(async () => setOut(await bringBack(dir, secret)));
  return (
    <Modal title="Khôi phục hồ sơ" onClose={onClose} guard={go.busy}>
      {out ? <div className="body space">
        <p role="status">Đã khôi phục <b>{out.restored}</b> file. {out.kept} file vẫn còn nguyên trên máy.</p>
        {out.failed.length > 0 && <><p className="warn">{out.failed.length} file không khôi phục được</p><ul>{out.failed.map((f, i) => <li key={i}>{f.name}: {f.error}</li>)}</ul></>}
        <div><button type="button" className="primary" onClick={onClose}>Đóng</button></div>
      </div> : <form className="body space" onSubmit={go.submit}>
        <div className="row"><p>{dir ? <>Thư mục <b>{dir}</b></> : 'Chưa chọn thư mục'}</p><button type="button" disabled={go.busy} onClick={() => void pickPlace(true, 'Thư mục sao lưu').then(p => { if (p[0]) setDir(p[0]); })}>Chọn thư mục</button></div>
        <Field label="Khoá khôi phục"><input type="password" autoComplete="off" required value={secret} onChange={e => setSecret(e.target.value)} /></Field>
        <Doing />
        {go.error}
        <div><button className="primary" disabled={go.busy || !dir}>{go.busy ? 'Đang khôi phục' : 'Khôi phục'}</button></div>
      </form>}
    </Modal>
  );
}

const STATE: Record<Archive['state'], string> = { dang: 'Dở dang', giu: 'Chờ sao lưu', xong: 'Đã lưu trữ' };
/** Dự án đã xong và lâu không ai sửa: chuyển lịch sử sang máy lưu hồ sơ. Dự án vẫn nằm trong danh sách, chỉ xem. */
function OldProjects() {
  const { db } = useStore(), here = useHere(), busy = useProgress();
  useStored(TARGET_KEY);
  const [all, setAll] = useState<Archives | null>(null), [off, setOff] = useState<Set<string>>(new Set()), [failed, setFailed] = useState<{ name: string; error: string }[]>([]);
  const [asking, setAsking] = useState<'' | 'now' | 'auto'>('');
  const load = useCallback(async () => setAll(await (await backend).archives()), []);
  const first = useSubmit(load);
  // Sao lưu xong thì trạng thái của các gói đổi theo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!busy) void first.submit(); }, [!busy]);
  const go = useSubmit(async () => { setAsking(''); setFailed(await archive(picked.map(x => x.project), db)); await load(); });
  const t = target();
  if (!all || !here) return first.error || null;
  const old = oldProjects(db, all), picked = old.filter(x => !off.has(x.project.id)), size = picked.reduce((n, x) => n + x.bytes, 0);
  const names = new Map(db.projects.map(p => [p.id, p.company]));
  const toggle = (id: string) => setOff(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  return (
    <section className="panel space">
      <h2>Dự án cũ</h2>
      {t && <label className="row"><input type="checkbox" checked={t.auto} disabled={!!busy} onChange={e => (e.target.checked ? setAsking('auto') : setAuto(false))} /> Tự lưu trữ khi database dùng quá {percent(AUTO.from)}</label>}
      {!old.length && !all.list.length && <p>Chưa có dự án nào đủ cũ để lưu trữ.</p>}
      {old.length > 0 && <>
        <div className="old"><table>
          <tbody>{old.map(x => <tr key={x.project.id}>
            <td><label><input type="checkbox" checked={!off.has(x.project.id)} onChange={() => toggle(x.project.id)} /> {x.project.company}</label></td>
            <td>Sửa lần cuối {dmy(today(new Date(x.last)))}</td><td className="num">{megabytes(x.bytes)}</td>
          </tr>)}</tbody>
        </table></div>
        <div className="row"><button type="button" className="primary" disabled={!picked.length || !!busy || go.busy || (!t && !__DEMO__)} onClick={() => setAsking('now')}>Lưu trữ {picked.length} dự án, {megabytes(size)}</button>
          {!t && <span>Chọn thư mục sao lưu trước</span>}</div>
      </>}
      {go.error}
      {failed.length > 0 && <div className="warn" role="alert">{failed.map((f, i) => <div key={i}>{f.name}: {f.error}</div>)}</div>}
      {all.list.length > 0 && <><h3>Đã lưu trữ</h3><div className="old"><table>
        <tbody>{all.list.map(a => <Shelved key={a.id} a={a} name={names.get(a.project) ?? 'Dự án đã xoá'} busy={!!busy || go.busy} onDone={load} />)}</tbody>
      </table></div></>}
      {asking && <Modal title={asking === 'auto' ? 'Tự lưu trữ dự án cũ?' : `Lưu trữ ${picked.length} dự án?`} onClose={() => setAsking('')}>
        <div className="body space">
          {asking === 'auto' && <p>Khi database dùng quá {percent(AUTO.from)}, các dự án đã xong và lâu không sửa nhất sẽ được lưu trữ, tới khi còn dưới {percent(AUTO.to)}.</p>}
          <p>Lịch sử thay đổi của các dự án này sẽ chuyển sang máy lưu hồ sơ và bị xoá khỏi Supabase sau khi đã có bản sao lưu.</p>
          <p>Dự án, lịch và hồ sơ vẫn xem được như cũ, muốn sửa thì phải mở lại.</p>
        </div>
        <footer><button type="button" onClick={() => setAsking('')}>Huỷ</button><button type="button" className="primary" onClick={() => { if (asking === 'now') return void go.submit(); setAuto(true); setAsking(''); }}>{asking === 'auto' ? 'Bật' : 'Lưu trữ'}</button></footer>
      </Modal>}
    </section>
  );
}

function Shelved({ a, name, busy, onDone }: { a: Archive; name: string; busy: boolean; onDone: () => Promise<void> }) {
  const [lost, setLost] = useState(false);
  const open = useSubmit(async () => { try { await reopen(a, false); } catch (e) { setLost(a.state === 'xong'); throw e; } await onDone(); });
  const drop = useSubmit(async () => { await reopen(a, true); await onDone(); });
  return (
    <tr>
      <td>{name}{open.error}{drop.error}{lost && <div className="row"><button type="button" className="danger" disabled={drop.busy} onClick={() => void drop.submit()}>Mở lại, bỏ lịch sử cũ</button></div>}</td>
      <td><span className={a.state === 'xong' ? 'tag on' : 'tag near'}>{STATE[a.state]}</span></td>
      <td className="num"><button type="button" disabled={busy || open.busy} onClick={() => void open.submit()}>Mở lại</button></td>
    </tr>
  );
}

/** Chạy ngầm ở mọi trang: tới giờ thì sao lưu, hỏng thì báo. */
export function HubBackup({ quiet }: { quiet: boolean }) {
  const { db, online, unsaved } = useStore();
  useStored(TARGET_KEY);
  const tick = useRef(() => {});
  tick.current = () => { if (online && !unsaved && backupDue()) void tend(db); };
  useEffect(() => {
    const first = setTimeout(() => tick.current(), 60_000), t = setInterval(() => tick.current(), 15 * 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  const error = target()?.error;
  if (quiet || !error) return null;
  return (
    <div className="warn no-manager" role="alert">
      <span>Không sao lưu được hồ sơ: {error}</span>
      <button type="button" className="primary" onClick={() => { location.hash = 'luu-tru'; }}>Mở phần lưu trữ</button>
    </div>
  );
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
