// Trang Lưu trữ của quản trị. Tách riêng khỏi các trang nghiệp vụ, để sau này chuyển sang ứng dụng quản trị được.
import { useCallback, useEffect, useRef, useState } from 'react';
import '../storage.css';
import { sameDrive } from '../disk';
import { HAS_DOCS, pick as pickPlace, useDocs } from '../docs';
import type { Returned } from '../filebackup';
import { backUp, backupDue, bringBack, chooseTarget, forgetTarget, target, TARGET_KEY, useProgress } from '../hub';
import { today } from '../logic';
import { useStored } from '../personal';
import { levelOf, megabytes, partsOf, percent, PLANS, quotaOf, share, type Use } from '../storage';
import { backend, REMOTE, useAccess, useStore } from '../store';
import { dmy, Field, Modal } from '../ui';
import { useHere } from './Docs';
import { useSubmit } from './Gate';

export function Storage() {
  return <>{HAS_DOCS && <FullBackup />}<Space /></>;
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

/** Chạy ngầm ở mọi trang: tới giờ thì sao lưu, hỏng thì báo. */
export function HubBackup({ quiet }: { quiet: boolean }) {
  const { db, online, unsaved } = useStore();
  useStored(TARGET_KEY);
  const tick = useRef(() => {});
  tick.current = () => { if (online && !unsaved && backupDue()) void backUp(db); };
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
