export type Dept = 'KT' | 'KD';
export type Stage = 'sap' | 'lam' | 'viet' | 'tamdung' | 'xong';
/** 'auto' là để phần mềm tự suy ra giai đoạn từ mốc và lịch. */
export type Status = 'auto' | Stage;
export type Kind = 'khaosat' | 'hientruong' | 'nghi' | 'trong' | 'dichuyen' | 'baocao' | 'dihoc';
/** Thứ 7 dùng CT, VP1, VP2. Các ngày khác dùng CT, VP (văn phòng) và NP (nghỉ phép). */
export type Place = 'CT' | 'VP1' | 'VP2' | 'VP' | 'NP';
export type Shift = 'S' | 'C';

export interface Person { id: string; name: string; short: string; dept: Dept; active: boolean }

/** Mốc giữa ngày ký và thời hạn. `khaosat`, `mem`, `cung` là ba mốc có sẵn, còn lại do người dùng thêm.
    Có `from` là một khoảng thời gian từ `from` đến `plan`, không có là một ngày. */
export interface Milestone { key: string; name: string; from?: string; plan: string; done: string }

/** Ngày là chuỗi YYYY-MM-DD, chuỗi rỗng nghĩa là chưa có. */
export interface Project {
  id: string; code: string; company: string; type: string; status: Status;
  tech: string; sales: string; signed: string; deadline: string;
  milestones: Milestone[];
  /** Người hỗ trợ xem được dự án, không sửa được. */
  helpers: string[];
  industry: string; address: string; contact: string; phone: string;
  /** Lần làm KTNL/KKKNK gần nhất: năm và công ty đã làm, hoặc đây là lần đầu. */
  auditYear: string; auditBy: string; firstAudit: boolean;
  /** Số quyển báo cáo cần in. */
  copies: number;
  note: string;
  /** Không còn hiện trên giao diện, giữ lại để không mất dữ liệu đã nhập. Cả `code` ở trên cũng vậy. */
  toe: number; proposed: string; applied: string;
  /** Mọi nhân viên xem được. Sai thì chỉ người phụ trách, người hỗ trợ, người có trong lịch và `viewers` (id trong Nhân sự). */
  shared: boolean; viewers: string[];
}
/** Một người làm một việc trong một ngày. */
export interface Assignment { id: string; person: string; date: string; kind: Kind; project: string }
/** Một buổi công của một người: trực thứ 7 hoặc chấm công ngày khác. */
export interface Duty { id: string; person: string; date: string; place: Place; shift: Shift }
/** Nhóm người đặt sẵn, để chọn nhanh ai được xem dự án. Sửa nhóm không đổi những dự án đã chọn. */
export interface Group { id: string; name: string; members: string[] }
export interface Db {
  version: 2; people: Person[]; projects: Project[]; assignments: Assignment[]; duties: Duty[]; groups: Group[];
}
export interface Conflict { person: string; date: string; reason: 'work' | 'duty' | 'shift' }
