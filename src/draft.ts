// Bản nháp của trang Cài đặt công ty: chuyển sang trang khác rồi quay lại vẫn còn, tới khi lưu, bỏ, hoặc đóng phần mềm.
import { useSyncExternalStore } from 'react';
import { carry, same } from './changes';
import { refusedHeard } from './store';
import { holidaysOf } from './settings';
import type { Settings } from './types';

/** `base` là cài đặt đang chạy lúc sửa, để biết đã sửa những chỗ nào khi nơi khác vừa lưu bản mới. */
interface Draft { user: string; base: Settings; value: Settings }
let draft: Draft | null = null;
/** Các lần lưu gần đây, cũ trước, `as` là dòng đã gửi. Máy chủ không nhận thì phần đó thành bản nháp lại. `seen` là `as` sau khi bỏ phần của những lần trước đã bị trả lại. */
let sent: (Draft & { as: Settings; seen: Settings })[] = [];
const SENT = 10;
/** Máy chủ đã trả lại phần vừa lưu bao nhiêu lần. */
let returned = 0;
const listeners = new Set<() => void>();
const put = (next: Draft | null) => { if (next === draft) return; draft = next; for (const f of listeners) f(); };

/** Công ty còn dùng ngày lễ mặc định thì bản gốc chưa ghi danh sách nào. Hai nơi cùng sửa thì cả hai đều sửa từ danh sách mặc định đó. */
const listed = (base: Settings, ...both: Settings[]): Settings => (!base.rules.holidays && both.every(x => x.rules.holidays) ? { ...base, rules: { ...base.rules, holidays: holidaysOf(base) } } : base);
export const draftFor = (user: string, now: Settings) => (draft?.user === user ? carry(now, listed(draft.base, now, draft.value), draft.value) : { value: now, clash: false });
export const keepDraft = (next: Draft | null) => put(next);
export function sendDraft(next: Draft, as: Settings) { sent = [...sent, { ...next, as, seen: as }].slice(-SENT); put(null); }
refusedHeard.add(batch => {
  for (const c of batch) {
    const i = c.table === 'settings' ? sent.findLastIndex(s => same(c.after, s.as)) : -1;
    if (i < 0) continue;
    const s = sent[i], later = sent.slice(i + 1), without = (x: Settings) => carry(s.base, s.seen, x).value;
    // Lưu xong mà gõ tiếp thì phần gõ tiếp nằm ở bản nháp, dựa trên bản vừa gửi, hoặc trên lần lưu sau nó. Bản của nơi khác về trước rồi mới gõ thì bản nháp chưa có phần vừa gửi, phải ghép vào.
    const more = draft?.user === s.user ? draft : null, on = !!more && [s, ...later].some(x => same(more.base, x.seen));
    returned++;
    put({ user: s.user, base: !more ? s.base : on ? without(more.base) : more.base, value: !more ? s.value : on ? more.value : carry(more.value, s.base, s.value).value });
    sent = later.map(x => ({ ...x, base: without(x.base), seen: without(x.seen) }));
  }
});
export const hasDraft = () => !!draft;
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useDraft = () => useSyncExternalStore(listen, hasDraft);
export const useReturned = () => useSyncExternalStore(listen, () => returned);
