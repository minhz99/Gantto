// Màu của mốc trên các biểu đồ tiến độ, để một mốc ở trang nào cũng cùng màu.
import { kindOf } from './logic';
import { hueOf, STEP_COLOR } from './settings';
import type { Settings } from './types';

// Mỗi loại mốc chính một màu cố định, phần sau khi in báo cáo chung một màu, còn lại là mốc khác.
const FIXED: Record<string, string> = { khaosat: 'khaosat', mem: 'mem', cung: 'cung', nop: 'duyet', thamdinh: 'duyet', nghiemthu: 'duyet' };
/** Phần đuôi của lớp màu `c-...` trong gantt.css. */
export const stepHue = (set: Settings) => (s: { key: string }) => {
  const kind = kindOf(s), own = set.steps.find(x => x.key === kind), color = own && hueOf(own);
  return color && color !== STEP_COLOR[kind] ? `n${color}` : FIXED[kind] ?? 'khac';
};
