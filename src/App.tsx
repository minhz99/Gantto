import { useEffect, useState } from 'react';
import { undo, useStore } from './store';
import { Backup } from './views/Backup';
import { Overview } from './views/Overview';
import { People } from './views/People';
import { Projects } from './views/Projects';
import { Saturday } from './views/Saturday';
import { Schedule } from './views/Schedule';

const TABS = [
  ['tong-quan', 'Tổng quan', Overview],
  ['du-an', 'Dự án', Projects],
  ['dieu-phoi', 'Điều phối', Schedule],
  ['truc-thu-7', 'Trực thứ 7', Saturday],
  ['nhan-su', 'Nhân sự', People],
] as const;
const current = () => TABS.find(t => t[0] === location.hash.slice(1)) ?? TABS[0];

export function App() {
  const { history, persistent } = useStore();
  const [tab, setTab] = useState(current);
  const [backup, setBackup] = useState(false);
  useEffect(() => {
    const f = () => setTab(current());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const View = tab[2];
  return (
    <>
      <div className="top">
        <div className="bar">
          <h1>Quản lý dự án</h1>
          <div className="actions">
            <button type="button" onClick={undo} disabled={!history.length}>Hoàn tác</button>
            <button type="button" onClick={() => setBackup(true)}>Sao lưu</button>
          </div>
        </div>
        <nav aria-label="Các phần">
          {TABS.map(([id, label]) => (
            <a key={id} href={'#' + id} aria-current={id === tab[0] ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
      </div>
      <main>
        <p className="notice" role="status">
          <span aria-hidden="true" className="notice-dot" />
          {persistent
            ? 'Bản mẫu với dữ liệu giả. Thay đổi chỉ lưu trong trình duyệt này, người khác không thấy.'
            : 'Trình duyệt không cho lưu. Thay đổi sẽ mất khi bạn đóng trang.'}
        </p>
        <View />
      </main>
      {backup && <Backup onClose={() => setBackup(false)} />}
    </>
  );
}
