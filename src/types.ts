export type Dept = 'KT' | 'KD';
export type Stage = 'sap' | 'lam' | 'viet' | 'tamdung' | 'xong';
/** 'auto' là để phần mềm tự suy ra giai đoạn từ mốc và lịch. */
export type Status = 'auto' | Stage;
export type Kind = 'khaosat' | 'hientruong' | 'nghi' | 'trong' | 'dichuyen' | 'baocao' | 'dihoc';
/** Thứ 7 dùng CT, VP1, VP2. Các ngày khác dùng CT, VP (văn phòng) và NP (nghỉ phép). */
export type Place = 'CT' | 'VP1' | 'VP2' | 'VP' | 'NP';
export type Shift = 'S' | 'C';

export interface Person { id: string; name: string; short: string; dept: Dept; active: boolean }

/** Mốc giữa ngày ký và thời hạn. `khaosat`, `mem`, `cung` là ba mốc có sẵn, còn lại do người dùng thêm. */
export interface Milestone { key: string; name: string; plan: string; done: string }

/** Ngày là chuỗi YYYY-MM-DD, chuỗi rỗng nghĩa là chưa có. */
export interface Project {
  id: string; code: string; company: string; type: string; status: Status;
  tech: string; sales: string; signed: string; deadline: string;
  milestones: Milestone[];
  industry: string; toe: number; address: string; contact: string;
  proposed: string; applied: string; note: string;
  /** Mọi nhân viên xem được. Sai thì chỉ người phụ trách, người có trong lịch và `viewers` (id trong Nhân sự). */
  shared: boolean; viewers: string[];
}
/** Một người làm một việc trong một ngày. */
export interface Assignment { id: string; person: string; date: string; kind: Kind; project: string }
/** Một buổi công của một người: trực thứ 7 hoặc chấm công ngày khác. */
export interface Duty { id: string; person: string; date: string; place: Place; shift: Shift }
export interface Db {
  version: 2; people: Person[]; projects: Project[]; assignments: Assignment[]; duties: Duty[];
}
export interface Conflict { person: string; date: string; reason: 'work' | 'duty' | 'shift' }
