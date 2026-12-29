export type Dept = 'KT' | 'KD';
/** 'duyet' là đã giao bản cứng, còn chờ thẩm định hoặc nghiệm thu. */
export type Stage = 'sap' | 'lam' | 'viet' | 'duyet' | 'tamdung' | 'xong';
/** 'auto' là để phần mềm tự suy ra giai đoạn từ mốc và lịch. */
export type Status = 'auto' | Stage;
export type Kind = 'khaosat' | 'hientruong' | 'nghi' | 'trong' | 'dichuyen' | 'baocao' | 'dihoc';
/** Loại chấm công thuộc nhóm nào: làm việc, đi công tác, nghỉ. Mọi quy tắc tính theo nhóm, không theo tên. */
export type Base = 'lam' | 'di' | 'nghi';
/** Một loại chấm công, công ty tự đặt. `day` là công của một ngày thường, `sat` là công của một buổi thứ 7. `off` là không cho chấm thêm, công đã chấm vẫn giữ. */
export interface Mark { key: string; name: string; short: string; base: Base; day: number; sat: number; off?: boolean }
export type Shift = 'S' | 'C';

export interface Person { id: string; name: string; short: string; dept: Dept; active: boolean; /** `key` của bộ phận trong Settings.rules.teams, rỗng là bộ phận có sẵn theo `dept`. */ team?: string }

/** Một mục số liệu xin khách hàng. `khong` là không áp dụng cho dự án này. */
export interface DataItem { name: string; state: 'thieu' | 'co' | 'khong' }
/** Có `from` là một khoảng thời gian từ `from` đến `plan`, không có là một ngày.
    `product` là mốc riêng của một sản phẩm bàn giao, không có là mốc chung của dự án.
    `key` của mốc chuẩn là loại mốc trong STANDARD (logic.ts), mốc của sản phẩm thêm "@" và id sản phẩm cho khỏi trùng. */
/** `color` và `tint` là màu riêng của mốc trong dự án này, như của Work. Không có thì theo loại mốc. */
export interface Milestone { key: string; name: string; product?: string; from?: string; plan: string; done: string; color?: number; tint?: number }
/** Một sản phẩm bàn giao có hạn và số quyển riêng. */
export interface Product { id: string; name: string; deadline: string; copies: number }

/** Khách hàng. `short` là tên gọi, rỗng thì dùng luôn tên công ty. Dự án thuộc khách hàng có tên gọi trùng với `company` của dự án, xem customers.ts. */
export interface Customer { id: string; name: string; short: string }

/** Ngày là chuỗi YYYY-MM-DD, chuỗi rỗng nghĩa là chưa có. */
export interface Project {
  id: string; code: string;
  /** Tên gọi của khách hàng. */
  company: string;
  /** Tên các loại hình trong Settings.types, nối bằng " + ". Dự án cũ có thể là chữ gõ tay. */
  type: string; status: Status;
  tech: string; sales: string; signed: string; deadline: string;
  milestones: Milestone[];
  /** Rỗng nghĩa là dự án chỉ có một sản phẩm, dùng `type`, `deadline` và `copies` của dự án. */
  products: Product[];
  /** Người hỗ trợ xem được dự án, không sửa được. */
  helpers: string[];
  /** Giai đoạn công ty tự thêm (`key` trong Settings.rules.phases). Chỉ có nghĩa khi `status` là 'lam', để máy bản cũ coi là đang làm. */
  phase: string;
  /** Những người phụ trách theo từng vai trò, rỗng là dự án theo cách cũ. Đọc bằng unitRows trong units.ts. */
  units: Unit[];
  industry: string; address: string; contact: string; phone: string;
  /** Từ đây đến `copies` không còn hiện trên giao diện, đã chép sang `extra`. */
  auditYear: string; auditBy: string; firstAudit: boolean;
  copies: number;
  /** Dự án đang phải chờ ai (`key` trong waitsOf của settings.ts), từ ngày nào. */
  waiting: string; waitingSince: string;
  /** Rỗng là chưa lập danh sách. */
  data: DataItem[];
  note: string;
  /** Thông tin thêm công ty tự đặt: `key` của mục trong Settings.fields và giá trị. Mục đã bỏ vẫn giữ giá trị. */
  extra: Record<string, string>;
  /** Không còn hiện trên giao diện, giữ lại để không mất dữ liệu đã nhập. Cả `code` ở trên cũng vậy. */
  toe: number; proposed: string; applied: string;
  /** Mọi nhân viên xem được. Sai thì chỉ người phụ trách, người hỗ trợ, người có trong lịch và `viewers` (id trong Nhân sự). */
  shared: boolean; viewers: string[];
  /** Quyền riêng của dự án: `key` của vai trò và những việc vai trò đó được làm. Vai trò không có ở đây thì theo quyền chung của công ty. */
  rights: Record<string, Right[]>;
}
/** Một vai trò phụ trách dự án: `key` trong Settings.rules.roles hoặc `key` của bộ phận, số người cần, và những người ngoài `tech`, `sales`. */
export interface Unit { key: string; n: number; people: string[] }
/** Phần của dự án mà ai cũng thấy trên trang Điều phối: tên, người đi và mốc khảo sát. */
export interface Site { id: string; company: string; tech: string; /** Dự án bị hạn chế người xem thì không có. */ sales?: string; helpers: string[]; /** Không có bộ phận kinh doanh. Database chưa nâng cấp thì không có mục này. */ units?: Unit[]; status?: Status; milestones: Pick<Milestone, 'key' | 'from' | 'plan' | 'done'>[] }
/** Một người làm một việc trong một ngày. */
export interface Assignment {
  id: string; person: string; date: string; kind: Kind; project: string;
  /** Việc công ty tự đặt: `key` trong Settings.works. `kind` khi đó là việc có sẵn gần nhất, để máy bản cũ vẫn hiểu. */
  work?: string;
  /** Ba trường dưới chỉ có ở ô suy ra từ mốc hoặc chuyến đi, không lưu: loại chấm công, mốc của dự án (xem boundTo), tên việc. */
  mark?: string; step?: string; label?: string;
}
/** Một chuyến đi của cả nhóm: khảo sát của một dự án, hoặc sự kiện không thuộc dự án nào. Chưa chốt ngày thì `from`, `to` rỗng và `month` là tháng dự kiến (YYYY-MM). */
export interface Trip {
  id: string; project: string;
  /** Chuyến này chính là mốc khảo sát của dự án: ngày lấy theo mốc, sửa ở đâu cũng đổi cả hai. */
  survey: boolean;
  /** Như `survey` cho các mốc khác: `key` của mốc trong dự án, rỗng là không gắn. */
  step: string;
  title: string; place: string; from: string; to: string; month: string;
  /** Kế hoạch chính thức. Sai là dự kiến. */
  firm: boolean;
  people: Crew[];
  /** `key` của các loại việc trong Settings.works. */
  works: string[];
  /** Thiết bị mang theo, không bắt buộc. */
  gear: Gear[];
}
interface Crew { person: string; role: string }
/** Một loại thiết bị mang theo chuyến đi, `count` từ 1 đến 999. */
export interface Gear { name: string; count: number }
/** Loại việc của chuyến đi, công ty tự đặt. `color` là số màu từ 1 đến 6, `tint` là màu chọn trong bảng màu, xem hueOf trong settings.ts. */
export interface Work { key: string; name: string; color: number; tint?: number; /** Loại chấm công của ngày đi, không có là công tác. */ mark?: string; /** Dùng ở đâu, không có là chỉ cho chuyến đi. Việc có sẵn trong lịch theo ngày thì theo Settings.jobs. */ use?: Use }
/** Rỗng là đã xoá, chỉ giữ tên cho lịch cũ. */
export type Use = 'ca-hai' | 'chuyen' | 'ngay' | '';
/** Việc xếp theo ngày: tên và loại chấm công do công ty đặt lại. `off` là không cho xếp thêm. */
export interface Job { key: Kind; name: string; mark?: string; off?: boolean }
/** Một buổi công của một người: sáng hoặc chiều. */
export interface Duty { id: string; person: string; date: string; /** `key` của loại chấm công trong Settings.marks. */ place: string; shift: Shift }
/** Nhóm người đặt sẵn, để chọn nhanh ai được xem dự án. Sửa nhóm không đổi những dự án đã chọn. */
export interface Group { id: string; name: string; members: string[] }
/** Cài đặt của công ty, nhiều nhất một dòng. `max` bằng 0 là không giới hạn. Công tính cho một ngày, riêng thứ 7 tính cho một buổi. */
/** Một mục thông tin thêm: chữ, số, ngày, hoặc có/không ('1' là có). */
export interface OwnField { key: string; name: string; kind: 'chu' | 'so' | 'ngay' | 'co'; /** Có thì là danh sách chọn, `kind` là 'chu'. */ options?: string[]; /** Không hiện ở dự án chưa ghi mục này. */ off?: boolean }
/** Loại mốc. `mark` là loại chấm công của những ngày thuộc mốc, rỗng là mốc chỉ để theo dõi, không lên lịch. Không có thì xem markOfStep. `color` như của Work. */
export interface StepType { key: string; name: string; range: boolean; mark?: string; color?: number; tint?: number;
  /** Chỉ có sẵn ở dự án mới thuộc các loại hình này (`key` trong Settings.types), không có là mọi dự án. */
  types?: string[];
  /** Xong mốc này thì dự án sang giai đoạn này. */
  stage?: Stage;
  /** Như `stage` với giai đoạn công ty tự thêm, `stage` khi đó là 'lam'. */
  phase?: string;
  /** Những vai trò lo mốc này, rỗng là mọi vai trò, không có thì xem stepUnits. */
  units?: string[];
  /** Những vai trò có lịch vào các ngày của mốc, không có thì xem usualGoers. */
  who?: string[];
  /** Không có sẵn ở dự án mới nữa, dự án cũ vẫn giữ. */
  off?: boolean;
}
/** Loại hình dự án. Dự án ghi tên chứ không ghi `key`, `key` để biết khi nào đổi tên. `off` là không cho chọn thêm. */
export interface ProjectType { key: string; name: string; off?: boolean }
export interface Holiday { key: string; name: string; from: string; to: string; /** Năm nào cũng nghỉ đúng ngày đó. */ yearly: boolean; /** Năm nào cũng nghỉ, theo ngày âm lịch của `from`. Máy bản cũ coi là nghỉ một lần. */ lunar?: boolean }
/** Bộ phận. `base` là nhóm để máy bản cũ vẫn hiểu, xem baseOf trong units.ts. */
export interface Team { key: string; name: string; base: Dept }
export interface Wait { key: string; name: string; off?: boolean }
/** Phần của dự án mà công ty có thể không dùng. */
export type Part = 'banhang' | 'hotro' | 'sanpham' | 'cho' | 'solieu' | 'lienhe';
/** Vai trò trong dự án. `key` 'helpers' là người hỗ trợ, `key` trùng với bộ phận là vai trò phụ trách của bộ phận đó. */
export interface Role {
  key: string;
  /** Không có thì xem roleName. */
  name?: string;
  /** Người của bộ phận nào, rỗng là mọi bộ phận, không có thì theo `key`. */
  unit?: string;
  /** Số người ở dự án mới. */
  n: number;
  /** Những việc được làm với dự án, không có thì xem usualCan. Database chặn theo mục này, xem 20261227110000_bo_phan_phu_trach.sql. */
  can?: Right[];
  /** Không coi dự án là của mình, nên không được nhắc việc. */
  quiet?: boolean;
  off?: boolean;
}
/** Một việc được làm với dự án, xem RIGHTS trong settings.ts. */
export type Right = 'thongtin' | 'moc' | 'xong' | 'han' | 'khach' | 'hotro' | 'hoso';
/** Việc nhân viên tự làm: chấm công của mình. */
export type StaffJob = 'cong';
/** 'ngay': công cũ hơn `n` ngày thì khoá. 'thang': từ ngày `n` hằng tháng thì khoá công các tháng trước. */
export interface DutyLock { by: 'ngay' | 'thang'; n: number }
/** Ngày thường, ngày đi công tác, ngày nghỉ cuối tuần hoặc lễ, và đi công tác vào ngày nghỉ đó. */
export type AutoCase = 'thuong' | 'di' | 'le' | 'dile';
/** Mỗi trường hợp ghi loại chấm công nào, không có là không chấm, xem BY_WORK trong settings.ts. */
export type AutoMarks = Partial<Record<AutoCase, string>>;
/** Tự chấm công từ ngày `from`: `plan` là theo lịch, `open` là khi người đó mở máy, xem autoFill trong attendance.ts. */
export interface AutoDuty { from: string; plan?: AutoMarks; open?: AutoMarks }
export type OwnTab = 'cham-cong' | 'ho-so';
/** Quy tắc riêng của công ty. Mục nào không có thì theo mặc định, nên thêm mục mới không phải đổi database. */
export interface Rules {
  /** Các ngày làm việc trong tuần, 0 là Chủ nhật. */
  week?: number[];
  /** Không có thì dùng HOLIDAYS, rỗng là không nghỉ lễ nào. */
  holidays?: Holiday[];
  /** Nhân viên xem được chấm công của nhau, không có là mỗi người chỉ xem của mình. Database đọc mục này, xem private.sees_duties trong supabase/migrations. */
  openDuties?: boolean;
  stages?: Partial<Record<Stage, { name?: string; off?: boolean }>>;
  /** Các giai đoạn công ty thêm, ngoài những giai đoạn có sẵn. */
  phases?: Wait[];
  /** Thứ tự các giai đoạn, không có thì xem allStages. */
  stageOrder?: string[];
  waits?: Wait[];
  /** Báo sắp đến hạn trước bao nhiêu ngày. */
  near?: number;
  /** Danh sách chuyến hiện các chuyến đã đi trong bao nhiêu ngày gần đây. */
  recent?: number;
  /** Các bộ phận công ty thêm, ngoài hai bộ phận có sẵn mang tên `tech` và `sales`. */
  teams?: Team[];
  /** Bộ phận có sẵn đã xoá. */
  gone?: Dept[];
  /** Không có thì xem usualRoles. */
  roles?: Role[];
  hide?: Part[];
  /** Những việc nhân viên không được tự làm. Database chặn theo `deny` và `lock`, xem private.staff_duties trong supabase/migrations. */
  deny?: StaffJob[];
  /** Khoá công cũ với nhân viên, không có là không khoá. */
  lock?: DutyLock;
  /** Không có là không tự chấm công. */
  auto?: AutoDuty;
  /** Những thẻ công ty không dùng. */
  tabsOff?: OwnTab[];
  /** Dự án mới chỉ người liên quan xem được, không có là mọi nhân viên đều xem được. */
  closed?: boolean;
}
export interface Settings {
  id: string; tech: string; sales: string; max: number;
  steps: StepType[];
  office: number; trip: number; satOffice: number; satTrip: number;
  /** Thông tin thêm của dự án, người dùng tự đặt. */
  fields: OwnField[];
  /** Loại việc của chuyến đi. Rỗng là dùng bộ có sẵn, xem worksOf. */
  works: Work[];
  /** Loại chấm công. Rỗng là bộ cũ tính theo bốn mức ở trên, xem marksOf. */
  marks: Mark[];
  /** Rỗng là dùng bộ có sẵn, xem jobsOf. */
  jobs: Job[];
  types: ProjectType[];
  rules: Rules;
  /** `copies` và `audit` đã thay bằng `fields`, giữ lại cho dữ liệu cũ. */
  copies: boolean;
  audit: string;
}
export interface Db {
  version: 2; people: Person[]; projects: Project[]; assignments: Assignment[]; duties: Duty[]; trips: Trip[]; groups: Group[]; settings: Settings[]; customers: Customer[];
}
export interface Conflict { person: string; date: string; reason: 'work' | 'duty' | 'shift'; /** Những việc vướng nhau, rỗng khi vướng vì chấm công. */ works: Assignment[] }
