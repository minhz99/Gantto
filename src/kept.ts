// Bộ lọc và chỗ đang xem của từng trang: giữ khi chuyển qua lại giữa các trang, tự về ban đầu khi sang ngày mới, đổi tài khoản hoặc mở lại phần mềm.
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { today } from './logic';
import { useStore } from './store';

const all = new Map<string, unknown>();
export const keptKey = (user: string, day: string, name: string) => `${user}|${day}|${name}`;

export function useKept<T>(name: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const { user } = useStore(), key = keptKey(user?.id ?? '', today(), name);
  const [value, setValue] = useState<T>(() => (all.has(key) ? all.get(key) as T : initial instanceof Function ? initial() : initial));
  useEffect(() => { all.set(key, value); }, [key, value]);
  return [value, setValue];
}
