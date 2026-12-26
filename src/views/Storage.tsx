// Trang Lưu trữ của quản trị. Tách riêng khỏi các trang nghiệp vụ, để sau này chuyển sang ứng dụng quản trị được.
import { useCallback, useEffect, useState } from 'react';
import '../storage.css';
import { levelOf, megabytes, partsOf, percent, PLANS, quotaOf, share, type Use } from '../storage';
import { backend, REMOTE, useAccess, useStore } from '../store';
import { Field } from '../ui';
import { useSubmit } from './Gate';

export function Storage() {
  return <Space />;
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
