// Những phần của ứng dụng mà bộ thử điều khiển. Được dựng bằng đúng cấu hình của bản phát hành rồi chạy trong một môi trường riêng cho mỗi máy, xem player.ts.
import { setMarks } from '../src/attendance';
import { openBackup } from '../src/backup';
import { blend } from '../src/changes';
import { sealNow } from '../src/folder';
import * as logic from '../src/logic';
import { autoDuties, backend, connect, dismiss, logout, newId, replaceAll, undo, update, useStore } from '../src/store';
import { moveTrip, saveTrip } from '../src/trips';
import { setLead } from '../src/units';
import { newKey } from '../src/vault';

export type App = typeof app;
const app = { autoDuties, backend, blend, connect, dismiss, logic, logout, moveTrip, newId, newKey, openBackup, replaceAll, saveTrip, sealNow, setLead, setMarks, undo, update, useStore };
export default app;
