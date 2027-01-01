import { useState, type FormEvent } from 'react';
import { newId, update, useStore } from '../store';
import { nameKey } from '../settings';
import type { Group } from '../types';
import { blendList } from '../changes';
import { Clash, dropRow, Field, Modal, NOT_BLANK, unlessClash } from '../ui';
import { stillHere } from '../units';
import { PeoplePicker } from './PeoplePicker';

/** Đặt sẵn các nhóm người. `picked` là những người đang chọn, để lưu nhanh thành nhóm mới. */
export function GroupsForm({ picked, onClose }: { picked: string[]; onClose: () => void }) {
  const { db } = useStore();
  const blank = (members: string[]): Group => ({ id: newId('g'), name: '', members });
  const [was] = useState(db.groups), [clash, setClash] = useState(false);
  const [list, setList] = useState<Group[]>(() => (picked.length || !db.groups.length ? [...db.groups, blank(picked)] : db.groups)), [first] = useState(list);
  /** Nhóm trống tự thêm sẵn: đã sửa chỗ khác mà không dùng tới nó thì không bắt đặt tên. */
  const spare = list !== first && first.length > db.groups.length ? first.at(-1) : undefined;
  const set = (id: string, v: Partial<Group>) => setList(list.map(g => (g.id === id ? { ...g, ...v } : g)));
  const names = list.map(g => nameKey(g.name)), twin = list.find((_, i) => names[i] && names.indexOf(names[i]) < i);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (twin) return;
    const groups = unlessClash(() => blendList(db.groups, was, list.map(g => ({ ...g, name: g.name.trim(), members: stillHere(db.people, was.find(x => x.id === g.id)?.members ?? [], g.members) })).filter(g => g.name)));
    if (!groups) return setClash(true);
    update(d => ({ ...d, groups }));
    onClose();
  };
  return (
    <Modal guard dirty={list !== first} title="Nhóm người xem" onClose={onClose}>
      <form onSubmit={save}>
        <div className="body">
          <ul className="ms">{list.map(g => (
            <li key={g.id}>
              <Field label="Tên nhóm"><input required={g !== spare} {...NOT_BLANK} value={g.name} onChange={e => set(g.id, { name: e.target.value })} /></Field>
              <PeoplePicker label="Thành viên" people={db.people.filter(p => p.active || g.members.includes(p.id))} value={g.members} onChange={members => set(g.id, { members })} />
              <button type="button" className="danger" aria-label={`Xoá nhóm ${g.name}`.trim()} onClick={() => dropRow(() => setList(list.filter(x => x !== g)))}>Xoá</button>
            </li>
          ))}</ul>
          <div><button type="button" data-add onClick={() => setList([...list, blank([])])}>Thêm nhóm</button></div>
          {twin && <p className="warn" role="alert">Đã có nhóm {twin.name.trim()}.</p>}
          <Clash on={clash} />
        </div>
        <footer><button className="primary" disabled={!!twin}>Lưu</button></footer>
      </form>
    </Modal>
  );
}
