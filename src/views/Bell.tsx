import { useEffect, useRef, useState } from 'react';
import { notifyDesktop } from '../desktop';
import { today } from '../logic';
import { dueFor, entries, type Due, type Notices } from '../notices';
import { isTime, message, readPrefs, type Prefs } from '../reminders';
import { backend, useAccess, useStore } from '../store';
import type { User } from '../access';
import { Modal } from '../ui';
import { ProjectForm } from './ProjectForm';
import { DueItem, DuePopup, ReminderForm } from './Reminder';

const NONE: Notices = { seen: 0, list: [] };
const when = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function Bell({ user }: { user: User }) {
  const { db } = useStore();
  const access = useAccess();
  const [notices, setNotices] = useState(NONE);
  /** Số thứ tự đã xem lúc mở, để còn tô đậm mục mới. null là đang đóng. */
  const [opened, setOpened] = useState<number | null>(null);
  const [project, setProject] = useState<string | null>(null);
  const now = today(), dayKey = `quan-ly-du-an/nhac/${user.id}`;
  const [remindedOn, setRemindedOn] = useState(() => localStorage.getItem(dayKey));

  const prefsKey = `quan-ly-du-an/thong-bao/${user.id}`, shownKey = `quan-ly-du-an/da-bao/${user.id}`;
  const [prefs, setPrefs] = useState(() => readPrefs(localStorage.getItem(prefsKey)));
  const [setting, setSetting] = useState(false);
  const [popup, setPopup] = useState<Due[]>([]);
  const dueNow = (p: Prefs) => dueFor(db, user.person, today(), { ...p, all: p.all && access.edit });
  const save = (p: Prefs) => {
    localStorage.setItem(prefsKey, JSON.stringify(p));
    localStorage.removeItem(shownKey); // vừa chỉnh thì báo lại theo cách mới
    setPrefs(p);
    setSetting(false);
  };

  // Tới giờ thì báo. Ứng dụng có thể mở qua nhiều ngày nên phải xem lại mỗi phút.
  const tick = useRef(() => {});
  tick.current = () => {
    const day = today();
    if (opened !== null || !isTime(prefs, new Date(), day, localStorage.getItem(shownKey))) return;
    const list = dueNow(prefs);
    if (!list.length) return;
    try { localStorage.setItem(shownKey, day); } catch { return; } // không nhớ được thì thôi, kẻo phút nào cũng báo
    setPopup(list);
    void notifyDesktop(message(list, day)).catch(() => {});
  };
  useEffect(() => {
    const first = setTimeout(() => tick.current(), 1500), t = setInterval(() => tick.current(), 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);

  // Dữ liệu vừa đổi thì hỏi lại. Lỗi mạng đã có dòng báo chung, lần đổi sau sẽ hỏi tiếp.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => void backend.then(b => b.notices()).then(n => { if (live) setNotices(n); }, () => {}), 700);
    return () => { live = false; clearTimeout(t); };
  }, [db]);

  const list = entries(notices.list), due = dueNow(prefs);
  const count = list.filter(e => e.seq > notices.seen).length + (remindedOn === now ? 0 : due.length);
  const open = () => {
    setPopup([]);
    setOpened(notices.seen);
    const latest = Math.max(notices.seen, ...notices.list.map(n => n.seq));
    if (latest > notices.seen) {
      setNotices({ ...notices, seen: latest });
      void backend.then(b => b.seen(latest)).catch(() => {});
    }
    try { localStorage.setItem(dayKey, now); } catch { /* chỉ là nhắc lại lần nữa */ }
    setRemindedOn(now);
  };
  const company = (id: string) => db.projects.find(p => p.id === id)?.company;
  const shown = project && db.projects.find(p => p.id === project);
  return (
    <>
      <button type="button" className="bell" onClick={open} aria-label={count ? `Thông báo, ${count} mục mới` : 'Thông báo'}>
        Thông báo{count > 0 && <b>{count > 99 ? '99+' : count}</b>}
      </button>
      {popup.length > 0 && !shown && <DuePopup due={popup} onOpen={setProject} onAll={open} onClose={() => setPopup([])} />}
      {opened !== null && !shown && setting && <Modal title="Cài đặt thông báo" onClose={() => setSetting(false)}>
        <ReminderForm prefs={prefs} canAll={access.edit} sample={dueNow} onSave={save} />
      </Modal>}
      {opened !== null && !shown && !setting && <Modal title="Thông báo" onClose={() => setOpened(null)}>
        <div className="body notices">
          <button type="button" className="set" onClick={() => setSetting(true)}>Cài đặt thông báo</button>
          {due.length > 0 && <section>
            <h3>Trễ hoặc sắp đến hạn</h3>
            <ul>{due.map(d => <DueItem key={d.project.id + d.step.key} due={d} now={now} onOpen={setProject} />)}</ul>
          </section>}
          {list.length > 0 && <section>
            <h3>Thay đổi trong 30 ngày</h3>
            <ul>{list.map(e => (
              <li key={e.seq} className={e.seq > opened ? 'new' : undefined}>
                {e.projects.length === 1
                  ? <button type="button" className="link" onClick={() => setProject(e.projects[0])}>{company(e.projects[0]) ?? 'Dự án'}</button>
                  : <b>{e.projects.length} dự án</b>}
                {e.lines.map(l => <div key={l}>{l}</div>)}
                <small>{e.who && `${e.who}, `}{when.format(new Date(e.at))}</small>
              </li>
            ))}</ul>
          </section>}
          {!due.length && !list.length && <p className="empty-note">Chưa có thông báo</p>}
        </div>
      </Modal>}
      {shown && <ProjectForm key={shown.id} initial={shown} onClose={() => setProject(null)} />}
    </>
  );
}
