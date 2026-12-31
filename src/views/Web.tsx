// Bản web, chủ yếu mở trên điện thoại: xem dự án và lịch, chấm công hôm nay và hôm qua, nhận thông báo. Cùng dữ liệu và quyền với Gantto trên Windows.
import { useEffect, useState, type ComponentType } from 'react';
import '../web.css';
import { CLOUD } from '../backend';
import { useToday } from '../day';
import { usePhone } from '../phone';
import { takeCode } from '../pairing';
import { settingsOf, tabOn } from '../settings';
import { dismiss, logout, tell, useAccess, useStore } from '../store';
import { tabName } from '../tabs';
import { AddToHome } from './AddToHome';
import { ClaudeLogin, takeRequest } from './ClaudeLogin';
import { Panel } from './Gate';
import { Overview } from './Overview';
import { Notify } from './Notify';
import { Pair } from './Pair';
import { Projects } from './Projects';
import { Punch } from './Punch';
import { Schedule } from './Schedule';
import { dropMenu, MenuHost } from '../menu';
import { Tv } from './Tv';

const TABS: (readonly [id: string, label: string, view: ComponentType, icon: string])[] = [
  ['tong-quan', 'Tổng quan', Overview, 'M4 13h6V4H4zm0 7h6v-5H4zm8 0h8v-9h-8zm0-16v5h8V4z'],
  ['du-an', 'Dự án', Projects, 'M4 5h10v3H4zm5 5.5h11v3H9zM6 16h10v3H6z'],
  ['dieu-phoi', 'Lịch', Schedule, 'M7 3v2H4v15h16V5h-3V3h-2v2H9V3zM6 10h12v8H6z'],
  ['cham-cong', 'Chấm công', Punch, 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l5 3 1-1.7-4-2.3V7z'],
];
const at = () => location.hash.slice(1).split('/')[0];

/** Quyết định hiện gì trước khi vào: nối bằng mã QR, chờ, hoặc báo lỗi. */
export function WebGate() {
  const { phase, user, asleep } = useStore();
  const [code, setCode] = useState(takeCode), [claude, setClaude] = useState(takeRequest), [bad, setBad] = useState('');
  useEffect(() => {
    const f = () => { const c = takeCode(), r = takeRequest(); if (c) setCode(c); if (r) setClaude(r); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  // Mã hỏng mà điện thoại vẫn đang đăng nhập thì vào thẳng phần mềm, câu báo hiện ở góc dưới.
  const inside = phase === 'ready' && !!user;
  useEffect(() => { if (bad && inside) { tell(bad); setBad(''); } }, [bad, inside]);
  const again = <button type="button" className="primary" onClick={() => location.reload()}>Thử lại</button>;
  if (!CLOUD?.url) return <Panel title="Trang này chưa thuộc công ty nào" />;
  if (claude) return <ClaudeLogin key={claude} request={claude} />;
  if (code) return <Pair key={code} code={code} onDone={() => setCode(null)} onFail={text => { setCode(null); setBad(text); }} />;
  if (phase === 'loading') return <Panel title="Đang mở..." />;
  if (phase === 'unreachable') return asleep ? <Panel title="Supabase đang tạm dừng"><p>Dữ liệu vẫn còn. Báo người quản trị mở Gantto Admin để bật lại.</p>{again}</Panel>
    : <Panel title="Không kết nối được máy chủ"><p>Kiểm tra mạng rồi thử lại.</p>{again}</Panel>;
  if (phase === 'upgrade') return <Panel title="Đang chờ nâng cấp"><p>Báo người quản trị mở Gantto Admin để nâng cấp.</p>{again}</Panel>;
  return phase === 'login' || !user ? <Pair code={null} why={bad} onDone={() => setBad('')} /> : <Web />;
}

function Web() {
  const { db, user, online, unsaved, asleep, notice } = useStore(), { me } = useAccess(), phone = usePhone();
  useToday();
  const tabs = TABS.filter(t => tabOn(settingsOf(db), t[0]));
  const [hash, setHash] = useState(at), [full, setFull] = useState(location.hash);
  useEffect(() => {
    const f = () => { setHash(at()); setFull(location.hash); scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  if (hash === 'tv') return <Tv />;
  const [id, label, View] = tabs.find(t => t[0] === hash) ?? tabs[0];
  const project = () => { location.hash = 'tv'; void document.documentElement.requestFullscreen?.().catch(() => {}); };
  return (
    <div className={phone ? 'web phone' : 'web'}>
      <div className="top"><div className="bar">
        <h1>{document.title}</h1>
        <nav aria-label="Các phần">{tabs.map(([key, label, , icon]) => (
          <a key={key} href={`#${key}`} aria-current={key === id ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>{tabName(key, label, me)}</a>
        ))}</nav>
        <div className="actions">
          <AddToHome />
          <Notify />
          <button type="button" className="to-tv" onClick={project}>Chiếu lên TV</button>
          <button type="button" className="me" aria-label={`Tài khoản ${user?.name}`} aria-haspopup="menu" onClick={e => dropMenu(e, user?.name ?? '', [
            { label: 'Đăng xuất', danger: true, title: unsaved ? `Còn ${unsaved} thay đổi chưa gửi, vào lại đúng tài khoản này mới gửi tiếp` : 'Vào lại phải quét mã QR', items: [{ label: 'Đăng xuất', danger: true, run: () => void logout() }, { label: 'Ở lại', run: () => {} }] },
          ])}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.3-8 5.2V21h16v-1.8c0-2.9-3.6-5.2-8-5.2z" /></svg><span>{user?.name}</span></button>
        </div>
      </div></div>
      <main>
        {!online && <p className="notice bad" role="status"><span aria-hidden="true" className="notice-dot" />{asleep ? 'Supabase đang tạm dừng, dữ liệu vẫn còn. Báo người quản trị bật lại.' : 'Mất kết nối, đang hiện bản cũ.'}</p>}
        {(id === 'du-an' || id === 'dieu-phoi') && <h2 className="sr">{tabName(id, label, me)}</h2>}
        <View key={id === 'du-an' ? full : id} />
      </main>
      {notice && <div className="toast" role="alert"><span>{notice}</span><button type="button" onClick={dismiss}>Đóng</button></div>}
      <MenuHost />
    </div>
  );
}
