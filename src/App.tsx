import { useEffect, useRef, useState, type ComponentType } from 'react';
import { APP, DESKTOP } from './backend';
import { useToday } from './day';
import { openByDefault } from './desktop';
import { useDraft } from './draft';
import { AutoDuty } from './present';
import { HAS_DOCS, startDocs } from './docs';
import { browse, projectPage } from './external';
import { personMenu, projectMenu } from './actions';
import { dropMenu, MenuHost, openDialog, openMenu } from './menu';
import { personal } from './personal';
import { settingsOf, tabOn } from './settings';
import { dismiss, hush, logout, REMOTE, undo, useAccess, useStore } from './store';
import { remember } from './support';
import { tabName } from './tabs';
import { Accounts } from './views/Accounts';
import { Attendance } from './views/Attendance';
import { Bell } from './views/Bell';
import { AutoBackup } from './views/AutoBackup';
import { Backup } from './views/Backup';
import { Docs } from './views/Docs';
import { Lock } from './views/Lock';
import { Overview } from './views/Overview';
import { People } from './views/People';
import { PersonalSettings, type Group } from './views/Personal';
import { Phones, useSite } from './views/Phones';
import { ClaudeHelp } from './views/Claude';
import { AGAIN, Finder } from './views/Finder';
import { Projects } from './views/Projects';
import { Schedule } from './views/Schedule';
import { Settings } from './views/Settings';
import { ShotButton } from './views/Shot';
import { HealthAlert, HubWork, SpaceAlert, Storage } from './views/Storage';
import { UpdateButton, WhatsNew } from './views/Update';
import { FunctionsWork } from './views/Functions';
import { SiteWork, WebSite } from './views/WebSite';
import { Toast } from './ui';

/** Gantto không có phần quản trị, Gantto Admin không có phần dự án. */
const TABS: (readonly [id: string, label: string, view: ComponentType])[] = [
  ...(__EDITION__ === 'admin' ? [] : [
    ['tong-quan', 'Tổng quan', Overview],
    ['du-an', 'Dự án', Projects],
    ['dieu-phoi', 'Điều phối', Schedule],
    ['cham-cong', 'Chấm công', Attendance],
  ] as const),
  ...(__EDITION__ === 'staff' ? [] : [['tai-khoan', 'Tài khoản', Accounts]] as const),
  ['ho-so', 'Hồ sơ', Docs],
  ['nhan-su', 'Nhân sự', People],
  ...(__EDITION__ === 'staff' ? [] : [['luu-tru', 'Lưu trữ', Storage], ['ban-web', 'Bản web', WebSite], ['cai-dat', 'Cài đặt công ty', Settings]] as const),
];
/** Các trang không có tiêu đề nào trên màn hình. Trình đọc màn hình vẫn cần tên trang. */
const UNTITLED = ['du-an', 'dieu-phoi', 'cham-cong', 'nhan-su', 'tai-khoan'];
const current = () => TABS.find(t => t[0] === (location.hash.slice(1).split('/')[0] || personal().start)) ?? TABS[0];

export function App() {
  const { db, history, persistent, user, phase, online, unsaved, safe, notice, said, asleep } = useStore();
  const access = useAccess(), draft = useDraft();
  useToday();
  const role = user?.role;
  /** Trang đang nằm dưới màn hình Đăng nhập thì việc chạy nền và phím tắt phải ngừng. */
  const live = phase === 'ready' && !user?.mustChange;
  useEffect(() => { if (role && role !== 'admin') void openByDefault().catch(() => {}); }, [role]);
  // Bản chung cho cả hai (bản xem thử) thì màu theo tài khoản.
  const admin = __EDITION__ === 'all' && access.admin;
  useEffect(() => {
    if (!admin) return;
    document.documentElement.classList.add('admin');
    return () => document.documentElement.classList.remove('admin');
  }, [admin]);
  const [tab, setTab] = useState(current), [hash, setHash] = useState(location.hash), [round, setRound] = useState(0);
  const site = useSite(), main = useRef<HTMLElement>(null);
  const [backup, setBackup] = useState(false);
  /** Nhóm đang mở trong cài đặt cá nhân. */
  const [settings, setSettings] = useState<Group | null>(null);
  const [ask, setAsk] = useState(0);
  useEffect(() => remember(notice), [notice]);
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(hush, 8000);
    return () => clearTimeout(t);
  }, [said]);
  // Chạy ở mọi trang, để file vẫn đi khi đang làm việc khác.
  const who = live && user && `${user.id} ${user.role}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (who && user && HAS_DOCS ? startDocs(user) : undefined), [who]);
  useEffect(() => {
    const f = () => { setTab(current()); setHash(location.hash); };
    const g = () => setRound(n => n + 1);
    addEventListener('hashchange', f);
    addEventListener(AGAIN, g);
    return () => { removeEventListener('hashchange', f); removeEventListener(AGAIN, g); };
  }, []);
  // Màn hình hẹp thì hàng thẻ cuộn ngang, thẻ đang mở phải luôn nhìn thấy.
  useEffect(() => { document.querySelector('nav [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [tab]);
  useEffect(() => {
    if (!live) return;
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !(e.target as HTMLElement).closest?.('input, textarea, dialog')) { e.preventDefault(); undo(); }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [live]);
  const allowed: Partial<Record<string, boolean>> = { 'ho-so': HAS_DOCS, 'tai-khoan': REMOTE && access.admin, 'nhan-su': true, 'luu-tru': REMOTE && access.admin, 'ban-web': REMOTE && access.admin, 'cai-dat': access.admin };
  const tabs = TABS.filter(t => (allowed[t[0]] ?? access.projects) && tabOn(settingsOf(db), t[0])).map(([id, label, view]) => [id, tabName(id, label, access.me), view] as const);
  // Nhân viên chỉ xem được danh sách nhân sự nên trang đó nằm dưới tên người dùng.
  const bar = tabs.filter(t => !access.me || t[0] !== 'nhan-su');
  const shown = tabs.find(t => t[0] === tab[0]) ?? tabs[0];
  const View = shown[2];
  // Alt và số thứ tự để sang trang khác.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^Digit[1-9]$/.test(e.code) && bar[Number(e.code.slice(5)) - 1];
      if (!t || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      location.hash = t[0];
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  // Chỗ không có menu riêng: theo dự án hoặc người ở chỗ bấm, không có thì menu chung. Ô nhập và chữ đang bôi đen giữ menu sẵn có để cắt, chép, dán.
  useEffect(() => {
    const f = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (e.defaultPrevented || el.closest('input, textarea, select') || getSelection()?.toString()) return;
      if (el.closest('dialog')) return e.preventDefault();
      const near = el.closest<HTMLElement>('[data-project], [data-person]')?.dataset;
      const project = db.projects.find(p => p.id === near?.project), person = db.people.find(p => p.id === near?.person);
      if (project) return openMenu(e, project.company, projectMenu(db, access, project));
      if (person) return openMenu(e, person.name, personMenu(db, access, person));
      openMenu(e, '', [
        { label: 'Hoàn tác', off: !history.length, run: undo }, '-',
        ...tabs.map(t => ({ label: t[1], checked: t === shown, run: () => { location.hash = t[0]; } })),
      ]);
    };
    document.addEventListener('contextmenu', f);
    return () => document.removeEventListener('contextmenu', f);
  });
  return (
    <>
      {/* Là nút chứ không phải liên kết, vì phần sau dấu # của địa chỉ là trang đang mở. */}
      <button type="button" className="skip" onClick={() => main.current?.focus()}>Tới nội dung</button>
      <div className="top">
        <div className="bar">
          <h1><svg viewBox="0 0 22 18" aria-hidden="true"><rect width="14" height="4" rx="2" fill="#fff" /><rect x="6" y="7" width="16" height="4" rx="2" fill="#9db4ff" /><rect x="3" y="14" width="14" height="4" rx="2" fill="#fff" /></svg>{__EDITION__ === 'all' && access.admin ? 'Gantto Admin' : APP}</h1>
          <nav aria-label="Các phần">
            {bar.map(([id, label], i) => (
              <a key={id} title={`Alt+${i + 1}`} href={'#' + id} aria-current={id === shown[0] ? 'page' : undefined}>{label}{id === 'cai-dat' && draft && id !== shown[0] && <i className="unsaved" title="Chưa lưu" aria-label="chưa lưu" />}</a>
            ))}
          </nav>
          <div className="actions">
            {user && access.admin && <span className="whoami" title={user.name}>{user.name}</span>}
            {__EDITION__ !== 'admin' && access.projects && <Finder tabs={tabs.map(([id, label]) => ({ id, label }))} />}
            {DESKTOP && user && live && <UpdateButton admin={access.admin} unsaved={unsaved > 0} ask={ask} />}
            {user?.person && live && access.projects && <Bell user={user} onSettings={() => setSettings('thong-bao')} />}
            {__EDITION__ !== 'admin' && <ShotButton label={shown[1]} />}
            <button type="button" onClick={undo} disabled={!history.length}>Hoàn tác</button>
            {__EDITION__ !== 'staff' && access.admin && <button type="button" onClick={() => setBackup(true)}>Sao lưu</button>}
            {!user || access.admin ? <button type="button" onClick={() => setSettings('man-hinh')}>Cài đặt</button>
              : <button type="button" className="me" title={user.name} aria-haspopup="menu" onClick={e => dropMenu(e, user.name, [
                REMOTE && site && { label: 'Điện thoại', run: () => openDialog(close => <Phones site={site} onClose={close} />) },
                REMOTE && site && { label: 'MCP', run: () => openDialog(close => <ClaudeHelp onClose={close} />) },
                bar.length < tabs.length && { label: 'Nhân sự', checked: shown[0] === 'nhan-su', run: () => { location.hash = 'nhan-su'; } },
                { label: 'Cài đặt', run: () => setSettings('man-hinh') },
                '-',
                REMOTE && { label: 'Đăng xuất', off: unsaved > 0, run: () => void logout() },
              ])}><span>{user.name}</span></button>}
          </div>
        </div>
      </div>
      <main ref={main} tabIndex={-1}>
        {UNTITLED.includes(shown[0]) && <h2 className="sr">{shown[1]}</h2>}
        {(!online || !persistent) && <p className="notice bad" role="status">
          <span aria-hidden="true" className="notice-dot" />
          {online ? 'Trình duyệt không cho lưu. Thay đổi sẽ mất khi bạn đóng trang.'
            : `${asleep ? `Supabase đang tạm dừng, dữ liệu vẫn còn.${__EDITION__ === 'staff' ? ' Báo người quản trị bật lại.' : ''}` : 'Mất kết nối máy chủ, đang thử lại.'}${unsaved ? safe ? ` ${unsaved} thay đổi đã giữ trên máy, có mạng sẽ tự gửi.` : ` Còn ${unsaved} thay đổi chưa lưu, đừng đóng phần mềm.` : ''}`}
          {!online && asleep && __EDITION__ !== 'staff' && access.admin && <button type="button" onClick={() => void browse(projectPage())}>Mở trang Supabase</button>}
        </p>}
        {__EDITION__ !== 'admin' && live && <AutoDuty />}
        {live && (__EDITION__ === 'staff' ? <AutoBackup /> : <AutoBackup open={backup} onOpen={() => setBackup(true)} />)}
        {__EDITION__ !== 'staff' && live && shown[0] !== 'luu-tru' && <><SpaceAlert /><HealthAlert /></>}
        {__EDITION__ !== 'staff' && live && access.admin && DESKTOP && <HubWork />}
        {__EDITION__ !== 'staff' && live && access.admin && DESKTOP && <><SiteWork at={shown[0]} /><FunctionsWork at={shown[0]} /></>}
        {/* Bộ lọc của trang Dự án nằm trong địa chỉ, đổi địa chỉ thì phải đọc lại. */}
        <View key={`${shown[0] === 'du-an' ? hash : shown[0]} ${round}`} />
      </main>
      {notice && <Toast role="alert"><span>{notice}</span><button type="button" onClick={dismiss}>Đóng</button></Toast>}
      {!notice && said && said.batch === history.at(-1) && <Toast role="status"><span>{said.text}</span><button type="button" onClick={() => { hush(); undo(); }}>Hoàn tác</button></Toast>}
      {settings && <PersonalSettings user={user} at={settings} tabs={tabs.map(([id, label]) => ({ id, label }))} onClose={() => setSettings(null)} onUpdate={() => { setSettings(null); setAsk(ask + 1); }} />}
      {/* Đứng trước màn hình khoá, để màn hình khoá mở sau và nằm trên. */}
      {user && live && DESKTOP && <WhatsNew />}
      {user && live && REMOTE && <Lock name={user.name} unsaved={unsaved > 0} />}
      <MenuHost />
      {__EDITION__ !== 'staff' && backup && <Backup onClose={() => setBackup(false)} />}
    </>
  );
}
