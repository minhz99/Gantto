// Bản sao lưu đọc được: một file .zip gồm dữ liệu đầy đủ (du-lieu.json), một file Excel nhiều trang và mỗi bảng một file CSV.
// Không cần Gantto vẫn mở được bằng Excel, LibreOffice hay bất kỳ phần mềm nào đọc JSON hoặc CSV. Gantto khôi phục từ du-lieu.json.
import { ROLES } from './access';
import { punched } from './attendance';
import { DATA, packed, type Staff } from './backup';
import { zip, type Entry } from './plainzip';
import { marksOf, roleName, roleOr, setStage, settingsOf, stageName, teamsOf, waitsOf, workName, worksOf, unitLabel } from './settings';
import { tripAt } from './logic';
import { leadsIn } from './units';
import type { Db } from './types';

type Cell = string | number;
interface Sheet { name: string; file: string; about: string; head: string[]; rows: Cell[][] }

const BOOK = 'du-lieu.xlsx', README = 'DOC-TRUOC.txt';
export const readableName = (day: string) => `sao-luu-doc-duoc-${day}.zip`;

const yes = (b: boolean) => (b ? 'Có' : 'Không');
const SHIFT = { S: 'Sáng', C: 'Chiều' } as const;
const DATA_STATE = { thieu: 'Thiếu', co: 'Có', khong: 'Không áp dụng' } as const;

/** Các bảng, cột Mã dùng để nối bảng này với bảng khác. */
export function sheetsOf(db: Db, staff: Staff[]): Sheet[] {
  const s = settingsOf(db), person = new Map(db.people.map(p => [p.id, p.name])), project = new Map(db.projects.map(p => [p.id, p.company]));
  const who = (id: string) => person.get(id) ?? id, of = (id: string) => (id ? project.get(id) ?? id : '');
  const team = new Map(teamsOf(s).map(t => [t.key, t.name])), wait = new Map(waitsOf(s).map(w => [w.key, w.name]));
  const mark = new Map(marksOf(s).map(m => [m.key, m])), work = new Map(worksOf(s).map(w => [w.key, w.name]));
  const fields = s.fields ?? [], trips = db.trips.map(t => tripAt(t, db.projects)); // chuyến gắn với mốc thì đi theo ngày của mốc
  const extra = (kind: string, v: string) => (kind === 'co' ? (v === '1' ? 'Có' : v ? 'Không' : '') : v);
  return [
    { name: 'Nhân sự', file: 'nhan-su.csv', about: 'Mỗi dòng một người.', head: ['Mã', 'Họ tên', 'Viết tắt', 'Bộ phận', 'Đang làm'],
      rows: db.people.map(p => [p.id, p.name, p.short, team.get(p.team ?? '') ?? unitLabel(s, p.dept), yes(p.active)]) },
    { name: 'Dự án', file: 'du-an.csv', about: 'Mỗi dòng một dự án. Mốc, sản phẩm và số liệu cần xin nằm ở các bảng riêng, nối bằng Mã dự án.',
      head: ['Mã', 'Khách hàng', 'Loại hình', 'Giai đoạn', roleOr(s, 'KT', 'Phụ trách kỹ thuật'), roleOr(s, 'KD', 'Phụ trách kinh doanh'), roleName(s, 'helpers'), 'Ngày ký', 'Hạn hoàn thành', 'Ngành', 'Địa chỉ', 'Người liên hệ', 'Điện thoại', 'Đang chờ', 'Chờ từ ngày', 'Mọi người xem được', 'Ghi chú', ...fields.map(f => f.name)],
      rows: db.projects.map(p => [p.id, p.company, p.type, p.status === 'auto' ? 'Tự động' : stageName(s, setStage(s, p)), leadsIn(s, p, 'KT').map(who).join(', '), leadsIn(s, p, 'KD').map(who).join(', '), p.helpers.map(who).join(', '),
        p.signed, p.deadline, p.industry, p.address, p.contact, p.phone, p.waiting ? wait.get(p.waiting) ?? p.waiting : '', p.waitingSince, yes(p.shared), p.note,
        ...fields.map(f => extra(f.kind, p.extra?.[f.key] ?? ''))]) },
    { name: 'Mốc dự án', file: 'moc-du-an.csv', about: 'Mỗi dòng một mốc của một dự án. Có Từ ngày là một khoảng, không có là một ngày.',
      head: ['Mã dự án', 'Khách hàng', 'Mốc', 'Sản phẩm', 'Từ ngày', 'Kế hoạch', 'Hoàn thành'],
      rows: db.projects.flatMap(p => p.milestones.map(m => [p.id, p.company, m.name, p.products.find(x => x.id === m.product)?.name ?? '', m.from ?? '', m.plan, m.done])) },
    { name: 'Sản phẩm', file: 'san-pham.csv', about: 'Sản phẩm bàn giao của dự án có nhiều sản phẩm.', head: ['Mã dự án', 'Khách hàng', 'Sản phẩm', 'Hạn', 'Số quyển'],
      rows: db.projects.flatMap(p => p.products.map(x => [p.id, p.company, x.name, x.deadline, x.copies])) },
    { name: 'Số liệu cần xin', file: 'so-lieu.csv', about: 'Số liệu xin khách hàng của từng dự án.', head: ['Mã dự án', 'Khách hàng', 'Mục', 'Tình trạng'],
      rows: db.projects.flatMap(p => p.data.map(d => [p.id, p.company, d.name, DATA_STATE[d.state] ?? d.state])) },
    { name: 'Chuyến công tác', file: 'chuyen-cong-tac.csv', about: 'Mỗi dòng một chuyến. Chưa có ngày thì có Tháng dự kiến. Người đi và thiết bị có thêm bảng riêng, nối bằng Mã chuyến.',
      head: ['Mã', 'Tên chuyến', 'Mã dự án', 'Khách hàng', 'Nơi đến', 'Từ ngày', 'Đến ngày', 'Tháng dự kiến', 'Chính thức', 'Loại việc', 'Người đi', 'Thiết bị'],
      rows: trips.map(t => [t.id, t.title, t.project, of(t.project), t.place, t.from, t.to, t.month, yes(t.firm), t.works.map(k => work.get(k) ?? k).join(', '),
        t.people.map(c => who(c.person)).join(', '), (t.gear ?? []).map(g => `${g.name} (${g.count})`).join(', ')]) },
    { name: 'Người đi', file: 'nguoi-di.csv', about: 'Người trong từng chuyến công tác.', head: ['Mã chuyến', 'Tên chuyến', 'Mã người', 'Họ tên', 'Vai trò'],
      rows: db.trips.flatMap(t => t.people.map(c => [t.id, t.title, c.person, who(c.person), c.role])) },
    { name: 'Thiết bị', file: 'thiet-bi.csv', about: 'Thiết bị mang theo từng chuyến công tác.', head: ['Mã chuyến', 'Tên chuyến', 'Từ ngày', 'Đến ngày', 'Thiết bị', 'Số lượng'],
      rows: trips.flatMap(t => (t.gear ?? []).map(g => [t.id, t.title, t.from, t.to, g.name, g.count])) },
    { name: 'Lịch theo ngày', file: 'lich-theo-ngay.csv', about: 'Việc xếp cho từng người theo ngày, ngoài chuyến công tác.', head: ['Mã', 'Ngày', 'Mã người', 'Họ tên', 'Việc', 'Mã dự án', 'Khách hàng'],
      rows: db.assignments.map(a => [a.id, a.date, a.person, who(a.person), workName(s, a), a.project, of(a.project)]) },
    { name: 'Chấm công', file: 'cham-cong.csv', about: 'Mỗi dòng một buổi công của một người. Công của từng loại ở bảng Loại chấm công.',
      head: ['Mã', 'Ngày', 'Buổi', 'Mã người', 'Họ tên', 'Loại chấm công', 'Ký hiệu'],
      rows: punched(db.duties).map(d => [d.id, d.date, SHIFT[d.shift] ?? d.shift, d.person, who(d.person), mark.get(d.place)?.name ?? d.place, mark.get(d.place)?.short ?? '']) },
    { name: 'Loại chấm công', file: 'loai-cham-cong.csv', about: 'Công của một ngày thường và của một buổi thứ 7.', head: ['Mã', 'Tên', 'Ký hiệu', 'Nhóm', 'Công ngày thường', 'Công buổi thứ 7'],
      rows: marksOf(s).map(m => [m.key, m.name, m.short, { lam: 'Làm việc', di: 'Công tác', nghi: 'Nghỉ' }[m.base], m.day, m.sat]) },
    { name: 'Khách hàng', file: 'khach-hang.csv', about: 'Dự án thuộc khách hàng có Tên gọi, hoặc Tên công ty nếu không có tên gọi, trùng với cột Khách hàng của dự án.',
      head: ['Mã', 'Tên công ty', 'Tên gọi'], rows: db.customers.map(c => [c.id, c.name, c.short]) },
    { name: 'Nhóm', file: 'nhom.csv', about: 'Nhóm người đặt sẵn để chọn nhanh người xem dự án.', head: ['Mã', 'Tên nhóm', 'Thành viên'],
      rows: db.groups.map(g => [g.id, g.name, g.members.map(who).join(', ')]) },
    { name: 'Tài khoản', file: 'tai-khoan.csv', about: 'Tài khoản đăng nhập, không có mật khẩu.', head: ['Email', 'Họ tên', 'Quyền', 'Mã người'],
      rows: staff.map(a => [a.username, a.name, ROLES[a.role]?.name ?? a.role, a.person]) },
  ];
}

/** Ô bắt đầu bằng =, @, + hoặc - thì Excel coi là công thức, nên thêm dấu ' phía trước. Số và số điện thoại như +84 912 thì giữ nguyên. */
const safe = (v: Cell) => (typeof v === 'string' && /^[=@+\-\t\r]/.test(v) && !/^[+-][\d\s().,-]*$/.test(v) ? `'${v}` : v);
/** UTF-8 có BOM để Excel hiện đúng dấu tiếng Việt, dấu phẩy ngăn cột, xuống dòng kiểu Windows. */
export function csv(sheet: Pick<Sheet, 'head' | 'rows'>): string {
  const cell = (v: Cell) => { const t = String(safe(v)); return /[",\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
  return `\ufeff${[sheet.head, ...sheet.rows].map(r => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

const xml = (v: string) => v.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '');
const column = (i: number): string => (i < 26 ? '' : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
/** File Excel tối giản: chữ ghi thẳng trong ô, hàng đầu in đậm và đứng yên khi cuộn. */
export async function xlsx(sheets: Sheet[], at = new Date()): Promise<Uint8Array<ArrayBuffer>> {
  const text = (s: string) => new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${s}`);
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const page = (s: Sheet) => {
    const rows = [s.head, ...s.rows].map((r, y) => `<row r="${y + 1}">${r.map((v, x) => {
      const ref = `${column(x)}${y + 1}`, bold = y === 0 ? ' s="1"' : '';
      return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}"${bold}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${bold}><is><t xml:space="preserve">${xml(String(v))}</t></is></c>`;
    }).join('')}</row>`).join('');
    return text(`<worksheet ${ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rows}</sheetData></worksheet>`);
  };
  const files: Entry[] = [
    { name: '[Content_Types].xml', data: text(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`) },
    { name: '_rels/.rels', data: text('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { name: 'xl/workbook.xml', data: text(`<workbook ${ns}><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`) },
    { name: 'xl/_rels/workbook.xml.rels', data: text(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
    { name: 'xl/styles.xml', data: text(`<styleSheet ${ns.split(' ')[0]}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`) },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: page(s) })),
  ];
  return zip(files, at);
}

function readme(sheets: Sheet[], at: Date, company: string): string {
  const when = `${at.toLocaleDateString('vi-VN')} ${at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
  return [
    `Bản sao lưu đọc được của Gantto, tạo lúc ${when}${company ? `, của công ty có mã ${company}` : ''}.`,
    '',
    'File này KHÔNG mã hoá: ai có file cũng đọc được dữ liệu dự án, khách hàng, chấm công và email tài khoản.',
    'Hãy cất ở nơi chỉ người có quyền mới vào được. Bản tự lưu hằng ngày (.qlda) thì được mã hoá.',
    '',
    'Trong gói có:',
    `- ${BOOK}: mở bằng Excel hoặc LibreOffice, mỗi bảng một trang.`,
    '- Thư mục csv: mỗi bảng một file CSV (UTF-8, dấu phẩy ngăn cột), nhập được vào phần mềm khác.',
    `- ${DATA}: toàn bộ dữ liệu đúng như trong Gantto, dạng JSON. Gantto khôi phục từ file này: Sao lưu, Khôi phục từ file, chọn file .zip này, không cần khoá.`,
    '',
    'Các bảng (cột Mã dùng để nối bảng với nhau, ngày ghi dạng năm-tháng-ngày):',
    ...sheets.flatMap(s => [`- ${s.name} (csv/${s.file}, ${s.rows.length} dòng): ${s.about}`, `  Cột: ${s.head.join(', ')}.`]),
    '',
  ].join('\r\n');
}

/** Gói đọc được, từ cùng nội dung với file .qlda. */
export async function readableBackup(db: Db, staff: Staff[], at = new Date(), company = ''): Promise<Uint8Array<ArrayBuffer>> {
  const sheets = sheetsOf(db, staff), text = (s: string) => new TextEncoder().encode(s);
  return zip([
    { name: README, data: text(readme(sheets, at, company)) },
    { name: DATA, data: text(JSON.stringify(packed(db, staff, at, company), null, 1)) },
    { name: BOOK, data: await xlsx(sheets, at) },
    ...sheets.map(s => ({ name: `csv/${s.file}`, data: text(csv(s)) })),
  ], at);
}
