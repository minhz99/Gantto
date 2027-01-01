// Khách hàng và các dự án đã làm với họ. Dự án ghi tên gọi của khách hàng ở `company`, nên khách hàng chưa đặt tên gọi thì không cần có dòng riêng.
import { nameKey } from './settings';
import type { Customer, Db, Project, Trip } from './types';

/** Khách hàng kèm các dự án, mới nhất ở trên. `id` rỗng là chỉ mới có tên trong dự án, chưa lưu riêng. */
export interface Client extends Customer { projects: Project[] }
export const calledOf = (c: Pick<Customer, 'name' | 'short'>) => c.short || c.name;
/** Năm của dự án, theo ngày ký rồi tới thời hạn. */
export const yearOf = (p: Pick<Project, 'signed' | 'deadline'>) => (p.signed || p.deadline).slice(0, 4);
/** Bỏ dấu, chữ hoa và dấu cách thừa để tìm. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').replace(/\s+/g, ' ').toLowerCase();

function cached<T>(make: (db: Pick<Db, 'projects' | 'customers'>) => T) {
  let was: Pick<Db, 'projects' | 'customers'> | null = null, out: T;
  return (db: Pick<Db, 'projects' | 'customers'>): T => {
    if (!was || was.projects !== db.projects || was.customers !== db.customers) { out = make(db); was = db; }
    return out;
  };
}

/** Mọi khách hàng, xếp theo tên gọi. */
export const clientsOf = cached(db => {
  const all: Client[] = db.customers.map(c => ({ ...c, projects: [] })), by = new Map<string, Client>();
  for (const c of all) if (!by.has(nameKey(calledOf(c)))) by.set(nameKey(calledOf(c)), c);
  for (const c of all) if (!by.has(nameKey(c.name))) by.set(nameKey(c.name), c); // dự án ghi tên đầy đủ, từ máy chưa cập nhật
  for (const p of db.projects) {
    const key = nameKey(p.company);
    let c = by.get(key);
    if (!c) { c = { id: '', name: p.company, short: '', projects: [] }; by.set(key, c); all.push(c); }
    c.projects.push(p);
  }
  const at = (p: Project) => p.signed || p.deadline;
  for (const c of all) c.projects.sort((a, b) => at(b).localeCompare(at(a)));
  return all.sort((a, b) => calledOf(a).localeCompare(calledOf(b), 'vi'));
});
const isSame = (a: Client, b: Client) => (a.id || b.id ? a.id === b.id : nameKey(a.name) === nameKey(b.name));
/** Bản hiện tại của khách hàng đã mở từ trước. Không có là nơi khác vừa đổi tên, gộp hoặc xoá. */
export const nowOf = (db: Db, client: Client) => clientsOf(db).find(c => isSame(c, client));
const byProject = cached(db => new Map(clientsOf(db).flatMap(c => c.projects.map((p): [string, Client] => [p.id, c]))));
export const clientOf = (db: Db, project: string) => byProject(db).get(project);
/** Khách hàng có tên này, tính cả tên gọi và tên công ty. */
export const findClient = (db: Db, name: string) => {
  const key = nameKey(name), all = clientsOf(db);
  return key ? all.find(c => nameKey(calledOf(c)) === key) ?? all.find(c => nameKey(c.name) === key) : undefined;
};

/** Loại hình và năm, để phân biệt nhiều dự án của cùng một khách hàng. */
export const kindYear = (p: Project) => [p.type, yearOf(p)].filter(Boolean).join(' ');
/** Phần ghi thêm sau tên khách hàng, chỉ có khi khách hàng đó có từ hai dự án. */
export const extraOf = (db: Db, p: Project) => ((clientOf(db, p.id)?.projects.length ?? 0) > 1 ? kindYear(p) : '');
export const labelOf = (db: Db, p: Project) => [p.company, extraOf(db, p)].filter(Boolean).join(', ');

/** Chuyến đi mang tên khách hàng thì đổi tên theo. */
export const retitle = (trips: Trip[], projects: Set<string>, from: (project: string) => string, to: string) =>
  trips.map(t => { const old = projects.has(t.project) ? from(t.project) : ''; return old && old !== to && t.title.startsWith(old) ? { ...t, title: to + t.title.slice(old.length) } : t; });

/** Đưa mọi dự án của khách hàng sang tên gọi mới. */
function carry(db: Db, client: Client, to: string): Db {
  // Trong lúc mở biểu mẫu có thể vừa có thêm dự án của khách hàng này.
  const old = new Map((nowOf(db, client) ?? client).projects.map(p => [p.id, p.company]));
  return {
    ...db,
    projects: db.projects.map(p => (old.has(p.id) && p.company !== to ? { ...p, company: to } : p)),
    trips: retitle(db.trips, new Set(old.keys()), id => old.get(id) ?? '', to),
  };
}
/** Thêm hoặc sửa tên. Đổi tên gọi thì các dự án đổi theo. */
export function saveClient(db: Db, client: Client, name: string, short: string, id: () => string): Db {
  const row: Customer = { id: client.id || id(), name, short: nameKey(short) === nameKey(name) ? '' : short };
  return { ...carry(db, client, calledOf(row)), customers: client.id ? db.customers.map(c => (c.id === client.id ? row : c)) : [...db.customers, row] };
}
/** Hai dòng cùng là một khách hàng: dự án của `client` chuyển hết sang `into`. */
export const mergeClient = (db: Db, client: Client, into: Client): Db => ({ ...carry(db, client, calledOf(into)), customers: db.customers.filter(c => !client.id || c.id !== client.id) });
/** Khách hàng khác đang dùng tên gọi hoặc tên công ty này. */
export const twinOf = (db: Db, client: Client, name: string, short: string) => clientsOf(db).find(c => !isSame(c, client)
  && [name, short].some(x => x.trim() && [c.name, c.short].some(y => y && nameKey(y) === nameKey(x))));
/** Số đầu tiên trong ô số điện thoại, dạng gọi được. Rỗng là ô không có số nào đủ dài. */
export const dialOf = (phone: string) => (phone.match(/\+?\d[\d .-]*/g) ?? []).map(x => x.replace(/[^\d+]/g, '')).find(x => x.length >= 8) ?? '';
