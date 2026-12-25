export type Dept = 'KT' | 'KD';
/** 'duyet' là đã giao bản cứng, còn chờ thẩm định hoặc nghiệm thu. */
export type Stage = 'sap' | 'lam' | 'viet' | 'duyet' | 'tamdung' | 'xong';
/** 'auto' là để phần mềm tự suy ra giai đoạn từ mốc và lịch. */
export type Status = 'auto' | Stage;
export type Kind = 'khaosat' | 'hientruong' | 'nghi' | 'trong' | 'dichuyen' | 'baocao' | 'dihoc';
/** Thứ 7 dùng CT, VP1, VP2. Các ngày khác dùng CT, VP (văn phòng) và NP (nghỉ phép). */
export type Place = 'CT' | 'VP1' | 'VP2' | 'VP' | 'NP';
export type Shift = 'S' | 'C';

export interface Person { id: string; name: string; short: string; dept: Dept; active: boolean }

/** Một mục số liệu xin khách hàng. `khong` là không áp dụng cho dự án này. */
export interface DataItem { name: string; state: 'thieu' | 'co' | 'khong' }
/** Có `from` là một khoảng thời gian từ `from` đến `plan`, không có là một ngày.
    `product` là mốc riêng của một sản phẩm bàn giao, không có là mốc chung của dự án.
    `key` của mốc chuẩn là loại mốc trong STANDARD (logic.ts), mốc của sản phẩm thêm "@" và id sản phẩm cho khỏi trùng. */
export interface Milestone { key: string; name: string; product?: string; from?: string; plan: string; done: string }
/** Một sản phẩm bàn giao có hạn và số quyển riêng. */
export interface Product { id: string; name: string; deadline: string; copies: number }

/** Ngày là chuỗi YYYY-MM-DD, chuỗi rỗng nghĩa là chưa có. */
export interface Project {
  id: string; code: string; company: string; type: string; status: Status;
  tech: string; sales: string; signed: string; deadline: string;
  milestones: Milestone[];
  /** Rỗng nghĩa là dự án chỉ có một sản phẩm, dùng `type`, `deadline` và `copies` của dự án. */
  products: Product[];
  /** Người hỗ trợ xem được dự án, không sửa được. */
  helpers: string[];
  industry: string; address: string; contact: string; phone: string;
  /** Lần làm KTNL/KKKNK gần nhất: năm và công ty đã làm, hoặc đây là lần đầu. */
  auditYear: string; auditBy: string; firstAudit: boolean;
  /** Số quyển báo cáo cần in. */
  copies: number;
  /** Dự án đang phải chờ ai, từ ngày nào. */
  waiting: '' | 'khach' | 'coquan'; waitingSince: string;
  /** Rỗng là chưa lập danh sách. */
  data: DataItem[];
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
/** Cài đặt của công ty, nhiều nhất một dòng. `max` bằng 0 là không giới hạn. Công tính cho một ngày, riêng thứ 7 tính cho một ca. */
export interface Settings {
  id: string; tech: string; sales: string; max: number;
  steps: { key: string; name: string; range: boolean }[];
  office: number; trip: number; satOffice: number; satTrip: number;
  /** Có hỏi số quyển báo cáo không. */
  copies: boolean;
  /** Tên mục "lần làm trước" của khách hàng, rỗng là không dùng. */
  audit: string;
}
export interface Db {
  version: 2; people: Person[]; projects: Project[]; assignments: Assignment[]; duties: Duty[]; groups: Group[]; settings: Settings[];
}
export interface Conflict { person: string; date: string; reason: 'work' | 'duty' | 'shift' }
