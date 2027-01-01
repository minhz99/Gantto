// Bản nháp của trang Cài đặt công ty: chuyển sang trang khác rồi quay lại vẫn còn, tới khi lưu, bỏ, hoặc đóng phần mềm.
import { useSyncExternalStore } from 'react';
import { carry, same } from './changes';
import { refusedHeard } from './store';
import { holidaysOf } from './settings';
import type { Settings } from './types';

/** `base` là cài đặt đang chạy lúc sửa, để biết đã sửa những chỗ nào khi nơi khác vừa lưu bản mới. */
interface Draft { user: string; base: Settings; value: Settings }
let draft: Draft | null = null;
/** Lần lưu gần nhất, `as` là dòng đã gửi. Máy chủ không nhận thì phần đó thành bản nháp lại. */
let sent: Draft & { as: Settings } | null = null;
/** Máy chủ đã trả lại phần vừa lưu bao nhiêu lần. */
let returned = 0;
const listeners = new Set<() => void>();
const put = (next: Draft | null) => { if (next === draft) return; draft = next; for (const f of listeners) f(); };

/** Công ty còn dùng ngày lễ mặc định thì bản gốc chưa ghi danh sách nào. Hai nơi cùng sửa thì cả hai đều sửa từ danh sách mặc định đó. */
const listed = (base: Settings, ...both: Settings[]): Settings => (!base.rules.holidays && both.every(x => x.rules.holidays) ? { ...base, rules: { ...base.rules, holidays: holidaysOf(base) } } : base);
export const draftFor = (user: string, now: Settings) => (draft?.user === user ? carry(now, listed(draft.base, now, draft.value), draft.value) : { value: now, clash: false });
export const keepDraft = (next: Draft | null) => put(next);
export function sendDraft(next: Draft, as: Settings) { sent = { ...next, as }; put(null); }
refusedHeard.add(batch => {
  if (!sent || !batch.some(c => c.table === 'settings' && same(c.after, sent!.as))) return;
  // Lưu xong mà gõ tiếp thì phần gõ tiếp nằm ở bản nháp, dựa trên bản vừa gửi. Bản của nơi khác về trước rồi mới gõ thì bản nháp chưa có phần vừa gửi, phải ghép vào.
  const more = draft?.user === sent.user ? draft : null;
  returned++;
  put({ user: sent.user, base: sent.base, value: !more ? sent.value : same(more.base, sent.as) ? more.value : carry(more.value, sent.base, sent.value).value });
  sent = null;
});
export const hasDraft = () => !!draft;
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useDraft = () => useSyncExternalStore(listen, hasDraft);
export const useReturned = () => useSyncExternalStore(listen, () => returned);
