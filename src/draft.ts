// Bản nháp của trang Cài đặt công ty: chuyển sang trang khác rồi quay lại vẫn còn, tới khi lưu, bỏ, hoặc đóng phần mềm.
import { useSyncExternalStore } from 'react';
import type { Settings } from './types';

/** `of` là tài khoản và cài đặt đang chạy lúc bắt đầu sửa. Một trong hai đổi thì bản nháp không còn dùng được. */
let draft: { of: string; value: Settings } | null = null;
const listeners = new Set<() => void>();

export const draftFor = (of: string) => (draft?.of === of ? draft.value : null);
export function keepDraft(of: string, value: Settings | null) {
  if (!value && !draft) return;
  draft = value && { of, value };
  for (const f of listeners) f();
}
export const hasDraft = () => !!draft;
export const useDraft = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, hasDraft);
