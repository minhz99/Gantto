// Phần mềm hay được để mở qua đêm, trên máy tính lẫn trên điện thoại. Sang ngày mới thì phải vẽ lại, nếu không "hôm nay" trên màn hình vẫn là hôm qua.
import { useSyncExternalStore } from 'react';
import { today } from './logic';

const MINUTE = 60_000;
/** Gọi `look` đều đặn, và ngay khi trang hiện lại: máy ngủ thì hẹn giờ đứng yên. */
export function watchDay(look: () => void): () => void {
  const timer = setInterval(look, MINUTE);
  document.addEventListener('visibilitychange', look);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); };
}
/** Hôm nay. Chỗ nào gọi thì chỗ đó và mọi phần bên trong được vẽ lại khi sang ngày mới. */
export const useToday = () => useSyncExternalStore(watchDay, () => today());
