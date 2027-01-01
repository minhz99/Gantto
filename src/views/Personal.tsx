import { useEffect, useState } from 'react';
import { ROLES, type User } from '../access';
import { DESKTOP } from '../backend';
import { inBackground, opensWithWindows, setBackground, setOpensWithWindows, setStartsSmall, startsSmall } from '../desktop';
import { pickShots, shotsDir } from '../pictures';
import { DEFAULTS, LOCKS, setPersonal, SIZES, SPANS, store, THEMES, touch, usePersonal } from '../personal';
import { prefsKey } from '../reminders';
import { backend, logout, useAccess, useStore } from '../store';
import release from '../release.json';
import { report } from '../support';
import { DeleteButton, Field, Modal, NO_COPY, swallowSecond, tabKeys, toClipboard } from '../ui';
import { PasswordForm, useSubmit } from './Gate';
import { ReminderForm } from './Reminder';
import { Notes } from './Update';

export type Group = 'man-hinh' | 'chup-anh' | 'khoi-dong' | 'thong-bao' | 'dang-nhap' | 'cap-nhat' | 'ho-tro';
const LABELS: Record<Group, string> = { 'man-hinh': 'Màn hình', 'chup-anh': 'Chụp ảnh', 'khoi-dong': 'Khởi động', 'thong-bao': 'Thông báo', 'dang-nhap': 'Đăng nhập', 'cap-nhat': 'Cập nhật', 'ho-tro': 'Hỗ trợ' };
/** Bản xem thử hiện đủ các mục của ứng dụng .exe để xem trước. */
const FULL = DESKTOP || __DEMO__;

/** Cài đặt của riêng người dùng trên máy này. Chọn là có hiệu lực ngay. */
export function PersonalSettings({ user, at, tabs, onUpdate, onClose }: { user: User | null; at: Group; tabs: { id: string; label: string }[]; onUpdate: () => void; onClose: () => void }) {
  const access = useAccess();
  const [group, setGroup] = useState(at);
  /** Đang đổi mật khẩu hoặc đăng xuất máy khác: đóng hay sang thẻ khác lúc này là không biết kết quả. */
  const [busy, setBusy] = useState(false);
  const has: Record<Group, boolean> = { 'man-hinh': true, 'chup-anh': FULL && __EDITION__ !== 'admin', 'khoi-dong': FULL, 'thong-bao': !!user?.person && access.projects, 'dang-nhap': !!user, 'cap-nhat': FULL, 'ho-tro': true };
  return (
    <Modal title="Cài đặt" busy={busy} onClose={onClose}>
      <div className="personal">
        <div className="groups" role="tablist" aria-label="Nhóm cài đặt" onKeyDown={e => tabKeys(e, true)}>
          {(Object.keys(LABELS) as Group[]).filter(g => has[g]).map(g => <button key={g} type="button" role="tab" aria-controls="phan-cai-dat" aria-selected={g === group} tabIndex={g === group ? 0 : -1} disabled={busy} onClick={() => { swallowSecond(); setGroup(g); }}>{LABELS[g]}</button>)}
        </div>
        <div className="body" id="phan-cai-dat" role="tabpanel" aria-label={LABELS[group]}>
          {group === 'man-hinh' && <Screen tabs={tabs} projects={access.projects} />}
          {group === 'chup-anh' && <Pictures />}
          {group === 'khoi-dong' && <Startup />}
          {group === 'thong-bao' && user && <ReminderForm user={user} />}
          {group === 'dang-nhap' && <SignIn onBusy={setBusy} />}
          {group === 'cap-nhat' && <Version onUpdate={onUpdate} />}
          {group === 'ho-tro' && <Support user={user} />}
        </div>
      </div>
    </Modal>
  );
}

const Check = ({ label, on, off, onChange }: { label: string; on: boolean; off?: boolean; onChange: (on: boolean) => void }) =>
  <label className="check"><input type="checkbox" checked={on} disabled={off} onChange={e => onChange(e.target.checked)} /> {label}</label>;

function Choice<T extends string | number>({ label, list, value, onChange }: { label: string; list: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="field"><span>{label}</span>
      <div className="seg" role="group" aria-label={label}>{list.map(([v, name]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>)}</div>
    </div>
  );
}

function Screen({ tabs, projects }: { tabs: { id: string; label: string }[]; projects: boolean }) {
  const p = usePersonal();
  return (
    <>
      <Choice label="Màu nền" list={THEMES} value={p.theme} onChange={theme => setPersonal({ theme })} />
      <Choice label="Cỡ chữ" list={SIZES} value={p.size} onChange={size => setPersonal({ size })} />
      <Field label="Trang mở đầu tiên">
        <select value={tabs.some(t => t.id === p.start) ? p.start : tabs[0].id} onChange={e => setPersonal({ start: e.target.value })}>{tabs.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
      </Field>
      {projects && <Choice label="Tiến độ dự án hiện sẵn" list={SPANS} value={p.span} onChange={span => setPersonal({ span })} />}
    </>
  );
}

function Pictures() {
  const { shots } = usePersonal();
  const [dir, setDir] = useState('');
  useEffect(() => { let live = true; shotsDir().then(d => { if (live) setDir(d); }, () => {}); return () => { live = false; }; }, [shots]);
  const pick = useSubmit(async () => { await pickShots(); });
  return (
    <>
      <div className="field"><span>Thư mục lưu ảnh</span><p className="shot-path">{dir}</p></div>
      <div className="row">
        <button type="button" disabled={pick.busy} onClick={() => void pick.submit()}>Chọn thư mục</button>
        {shots && <button type="button" onClick={() => setPersonal({ shots: '' })}>Về mặc định</button>}
      </div>
      {pick.error}
    </>
  );
}

function Startup() {
  const [auto, setAuto] = useState<boolean | null>(null);
  const [small, setSmall] = useState(startsSmall), [back, setBack] = useState(inBackground);
  const [error, setError] = useState('');
  useEffect(() => { opensWithWindows().then(setAuto, () => setError('Không đọc được cài đặt khởi động của Windows')); }, []);
  /** Windows từ chối thì trả ô về đúng tình trạng thật. */
  const change = async (run: () => Promise<void>) => {
    setError('');
    try { await run(); } catch { setError('Windows không cho đổi mục này'); }
    setAuto(await opensWithWindows().catch(() => null));
    setSmall(startsSmall());
    setBack(inBackground());
  };
  return (
    <>
      <Check label="Mở cùng Windows" on={!!auto} off={auto === null} onChange={on => void change(() => setOpensWithWindows(on))} />
      <Check label="Khi mở cùng Windows, thu nhỏ ở khay" on={small} off={!auto} onChange={on => void change(() => setStartsSmall(on))} />
      <Check label="Đóng cửa sổ thì vẫn chạy nền để báo việc" on={back} onChange={on => void change(() => setBackground(on))} />
      {error && <p className="warn" role="alert">{error}</p>}
    </>
  );
}

/** Lúc đang tắt tự khoá thì giờ dùng cuối không được ghi, nên phải ghi trước khi bật, nếu không là khoá ngay. */
const lockAfter = (lock: ReturnType<typeof usePersonal>['lock']) => { touch(); setPersonal({ lock }); };
function SignIn({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const { unsaved } = useStore();
  const p = usePersonal();
  const [changing, setChanging] = useState(false), [done, setDone] = useState('');
  const others = useSubmit(async () => { setDone(''); onBusy(true); try { await (await backend).leaveOthers(); } finally { onBusy(false); } setDone('Đã đăng xuất khỏi các máy khác'); });
  return (
    <>
      <Check label="Giữ đăng nhập khi mở lại phần mềm" on={p.keep} onChange={keep => setPersonal({ keep })} />
      <Field label="Tự khoá khi không dùng">
        <select value={p.lock} onChange={e => lockAfter(Number(e.target.value) as typeof p.lock)}>{LOCKS.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>
      </Field>
      <section>
        {changing ? <PasswordForm onBusy={onBusy} onDone={() => { setChanging(false); others.setError(''); setDone('Đã đổi mật khẩu. Các máy khác, điện thoại và kết nối MCP phải đăng nhập lại.'); }} />
          : <div className="row">
            <button type="button" onClick={() => { setDone(''); setChanging(true); }}>Đổi mật khẩu</button>
            {__EDITION__ !== 'admin' && <button type="button" disabled={others.busy} onClick={() => void others.submit()}>Đăng xuất khỏi các máy khác</button>}
            <button type="button" className="danger" disabled={unsaved > 0} onClick={() => void logout()}>Đăng xuất</button>
          </div>}
        {others.error}
        {done && <p role="status">{done}</p>}
      </section>
    </>
  );
}

function Version({ onUpdate }: { onUpdate: () => void }) {
  const p = usePersonal();
  return (
    <>
      <p>Đang dùng bản {__VERSION__}</p>
      <Check label="Tự cập nhật khi có bản mới" on={p.download} onChange={download => setPersonal({ download })} />
      {DESKTOP && <div className="row"><button type="button" onClick={onUpdate}>Kiểm tra bản mới</button></div>}
      <Notes list={release.notes} />
    </>
  );
}

function Support({ user }: { user: User | null }) {
  const { online } = useStore();
  const [done, setDone] = useState('');
  const copy = async () => {
    setDone(await toClipboard(report(user ? ROLES[user.role].name : '', online)) ? 'Đã chép, dán vào tin nhắn để gửi' : NO_COPY);
  };
  const [round, setRound] = useState(0);
  const reset = async () => {
    setRound(n => n + 1);
    setPersonal(DEFAULTS);
    if (user) store(prefsKey(user.id), null);
    try {
      if (FULL) { await setBackground(false); await setStartsSmall(true); await setOpensWithWindows(DESKTOP && __EDITION__ === 'staff'); }
      setDone('Đã về mặc định');
    } catch { setDone('Windows không cho đổi phần khởi động, các mục khác đã về mặc định'); }
  };
  return (
    <>
      <div className="row"><button type="button" onClick={() => void copy()}>Chép thông tin lỗi</button></div>
      <DeleteButton key={round} label="Đưa cài đặt về mặc định" sure="Về mặc định" onDelete={() => void reset()} />
      {done && <p role="status">{done}</p>}
    </>
  );
}
