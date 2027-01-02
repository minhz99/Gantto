import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import '../finder.css';
import { assign, editProject } from '../actions';
import { calledOf, kindYear } from '../customers';
import { best, find, wordsOf } from '../find';
import * as L from '../logic';
import { settingsOf, stageName } from '../settings';
import { store } from '../personal';
import { useAccess, useStore } from '../store';
import { blankTrip } from '../trips';
import { openClient } from './Customers';
import { VIEW as PROJECT_VIEW, viewsOf as projectViews } from './Projects';
import { VIEW as PLAN_VIEW, viewsOf as planViews } from './Schedule';
import { openTrip } from './TripForm';
import { swallowSecond, useReturn } from '../ui';

interface Row { key: string; group: string; label: string; more?: string; run: () => void }

/** Nút tìm trên thanh trên cùng, mở được bằng Ctrl+K ở mọi trang. */
/** Mở lại đúng trang đang mở, để bộ lọc vừa đổi về như lần tìm đó. */
export const AGAIN = 'gantto-mo-lai';
export function Finder({ tabs }: { tabs: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const f = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      // Đang mở biểu mẫu hay màn hình khoá thì không chen lên trên.
      if (!document.querySelector('dialog[open], .shot-cover')) setOpen(true);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  return (
    <>
      <button type="button" className="find-open" title="Ctrl+K" aria-keyshortcuts="Control+K" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3.5 3.5" /></svg>Tìm</button>
      {open && <Finding tabs={tabs} onClose={() => setOpen(false)} />}
    </>
  );
}

function Finding({ tabs, onClose }: { tabs: { id: string; label: string }[]; onClose: () => void }) {
  const { db } = useStore(), access = useAccess(), s = settingsOf(db), now = L.today();
  const outside = useRef(false), box = useRef<HTMLDialogElement>(null), list = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  /** Mã của dòng đang chọn, rỗng là dòng đầu. Máy khác xoá bớt dự án thì các dòng dồn lên, nhớ số thứ tự là Enter mở nhầm. */
  const [on, setOn] = useState('');
  useReturn();
  useEffect(() => { if (!box.current?.open) box.current?.showModal(); return swallowSecond; }, []);
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [on, q]);

  const go = (tab: string, key?: string, view?: string) => () => { if (key && view) store(key, view); if (location.hash === `#${tab}`) dispatchEvent(new Event(AGAIN)); else location.hash = tab; };
  const acts: Row[] = access.edit ? [
    { key: 'moi', group: 'Việc nhanh', label: 'Thêm dự án', run: () => editProject(L.newProject(s, now)) },
    { key: 'chuyen', group: 'Việc nhanh', label: 'Thêm chuyến', run: () => openTrip(blankTrip(now)) },
    { key: 'nhom', group: 'Việc nhanh', label: 'Phân công nhóm', run: () => assign({ people: [], from: now, to: now }) },
  ] : [];
  const inside = (tab: string, key: string, views: [string, string][]): Row[] => {
    const t = tabs.find(x => x.id === tab);
    return t ? views.map(([v, label]) => ({ key: `${tab}/${v}`, group: 'Trang', label: `${t.label}: ${label}`, run: go(tab, key, v) })) : [];
  };
  const pages: Row[] = tabs.flatMap(t => (t.id === 'du-an' ? inside(t.id, PROJECT_VIEW, projectViews(access.me)) : t.id === 'dieu-phoi' ? inside(t.id, PLAN_VIEW, planViews(access.me))
    : [{ key: t.id, group: 'Trang', label: t.label, run: go(t.id) }]));
  const words = wordsOf(q);
  const rows: Row[] = !words.length ? [...acts, ...pages] : [
    ...(access.projects ? find(db, q) : []).map((h): Row => {
      if (h.kind === 'project') return { key: `d-${h.project.id}`, group: 'Dự án', label: h.project.company, more: [kindYear(h.project), stageName(s, L.stageOf(db, h.project, now))].filter(Boolean).join(', '), run: () => editProject(h.project) };
      if (h.kind === 'client') return { key: `k-${h.client.id || h.client.name}`, group: 'Khách hàng', label: calledOf(h.client), more: `${h.client.projects.length} dự án`, run: () => openClient(h.client) };
      return { key: `n-${h.person.id}`, group: 'Dự án của', label: h.person.name, run: go(`du-an/open/${h.person.id}`) };
    }),
    ...best([...acts, ...pages], r => r.label, words, 5),
  ];
  const at = on ? rows.findIndex(r => r.key === on) : 0;
  const pick = (r?: Row) => { if (!r) return; onClose(); r.run(); };
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return; // đang gõ dấu tiếng Việt
    if (e.key === 'Enter') { e.preventDefault(); return pick(rows[at]); }
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!by || !rows.length) return;
    e.preventDefault();
    setOn(rows[at < 0 ? 0 : (at + by + rows.length) % rows.length].key);
  };
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- bấm ra ngoài thì đóng, bàn phím dùng Esc
    <dialog ref={box} className="finder" aria-label="Tìm" onClose={onClose} onMouseDown={e => { outside.current = e.target === box.current; }} onClick={e => { if (e.target === box.current && outside.current) onClose(); }}>
      <input type="search" autoFocus role="combobox" aria-expanded={rows.length > 0} aria-controls="finder-list" aria-activedescendant={rows[at] && `find-${at}`} aria-label="Tìm" placeholder="Dự án, khách hàng, người, trang"
        value={q} onChange={e => { setQ(e.target.value); setOn(''); }} onKeyDown={key} />
      <div id="finder-list" role="listbox" aria-label="Kết quả" hidden={!rows.length} ref={list}>
        {rows.map((r, i) => (
          <div key={r.key} role="presentation">
            {r.group !== rows[i - 1]?.group && <p>{r.group}</p>}
            <button type="button" id={`find-${i}`} role="option" tabIndex={-1} aria-selected={i === at} onPointerMove={() => setOn(r.key)} onClick={() => pick(r)}><span>{r.label}</span>{r.more && <small>{r.more}</small>}</button>
          </div>
        ))}
      </div>
      <p role="status">{!rows.length && 'Không tìm thấy'}</p>
    </dialog>
  );
}
