// Nơi lưu dữ liệu. Bản mẫu lưu trong trình duyệt (localStorage).
// Khi có máy chủ chung, chỉ thay file này; giao diện vẫn gọi update/undo/replace như cũ.
import { useSyncExternalStore } from 'react';
import { today, validate } from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import type { Db } from './types';

const KEY = 'quan-ly-du-an/v1';
export interface State { db: Db; history: Db[]; persistent: boolean }

function read(): Db | null {
  try {
    const v = migrate(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    return v && !validate(v) ? (v as Db) : null;
  } catch { return null; }
}
function write(db: Db): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; }
}

function start(): State {
  const saved = read();
  const db = saved ?? makeSeed(today());
  return { db, history: [], persistent: saved ? true : write(db) };
}

let state = start();
const listeners = new Set<() => void>();
const set = (next: State) => { state = next; listeners.forEach(f => f()); };

// Hai thẻ trình duyệt cùng mở thì dùng chung dữ liệu mới nhất.
addEventListener('storage', e => {
  if (e.key !== KEY) return;
  const db = read();
  if (db) set({ ...state, db, history: [] });
});

/** Mọi thay đổi đi qua đây. `change` trả về dữ liệu mới, không sửa dữ liệu cũ. */
export function update(change: (db: Db) => Db) {
  const db = change(state.db);
  set({ db, history: [...state.history.slice(-29), state.db], persistent: write(db) });
}
export const replaceAll = (db: Db) => update(() => db);
export function undo() {
  const db = state.history.at(-1);
  if (db) set({ db, history: state.history.slice(0, -1), persistent: write(db) });
}
export const newId = (prefix: string) =>
  prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const useStore = () => useSyncExternalStore(f => {
  listeners.add(f);
  return () => { listeners.delete(f); };
}, () => state);
