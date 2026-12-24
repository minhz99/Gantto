export type Dept = 'KT' | 'KD';
export type Status = 'chuanbi' | 'hientruong' | 'baocao' | 'tamdung' | 'xong';
export type Kind = 'khaosat' | 'hientruong' | 'nghi' | 'trong' | 'dichuyen' | 'baocao' | 'dihoc';
export type Place = 'CT' | 'VP1' | 'VP2';
export type Shift = 'S' | 'C';

export interface Person { id: string; name: string; short: string; dept: Dept; active: boolean }

/** Ngày là chuỗi YYYY-MM-DD, chuỗi rỗng nghĩa là chưa có. */
export interface Project {
  id: string; code: string; company: string; type: string; status: Status;
  tech: string; sales: string; signed: string; deadline: string;
  fileDate: string; reportDate: string; printDate: string;
  industry: string; toe: number; address: string; contact: string;
  proposed: string; applied: string; note: string;
}
/** Một người làm một việc trong một ngày. */
export interface Assignment { id: string; person: string; date: string; kind: Kind; project: string }
export interface Duty { id: string; person: string; date: string; place: Place; shift: Shift }
export interface Db {
  version: 1; people: Person[]; projects: Project[]; assignments: Assignment[]; duties: Duty[];
}
export interface Conflict { person: string; date: string; reason: 'work' | 'duty' | 'shift' }
