// Bản nháp của trang Cài đặt công ty: chuyển sang trang khác rồi quay lại vẫn còn, tới khi lưu, bỏ, hoặc đóng phần mềm.
import { useSyncExternalStore } from 'react';
import { carry, same } from './changes';
import { refusedHeard } from './store';
import type { Settings } from './types';

/** `base` là cài đặt đang chạy lúc sửa, để biết đã sửa những chỗ nào khi nơi khác vừa lưu bản mới. */
interface Draft { user: string; base: Settings; value: Settings }
let draft: Draft | null = null;
/** Lần lưu gần nhất, `as` là dòng đã gửi. Máy chủ không nhận thì phần đó thành bản nháp lại. */
let sent: Draft & { as: Settings } | null = null;
const listeners = new Set<() => void>();
const put = (next: Draft | null) => { if (next === draft) return; draft = next; for (const f of listeners) f(); };

export const draftFor = (user: string, now: Settings) => (draft?.user === user ? carry(now, draft.base, draft.value) : { value: now, clash: false });
export const keepDraft = (next: Draft | null) => put(next);
export function sendDraft(next: Draft, as: Settings) { sent = { ...next, as }; put(null); }
refusedHeard.add(batch => {
  if (!sent || !batch.some(c => c.table === 'settings' && same(c.after, sent!.as))) return;
  // Lưu xong mà gõ tiếp thì phần gõ tiếp nằm ở bản nháp, dựa trên bản vừa gửi.
  put({ user: sent.user, base: sent.base, value: draft?.user === sent.user ? draft.value : sent.value });
  sent = null;
});
export const hasDraft = () => !!draft;
export const useDraft = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, hasDraft);
