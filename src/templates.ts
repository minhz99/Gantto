// Bộ cài đặt mẫu theo ngành, để công ty mới khỏi đặt từng mục từ đầu.
import type { Settings, StepType } from './types';

export interface Template { key: string; name: string; value: Partial<Pick<Settings, 'steps' | 'works' | 'types' | 'rules'>> }
const day = (key: string, name: string, color: number, more: Partial<StepType> = {}): StepType => ({ key, name, color, range: false, mark: '', ...more });
const span = (key: string, name: string, color: number, more: Partial<StepType> = {}): StepType => ({ ...day(key, name, color, more), range: true });
const AWAY = { mark: 'CT' };

export const TEMPLATES: Template[] = [
  { key: 'tu-van', name: 'Tư vấn, kiểm toán', value: {
    steps: [span('khaosat', 'Khảo sát', 1, AWAY), span('viet', 'Viết báo cáo', 3), day('mem', 'Gửi báo cáo', 6), day('nghiemthu', 'Nghiệm thu', 2)],
  } },
  { key: 'thi-cong', name: 'Thi công, lắp đặt', value: {
    steps: [span('khaosat', 'Khảo sát', 1, AWAY), span('vattu', 'Chuẩn bị vật tư', 3), span('thicong', 'Thi công', 6, AWAY), day('nghiemthu', 'Nghiệm thu', 2), day('bangiao', 'Bàn giao', 5)],
    works: [{ key: 'khaosat', name: 'Khảo sát', color: 1 }, { key: 'hientruong', name: 'Thi công', color: 6 }, { key: 'baohanh', name: 'Bảo hành', color: 5, use: 'ca-hai' }],
    rules: { stages: { viet: { name: 'Hoàn thiện' } } },
  } },
  { key: 'thiet-ke', name: 'Thiết kế, phần mềm', value: {
    steps: [day('yeucau', 'Chốt yêu cầu', 1), span('thietke', 'Thiết kế', 3), span('thuchien', 'Thực hiện', 6), day('nghiemthu', 'Nghiệm thu', 2), day('bangiao', 'Bàn giao', 5)],
    works: [{ key: 'khaosat', name: 'Gặp khách hàng', color: 1 }, { key: 'hientruong', name: 'Triển khai tại chỗ', color: 2 }],
    rules: { stages: { viet: { off: true } } },
  } },
  { key: 'su-kien', name: 'Tổ chức sự kiện', value: {
    steps: [day('ytuong', 'Chốt ý tưởng', 3), span('chuanbi', 'Chuẩn bị', 1), span('tochuc', 'Tổ chức', 6, AWAY), day('nghiemthu', 'Quyết toán', 2)],
    works: [{ key: 'khaosat', name: 'Khảo sát địa điểm', color: 1 }, { key: 'hientruong', name: 'Dựng và tháo dỡ', color: 2 }, { key: 'sukien', name: 'Sự kiện', color: 3 }],
    rules: { stages: { viet: { off: true } } },
  } },
];
/** Thay mốc, loại việc và giai đoạn theo mẫu, các mục khác giữ nguyên. */
export const fromTemplate = (s: Settings, t: Template): Settings => ({ ...s, ...t.value, works: t.value.works ?? [], rules: { ...s.rules, stages: undefined, phases: undefined, stageOrder: undefined, ...t.value.rules } });
