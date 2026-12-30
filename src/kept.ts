// Bộ lọc và chỗ đang xem của từng trang: giữ khi chuyển qua lại giữa các trang, tự về ban đầu khi sang ngày mới, đổi tài khoản hoặc mở lại phần mềm.
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { today } from './logic';
import { useStore } from './store';

const all = new Map<string, unknown>();
const keptKey = (user: string, day: string, name: string) => `${user}|${day}|${name}`;

/** `name` là null thì không nhớ, mở lại trang là về ban đầu. */
export function useKept<T>(name: string | null, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const { user } = useStore(), key = name && keptKey(user?.id ?? '', today(), name);
  const [value, setValue] = useState<T>(() => (key && all.has(key) ? all.get(key) as T : initial instanceof Function ? initial() : initial));
  useEffect(() => { if (key) all.set(key, value); }, [key, value]);
  return [value, setValue];
}
