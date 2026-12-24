import { useEffect, useState } from 'react';
import { today } from '../logic';
import { dueFor, entries, type Notices } from '../notices';
import { backend, useStore } from '../store';
import type { User } from '../access';
import { dmy, leftText, Modal } from '../ui';
import { ProjectForm } from './ProjectForm';

const NONE: Notices = { seen: 0, list: [] };
const when = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function Bell({ user }: { user: User }) {
  const { db } = useStore();
  const [notices, setNotices] = useState(NONE);
  /** Số thứ tự đã xem lúc mở, để còn tô đậm mục mới. null là đang đóng. */
  const [opened, setOpened] = useState<number | null>(null);
  const [project, setProject] = useState<string | null>(null);
  const now = today(), dayKey = `quan-ly-du-an/nhac/${user.id}`;
  const [remindedOn, setRemindedOn] = useState(() => localStorage.getItem(dayKey));

  // Dữ liệu vừa đổi thì hỏi lại. Lỗi mạng đã có dòng báo chung, lần đổi sau sẽ hỏi tiếp.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => void backend.then(b => b.notices()).then(n => { if (live) setNotices(n); }, () => {}), 700);
    return () => { live = false; clearTimeout(t); };
  }, [db]);

  const list = entries(notices.list), due = dueFor(db, user.person, now);
  const count = list.filter(e => e.seq > notices.seen).length + (remindedOn === now ? 0 : due.length);
  const open = () => {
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
      {opened !== null && !shown && <Modal title="Thông báo" onClose={() => setOpened(null)}>
        <div className="body notices">
          {due.length > 0 && <section>
            <h3>Trễ hoặc sắp đến hạn</h3>
            <ul>{due.map(({ project: p, step }) => (
              <li key={p.id + step.key}>
                <button type="button" className="link" onClick={() => setProject(p.id)}>{p.company}</button>
                <div>{step.name}, {dmy(step.plan)} <span className={`tag${step.plan < now ? ' bad' : ''}`}>{leftText(step.plan, now)}</span></div>
              </li>
            ))}</ul>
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
