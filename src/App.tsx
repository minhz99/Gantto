import { useEffect, useState } from 'react';
import { dismiss, logout, REMOTE, undo, useAccess, useStore } from './store';
import { Modal } from './ui';
import { Accounts } from './views/Accounts';
import { Attendance } from './views/Attendance';
import { Backup } from './views/Backup';
import { PasswordForm } from './views/Gate';
import { Overview } from './views/Overview';
import { People } from './views/People';
import { Projects } from './views/Projects';
import { Schedule } from './views/Schedule';

const TABS = [
  ['tong-quan', 'Tổng quan', Overview],
  ['du-an', 'Dự án', Projects],
  ['dieu-phoi', 'Điều phối', Schedule],
  ['cham-cong', 'Chấm công', Attendance],
  ['nhan-su', 'Nhân sự', People],
  ['tai-khoan', 'Tài khoản', Accounts],
] as const;
const current = () => TABS.find(t => t[0] === location.hash.slice(1)) ?? TABS[0];

export function App() {
  const { history, persistent, user, online, unsaved, notice } = useStore();
  const access = useAccess();
  const [tab, setTab] = useState(current);
  const [backup, setBackup] = useState(false);
  const [password, setPassword] = useState(false);
  useEffect(() => {
    const f = () => setTab(current());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const accounts = REMOTE && access.admin;
  const shown = tab[0] === 'tai-khoan' && !accounts ? TABS[0] : tab;
  const View = shown[2];
  return (
    <>
      <div className="top">
        <div className="bar">
          <h1>Quản lý dự án</h1>
          <div className="actions">
            {user && <span className="whoami">{user.name}</span>}
            <button type="button" onClick={undo} disabled={!history.length}>Hoàn tác</button>
            {access.admin && <button type="button" onClick={() => setBackup(true)}>Sao lưu</button>}
            {user && <button type="button" onClick={() => setPassword(true)}>Đổi mật khẩu</button>}
            {user && <button type="button" onClick={() => void logout()} disabled={unsaved > 0}>Đăng xuất</button>}
          </div>
        </div>
        <nav aria-label="Các phần">
          {TABS.filter(t => t[0] !== 'tai-khoan' || accounts).map(([id, label]) => (
            <a key={id} href={'#' + id} aria-current={id === shown[0] ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
      </div>
      <main>
        <p className={'notice' + (!REMOTE ? '' : online ? ' ok' : ' bad')} role="status">
          <span aria-hidden="true" className="notice-dot" />
          {REMOTE
            ? !online ? `Mất kết nối máy chủ, đang thử lại.${unsaved ? ` Còn ${unsaved} thay đổi chưa lưu, đừng đóng trang.` : ''}`
              : unsaved ? 'Đang lưu...' : access.partial ? 'Đã lưu. Bạn thấy dự án của mình, dự án công khai và dự án được cho xem.' : 'Đã lưu trên máy chủ. Mọi người thấy cùng một dữ liệu.'
            : persistent
            ? 'Bản mẫu với dữ liệu giả. Thay đổi chỉ lưu trong trình duyệt này, người khác không thấy.'
            : 'Trình duyệt không cho lưu. Thay đổi sẽ mất khi bạn đóng trang.'}
        </p>
        <View />
      </main>
      {notice && <div className="toast" role="alert"><span>{notice}</span><button type="button" onClick={dismiss}>Đóng</button></div>}
      {password && <Modal title="Đổi mật khẩu" onClose={() => setPassword(false)}><div className="body"><PasswordForm onDone={() => setPassword(false)} /></div></Modal>}
      {backup && <Backup onClose={() => setBackup(false)} />}
    </>
  );
}
