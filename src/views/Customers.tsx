import { useState, type FormEvent } from 'react';
import '../customers.css';
import { editProject } from '../actions';
import { clientOf, calledOf, clientsOf, mergeClient, nowOf, plain, saveClient, twinOf, yearOf, type Client } from '../customers';
import { HAS_DOCS, useDocs } from '../docs';
import * as L from '../logic';
import { openDialog } from '../menu';
import { nameKey, roleOr, settingsOf, stageName, stageTone, tabOn } from '../settings';
import { newId, update, useAccess, useStore } from '../store';
import type { Project } from '../types';
import { blend } from '../changes';
import { Clash, DeleteButton, dmy, Field, Modal, NOT_BLANK, unlessClash } from '../ui';
import { Add, DocList } from './Docs';

/** `words` đã bỏ dấu, xem plain(). */
export const matches = (c: Client, words: string) => plain(`${c.name} ${c.short}`).includes(words);
export const openClient = (c: Client) => openDialog(close => <ClientDialog client={c} onClose={close} onOpen={editProject} />);
const editClient = (c: Client) => openDialog(close => <CustomerForm initial={c} onClose={close} />);

/** Mọi khách hàng, mở ra là các dự án đã làm. Đang tìm thì mở sẵn. */
export function Customers({ words }: { words: string }) {
  const { db } = useStore();
  const access = useAccess();
  const [open, setOpen] = useState<string[]>([]);
  const list = clientsOf(db).filter(c => !words || matches(c, words) || c.projects.some(p => plain(`${p.industry} ${p.type}`).includes(words)));
  if (!list.length) return <p>{words ? 'Không có khách hàng nào khớp.' : 'Chưa có khách hàng nào.'}</p>;
  const few = !!words && list.length <= 5;
  return (
    <ul className="clients">{list.map(c => {
      const key = c.projects.at(-1)?.id ?? (c.id || c.name), shown = few || open.includes(key), last = c.projects[0];
      const types = [...new Set(c.projects.flatMap(p => L.partsOf(p.type)))];
      return (
        <li key={key} className="panel">
          <div className="client-head">
            <button type="button" className="expand" disabled={few || !c.projects.length} aria-expanded={shown} aria-label={`Dự án của ${calledOf(c)}`} onClick={() => setOpen(shown ? open.filter(x => x !== key) : [...open, key])}>{shown ? '−' : '+'}</button>
            <div><b>{calledOf(c)}</b>{c.short && <small>{c.name}</small>}</div>
            <span className="client-sum">{[`${c.projects.length} dự án`, types.join(', '), last && yearOf(last) && `gần nhất ${yearOf(last)}`].filter(Boolean).join(', ')}</span>
            {access.edit && <button type="button" aria-label={`Sửa tên ${calledOf(c)}`} onClick={() => editClient(c)}>Sửa tên</button>}
          </div>
          {shown && c.projects.length > 0 && <History projects={c.projects} onOpen={editProject} />}
        </li>
      );
    })}</ul>
  );
}

/** Các dự án của một khách hàng kèm hồ sơ của từng dự án. Không có `onOpen` thì chỉ xem. */
function History({ projects, onOpen }: { projects: Project[]; onOpen?: (p: Project) => void }) {
  const { db } = useStore();
  const { docs: d } = useDocs(), now = L.today(), s = settingsOf(db), docs = HAS_DOCS && tabOn(s, 'ho-so');
  const name = (id: string) => db.people.find(p => p.id === id)?.name ?? '';
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="Các dự án đã làm">
      <table className="history">
        <thead><tr><th>Năm</th><th>Loại hình</th><th>Giai đoạn</th><th>{roleOr(s, 'KT', 'Phụ trách')}</th><th>Ngày ký hợp đồng</th>{docs && <th>Hồ sơ</th>}</tr></thead>
        <tbody>{projects.map(p => {
          const stage = L.stageOf(db, p, now), files = d?.list.filter(x => x.project === p.id) ?? [], what = p.type || 'Dự án', products = p.products.map(x => x.name).filter(Boolean).join(', ');
          return (
            <tr key={p.id} data-project={onOpen ? p.id : undefined}>
              <td>{yearOf(p)}</td>
              <td className="name">{onOpen ? <button type="button" className="link" onClick={() => onOpen(p)}>{what}</button> : what}{products && products !== L.partsOf(p.type).join(', ') && <small>{products}</small>}</td>
              <td><span className={'tag s-' + stageTone(stage)}>{stageName(settingsOf(db), stage)}</span></td>
              <td>{name(p.tech)}</td>
              <td>{dmy(p.signed)}</td>
              {docs && <td>{files.length ? <DocList list={files} company={p.company} /> : 'Chưa có'}<Add project={p} /></td>}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

export function ClientDialog({ client, onClose, onOpen }: { client: Client; onClose: () => void; onOpen?: (p: Project) => void }) {
  const { db } = useStore();
  const now = clientsOf(db).find(c => (client.id ? c.id === client.id : nameKey(c.name) === nameKey(client.name))) ?? client.projects.map(p => clientOf(db, p.id)).find(c => !!c) ?? { ...client, projects: [] };
  return (
    <Modal title={calledOf(now)} onClose={onClose}>
      <div className="body">
        {now.short && <p>{now.name}</p>}
        {now.projects.length ? <History projects={now.projects} onOpen={onOpen} /> : <p>Chưa có dự án</p>}
      </div>
    </Modal>
  );
}

/** Tên công ty và tên gọi. `onSaved` nhận tên gọi vừa lưu, hoặc tên gọi của khách hàng được gộp vào. */
export function CustomerForm({ initial, onClose, onSaved }: { initial: Client; onClose: () => void; onSaved?: (called: string) => void }) {
  const { db } = useStore();
  const [name, setName] = useState(initial.name), [short, setShort] = useState(initial.short), [clash, setClash] = useState(false);
  const isNew = !initial.id && !initial.projects.length;
  const twin = twinOf(db, initial, name, short), now = isNew ? initial : nowOf(db, initial);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || twin) return;
    const clean = (s: string) => s.replace(/\s+/g, ' ').trim(), id = newId('kh'), form = { name: clean(name), short: clean(short) };
    // Chưa có dòng riêng thì tên lấy từ dự án đầu tiên. Dự án đó đi thì cách viết hoa có thể đổi, không phải có người đổi tên.
    const was = now && !initial.id ? now.name : initial.name;
    const next = unlessClash(() => blend(now, { name: was, short: initial.short }, form));
    if (!next) return setClash(true);
    update(d => saveClient(d, initial, next.name, next.short, () => id));
    onSaved?.(calledOf(next));
    onClose();
  };
  const join = () => {
    if (!twin) return;
    if (!now && !initial.projects.every(p => twin.projects.some(x => x.id === p.id))) return setClash(true);
    if (now && !isNew) update(d => mergeClient(d, initial, twin));
    onSaved?.(calledOf(twin));
    onClose();
  };
  return (
    <Modal guard title={isNew ? 'Thêm khách hàng' : 'Sửa khách hàng'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body grid">
          <Field label="Tên công ty" wide><input required {...NOT_BLANK} maxLength={300} data-first value={name} onChange={e => setName(e.target.value)} /></Field>
          <Field label="Tên gọi" wide><input maxLength={300} placeholder={name.trim()} value={short} onChange={e => setShort(e.target.value)} /></Field>
          {twin && <div className="warn wide no-manager" role="alert">
            <span>Đã có khách hàng {calledOf(twin)} ({twin.projects.length} dự án).</span>
            <button type="button" onClick={join}>{isNew ? 'Chọn khách hàng này' : 'Gộp vào khách hàng này'}</button>
          </div>}
          {!!initial.id && now && !now.projects.length && <DeleteButton label="Xoá khách hàng" sure="Xoá" onDelete={() => { update(d => ({ ...d, customers: d.customers.filter(c => c.id !== initial.id) })); onClose(); }} />}
          <Clash on={clash} gone={!!initial.id && !now} />
        </div>
        <footer><button className="primary" disabled={!!twin}>Lưu</button></footer>
      </form>
    </Modal>
  );
}
