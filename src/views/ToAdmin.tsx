// Chỉ trong Gantto: tài khoản quản trị và việc cài công ty mới nằm ở Gantto Admin. Máy chưa có thì cài, có rồi thì mở.
import { useCallback, useEffect, useRef, useState } from 'react';
import { DESKTOP } from '../backend';
import { useHubMeanwhile } from '../docs';
import { browse, RELEASES } from '../external';
import { fetchAdmin, hasAdmin, installAdmin, leaveSettings, openAdmin } from '../handover';
import { store, stored } from '../personal';
import { logout, useStore } from '../store';
import { explain, retry } from '../update';
import { AutoBackup } from './AutoBackup';
import { Panel } from './Gate';

/** Bản Gantto đã tự cài Gantto Admin một lần trên máy này. Cài hỏng thì lần mở sau không tự thử lại, kẻo máy lưu hồ sơ cứ mở là đóng. */
const TRIED = 'quan-ly-du-an/tu-cai-admin';
const AGAIN_MS = 5 * 60_000, LOOK_MS = 15_000;

/** `itself`: tự cài, và mang theo phiên đăng nhập. */
function useAdminApp(itself: boolean, ready: boolean) {
  const [have, setHave] = useState<boolean | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [error, setError] = useState('');
  const busy = useRef(false);
  // Máy vừa có Gantto Admin thì câu báo cài hỏng không còn đúng.
  const had = useRef(false), seen = useCallback((now: boolean) => { if (now && !had.current) setError(''); had.current = now; setHave(now); }, []);
  const look = useCallback(() => hasAdmin().then(seen, () => seen(false)), [seen]);
  useEffect(() => { void look(); const t = setInterval(() => void look(), LOOK_MS); return () => clearInterval(t); }, [look]);
  const install = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setError('');
    setPart(0);
    try {
      await retry(() => fetchAdmin(setPart), [2000, 5000]);
      setPart(1);
      store(TRIED, __VERSION__);
      await installAdmin(itself);
    } catch (e) { setError(`Không cài được Gantto Admin. ${explain(e)}`); }
    setPart(null);
    busy.current = false;
  }, [itself]);
  // Lúc máy vừa bật có thể chưa có mạng, nên chưa tải được thì lát nữa tải lại.
  useEffect(() => {
    if (!itself || !ready || have !== false) return;
    const go = () => { if (stored(TRIED) !== __VERSION__) void install(); };
    go();
    const t = setInterval(go, AGAIN_MS);
    return () => clearInterval(t);
  }, [itself, ready, have, install]);
  const open = async () => { setError(''); try { await openAdmin(); } catch (e) { setError(explain(e)); } };
  return { have, part, error, install, open };
}

function Buttons({ app: { have, part, error, install, open }, label, main }: { app: ReturnType<typeof useAdminApp>; label: string; main?: boolean }) {
  return (
    <>
      {part !== null ? <><progress value={part} aria-label="Đang tải Gantto Admin" /><p role="status">{part < 1 ? `Đang tải Gantto Admin ${Math.round(part * 100)}%` : 'Đang cài đặt'}</p></>
        : have !== null && <button type="button" className={main ? 'primary' : undefined} onClick={() => void (have ? open() : install())}>{have ? 'Mở Gantto Admin' : label}</button>}
      {error && <><p className="warn" role="alert">{error}</p><button type="button" onClick={() => void browse(RELEASES)}>Tải bộ cài</button></>}
    </>
  );
}

/** Tài khoản quản trị vừa vào Gantto. */
export function ToAdmin() {
  const { user, phase, unsaved } = useStore();
  const app = useAdminApp(DESKTOP && phase !== 'busy', unsaved === 0); // máy khác đang giữ tài khoản thì không tự cài, không giao phiên
  // Trong lúc chưa có Gantto Admin, máy lưu hồ sơ vẫn phải nhận file và tự sao lưu như trước.
  const alone = phase !== 'busy' && app.have === false && !!user && !user.mustChange;
  useHubMeanwhile(alone ? user : null);
  useEffect(() => { if (app.have !== null) void leaveSettings().catch(() => {}); }, [app.have]);
  return (
    <Panel title="Tài khoản quản trị dùng Gantto Admin">
      <Buttons app={app} label="Cài Gantto Admin" main />
      {alone && phase === 'ready' && <AutoBackup />}
      {/* Đang giao phiên mà đăng xuất thì Gantto Admin nhận phải phiên đã đóng. */}
      {app.part === null && <button type="button" className="link" onClick={() => void logout()}>Đăng xuất</button>}
    </Panel>
  );
}

/** Ở màn hình đầu: công ty mới được cài từ Gantto Admin. */
export function NewCompanyInAdmin() {
  const app = useAdminApp(false, true);
  return <div className="choices"><Buttons app={app} label="Cài đặt cho công ty mới bằng Gantto Admin" /></div>;
}
