// Trang Lưu trữ của Gantto Admin.
import { useCallback, useEffect, useState } from 'react';
import '../storage.css';
import { sameDrive } from '../disk';
import { HAS_DOCS, useDocs } from '../docs';
import { folder } from '../folder';
import { JOBS, moodOf, troubles, type Health } from '../health';
import { KEEP_DAYS, type HistoryState } from '../history';
import { auto, AUTO_KEY, move, setAuto, useMoving } from '../hub';
import { today } from '../logic';
import { useStored } from '../personal';
import { levelOf, megabytes, partsOf, percent, PLANS, quotaOf, share, type Use } from '../storage';
import { backend, REMOTE, useAccess, useStore } from '../store';
import { dmy, Field, Modal } from '../ui';
import { useHere } from './Docs';
import { LoadError, useSubmit } from './Gate';

export function Storage() {
  return <div className="stores">{HAS_DOCS && <History />}<Space /><Running /></div>;
}

const CHECKING = <span className="tag near">Đang kiểm tra</span>;
const day = (at: string) => dmy(today(new Date(at)));
/** Lịch sử thay đổi chuyển về máy lưu hồ sơ. Với người dùng thì không có gì khác. */
function History() {
  const { docs: d, error } = useDocs(), here = useHere(), busy = useMoving();
  useStored(AUTO_KEY);
  const [state, setState] = useState<HistoryState | null>(null), [asking, setAsking] = useState(false);
  const load = useCallback(async () => setState(await (await backend).historyState()), []);
  const first = useSubmit(load), go = useSubmit(async () => { await move(); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!busy) void first.submit(); }, [busy]);
  if (!state || !d) return (
    <section className="panel space">
      <div className="panel-head"><h2>Lịch sử thay đổi</h2>{!first.error && !(error && !d) && CHECKING}</div>
      <LoadError load={first} />
      {!first.error && error && !d && <p className="warn" role="alert">{error}</p>}
    </section>
  );
  const f = folder(), ready = !!f || __DEMO__;
  return (
    <section className="panel space">
      <div className="panel-head"><h2>Lịch sử thay đổi</h2>{here && <span className={auto() ? 'tag on' : 'tag near'}>{busy ? 'Đang chuyển' : auto() ? 'Đang bật' : 'Chưa bật'}</span>}</div>
      <table><tbody>
        <tr><td>Trên Supabase</td><td className="num">{megabytes(state.live)}</td></tr>
        <tr><td>Chờ chuyển</td><td className="num">{megabytes(state.ready)}</td></tr>
        <tr><td>Đã chuyển{state.since && state.until && `, từ ${day(state.since)} đến ${day(state.until)}`}</td><td className="num">{megabytes(state.size)}</td></tr>
      </tbody></table>
      {!d.hub ? <p>Chưa có máy lưu hồ sơ. <a href="#ho-so">Chọn máy</a></p> : !here ? <p>Mở trang này trên máy lưu hồ sơ: <b>{d.hub.name}</b></p> : <>
        {!ready && <p className="warn">Chưa chọn thư mục lưu bản sao trong phần Sao lưu.</p>}
        {f && sameDrive(f.dir, here.dir) && <p className="warn">Thư mục sao lưu cùng ổ đĩa với kho hồ sơ. Hỏng ổ là mất cả hai.</p>}
        <label className="row"><input type="checkbox" checked={auto()} disabled={!ready} onChange={e => (e.target.checked ? setAsking(true) : setAuto(false))} /> Tự chuyển lịch sử cũ hơn {KEEP_DAYS} ngày về máy này</label>
        {auto() && state.waiting > 0 && <div className="row"><button type="button" className="primary" disabled={busy || go.busy || !ready} onClick={() => void go.submit()}>Chuyển ngay</button></div>}
        {go.error}
      </>}
      {asking && <Modal title="Chuyển lịch sử về máy này?" onClose={() => setAsking(false)}>
        <div className="body space">
          <p>Lịch sử cũ hơn {KEEP_DAYS} ngày sẽ nằm trên máy này và trong thư mục sao lưu, rồi bị xoá khỏi Supabase.</p>
          <p>Dự án, lịch và chấm công không thay đổi.</p>
        </div>
        <footer><button type="button" onClick={() => setAsking(false)}>Huỷ</button><button type="button" className="primary" onClick={() => { setAuto(true); setAsking(false); void go.submit(); }}>Bật</button></footer>
      </Modal>}
    </section>
  );
}

const TEND = 30 * 60_000;
/** Chạy ngầm ở mọi trang trên máy lưu hồ sơ. */
export function HubWork() {
  const { online } = useStore(), here = useHere(), { docs: d } = useDocs(), may = online && !!here && !!d?.hub;
  useEffect(() => {
    if (!may) return;
    // Lỗi không chặn ai: lịch sử còn nằm trên Supabase, lần sau làm tiếp. Trang Lưu trữ cho thấy phần còn chờ.
    const run = () => { if (auto() && folder()) void move().catch(() => {}); }, first = setTimeout(run, 20_000), t = setInterval(run, TEND);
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
  /** Gói vừa chọn, đang chờ máy chủ. */
  const [picking, setPicking] = useState<number | null>(null);
  const pick = async (bytes: number) => {
    plan.setError('');
    setPicking(bytes);
    try { await (await backend).setQuota(bytes); await load(); } catch (e) { plan.setError((e as Error).message); }
    setPicking(null);
  };
  const level = use && levelOf(use), quota = use ? quotaOf(use) : 0;
  return (
    <section className="panel space use">
      <div className="panel-head">
        <h2>Dung lượng database</h2>
        {use ? <span className={level === 'full' ? 'tag bad' : level === 'near' ? 'tag near' : 'tag on'}>{percent(share(use))}</span> : !first.error && CHECKING}
      </div>
      {use && <>
        <p><b>{megabytes(use.total)}</b> / {megabytes(quota)}</p>
        <progress className={level ?? ''} max={quota} value={Math.min(use.total, quota)} aria-label="Dung lượng đã dùng" />
        <table>
          <tbody>{partsOf(use).map(p => <tr key={p.key}><td>{p.name}</td><td className="num">{megabytes(p.size)}</td></tr>)}</tbody>
        </table>
        <div className="row"><Field label="Gói Supabase">
          <select value={picking ?? quota} disabled={picking !== null} onChange={e => void pick(Number(e.target.value))}>
            {PLANS.map(([bytes, name]) => <option key={bytes} value={bytes}>{name}</option>)}
            {!PLANS.some(p => p[0] === quota) && <option value={quota}>{megabytes(quota)}</option>}
          </select>
        </Field></div>
      </>}
      <LoadError load={first} />{plan.error}
    </section>
  );
}

const clock = (at: string) => `${day(at)} ${new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
/** Những việc Supabase tự chạy. */
function Running() {
  const [h, setHealth] = useState<Health | null>(null);
  const first = useSubmit(useCallback(async () => setHealth(await (await backend).health()), []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  const bad = h ? troubles(h) : [];
  return (
    <section className="panel space">
      <div className="panel-head"><h2>Việc chạy nền</h2>{h ? <span className={bad.length ? 'tag bad' : 'tag on'}>{bad.length ? 'Có lỗi' : 'Bình thường'}</span> : !first.error && CHECKING}</div>
      {h && <table><tbody>
        {([...['backup', 'push'] as const, ...(h.tidy ? ['tidy'] as const : [])]).map(j => {
          const b = h[j], mood = moodOf(j, b);
          return <tr key={j}><td>{JOBS[j]}</td><td className="num">{mood === 'off' ? 'Chưa bật' : b?.ok ? `Lần gần nhất ${clock(b.ok)}` : 'Chưa chạy lần nào'}</td></tr>;
        })}
        <tr><td>Một lần tải toàn bộ dữ liệu</td><td className="num">{megabytes(h.pull)}</td></tr>
      </tbody></table>}
      {bad.map(j => <p key={j} className="warn" role="alert">{HELP[j]}{h?.[j]?.note && ` Lỗi: ${h[j].note}`}</p>)}
      <LoadError load={first} />
    </section>
  );
}
const HELP = {
  backup: 'Database không tự sao lưu được. Bấm Sao lưu ngay trong phần Sao lưu để có bản mới. Supabase vừa được bật lại sau khi tạm dừng thì đợi tới sáng mai xem lại.',
  push: 'Thông báo đẩy đã ngừng chạy. Supabase vừa được bật lại thì đợi 15 phút, vẫn còn lỗi thì vào Bản web, phần Thông báo đẩy, cài lại.',
  tidy: 'Database chưa dọn được hết dữ liệu tạm nên dung lượng có thể tăng dần. Dữ liệu của công ty không bị ảnh hưởng. Mỗi đêm database tự dọn lại.',
};

const EVERY = 6 * 3_600_000;
/** Báo cho quản trị ở mọi trang khi việc chạy nền hỏng. */
export function HealthAlert() {
  const access = useAccess(), { online } = useStore();
  const [h, setHealth] = useState<Health | null>(null);
  const may = REMOTE && access.admin && online;
  useEffect(() => {
    if (!may) return;
    let live = true;
    const ask = () => void backend.then(b => b.health()).then(x => { if (live) setHealth(x); }, () => {});
    ask();
    const t = setInterval(ask, EVERY);
    return () => { live = false; clearInterval(t); };
  }, [may]);
  const bad = h && access.admin ? troubles(h) : [];
  if (!bad.length) return null;
  return (
    <div className="warn no-manager" role="alert">
      <span>Không chạy được: {bad.map(j => JOBS[j].toLowerCase()).join(', ')}.</span>
      <button type="button" onClick={() => { location.hash = 'luu-tru'; }}>Xem chi tiết</button>
    </div>
  );
}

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
      <button type="button" onClick={() => { location.hash = 'luu-tru'; }}>Mở phần lưu trữ</button>
    </div>
  );
}
