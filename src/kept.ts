// Bộ lọc và chỗ đang xem của từng trang: giữ khi chuyển qua lại giữa các trang, tự về ban đầu khi sang ngày mới, đổi tài khoản hoặc mở lại phần mềm.
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { today } from './logic';
import { useStore } from './store';

/** `first` là giá trị ban đầu của ngày đó. `old`: chọn từ hôm trước, trang đang mở thì còn hiện nhưng không nhớ tiếp. */
interface Kept<T> { key: string | null; value: T; first: T; old?: boolean }
const all = new Map<string, unknown>();
const keptKey = (user: string, day: string, name: string) => `${user}|${day}|${name}`;

/** `name` là null thì không nhớ, mở lại trang là về ban đầu. */
export function useKept<T>(name: string | null, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const { user } = useStore(), key = name && keptKey(user?.id ?? '', today(), name);
  const start = (): Kept<T> => { const first = initial instanceof Function ? initial() : initial; return { key, value: first, first }; };
  const [own, setOwn] = useState<Kept<T>>(() => (key && all.get(key) as Kept<T> | undefined) || start());
  let now = own;
  // Trang để mở qua đêm: chưa chọn gì thì theo ngày mới, đã chọn thì giữ tới khi rời trang.
  if (own.key !== key) { now = own.value === own.first ? start() : { ...own, key, old: true }; setOwn(now); }
  useEffect(() => { if (own.key && !own.old) all.set(own.key, own); }, [own]);
  const set = useCallback((v: SetStateAction<T>) => setOwn(o => ({ ...o, value: v instanceof Function ? v(o.value) : v, old: false })), []);
  return [now.value, set];
}
