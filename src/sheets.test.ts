import { assert, test } from 'vitest';
import { companyOf, openBackup } from './backup';
import { blankProject } from './logic';
import { isZip, unzip, zip } from './plainzip';
import { makeSeed } from './seed';
import { BLANK } from './settings';
import { csv, readableBackup, sheetsOf, xlsx } from './sheets';

const db = makeSeed('2026-12-27');
const staff = [{ username: 'a@cty.vn', name: 'Nguyễn Văn A', role: 'dieuphoi' as const, person: 'kt1' }];
const text = (b: Uint8Array | null) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(b!);

test('gói .zip đọc lại được đúng từng byte, tên có dấu', async () => {
  const big = new TextEncoder().encode('Điện năng '.repeat(5000)), tiny = new Uint8Array([1, 2, 3]);
  const file = (await zip([{ name: 'thư mục/điện.txt', data: big }, { name: 'nhỏ.bin', data: tiny }])).buffer;
  assert.isTrue(isZip(file));
  assert.deepEqual(await unzip(file, 'thư mục/điện.txt'), big);
  assert.deepEqual(await unzip(file, 'nhỏ.bin'), tiny);
  assert.isNull(await unzip(file, 'khong-co'));
  const broken = new Uint8Array(file.slice(0)); broken[60] ^= 0xff;
  try { await unzip(broken.buffer, 'thư mục/điện.txt'); assert.fail('phải báo hỏng'); } catch (e) { assert.match(String(e), /hỏng|đọc được/); }
});

test('bản sao lưu đọc được: Gantto khôi phục đúng dữ liệu, không cần khoá', async () => {
  const file = (await readableBackup(db, staff)).buffer;
  const back = await openBackup(file, '');
  assert.deepEqual(back.db, db);
  assert.deepEqual(back.staff, staff);
  assert.isNull(back.key);
  assert.match(text(await unzip(file, 'DOC-TRUOC.txt')), /KHÔNG mã hoá/);
  const trips = text(await unzip(file, 'csv/thiet-bi.csv'));
  assert.isTrue(trips.startsWith('\ufeffMã chuyến,Tên chuyến,Từ ngày,Đến ngày,Thiết bị,Số lượng\r\n'));
  assert.include(trips, ',Camera nhiệt,1');
  assert.include(text(await unzip(file, 'csv/tai-khoan.csv')), 'a@cty.vn,Nguyễn Văn A,Quản lý dự án,kt1');
  assert.isNotNull(await unzip(file, 'du-lieu.xlsx'));
});

test('CSV: ô có dấu phẩy, ngoặc kép, xuống dòng; công thức không chạy trong Excel', () => {
  assert.equal(csv({ head: ['a', 'b'], rows: [['x, "y"', 'dòng 1\ndòng 2'], ['=1+1', '+84 912'], [2.5, '-tạm']] }),
    '\ufeffa,b\r\n"x, ""y""","dòng 1\ndòng 2"\r\n\'=1+1,+84 912\r\n2.5,\'-tạm\r\n');
});

test('file Excel có đủ các trang, tên trang và chữ có dấu', async () => {
  const sheets = sheetsOf(db, staff), book = (await xlsx(sheets)).buffer;
  const workbook = text(await unzip(book, 'xl/workbook.xml'));
  for (const s of sheets) assert.include(workbook, `name="${s.name}"`);
  const people = text(await unzip(book, 'xl/worksheets/sheet1.xml'));
  assert.include(people, `<t xml:space="preserve">${db.people[0].name}</t>`);
  assert.include(text(await unzip(book, `xl/worksheets/sheet${sheets.findIndex(s => s.name === 'Thiết bị') + 1}.xml`)), '<v>1</v>');
  assert.equal(sheets.find(s => s.name === 'Dự án')!.rows.length, db.projects.length);
});

test('file sao lưu ghi công ty và lúc tạo, file cũ không có thì để trống', async () => {
  const at = new Date('2026-12-27T03:00:00Z');
  const back = await openBackup((await readableBackup(db, staff, at, 'abcdefghijklmnopqrst')).buffer, '');
  assert.equal(back.company, 'abcdefghijklmnopqrst');
  assert.equal(back.at, at.toISOString());
  assert.match(text(await unzip((await readableBackup(db, staff, at, 'abcdefghijklmnopqrst')).buffer, 'DOC-TRUOC.txt')), /mã abcdefghijklmnopqrst/);
  const old = await openBackup((await readableBackup(db, staff, at)).buffer, '');
  assert.isUndefined(old.company);
  assert.equal(companyOf('https://abcdefghijklmnopqrst.supabase.co'), 'abcdefghijklmnopqrst');
  assert.equal(companyOf('http://localhost:54321/'), 'http://localhost:54321');
});

test('chuyến gắn với mốc đã dời ngày: bảng xuất ra ghi ngày mới của mốc như trên lịch', () => {
  const p = { ...blankProject(), id: 'p', company: 'A', milestones: [{ key: 'khaosat', name: 'Khảo sát', from: '2027-02-01', plan: '2027-02-03', done: '' }] };
  const trip = { ...db.trips[0], id: 't', project: 'p', survey: true, step: '', from: '2027-01-04', to: '2027-01-05', month: '', gear: [{ name: 'Camera nhiệt', count: 1 }] };
  const sheets = sheetsOf({ ...db, projects: [p], trips: [trip] }, []), rows = (name: string) => sheets.find(x => x.name === name)!.rows[0];
  assert.deepEqual(rows('Chuyến công tác').slice(5, 7), ['2027-02-01', '2027-02-03']);
  assert.deepEqual(rows('Thiết bị').slice(2, 4), ['2027-02-01', '2027-02-03']);
});

test('CSV: ô bắt đầu như công thức thì thêm dấu nháy, số và số điện thoại giữ nguyên', () => {
  const cell = (v: string) => csv({ head: ['a'], rows: [[v]] }).split('\r\n')[1];
  for (const v of ['=1+1', '@SUM(A1)', '+1+1', "-2+3+cmd|' /C calc'!A0", '\t=1+1']) assert.equal(cell(v), `'${v}`);
  for (const v of ['+84 912 345 678', '-5', '-1.250', '0912', 'A=B']) assert.equal(cell(v), v);
});

test('buổi công đã xoá tay không thành một dòng công trong file sao lưu', () => {
  const rows = (duties: typeof db.duties) => sheetsOf({ ...db, duties }, staff).find(s => s.name === 'Chấm công')!.rows.map(r => r[0]);
  const one = { id: 'c1', person: db.people[0].id, date: '2026-12-24', place: 'VP', shift: 'S' as const };
  assert.deepEqual(rows([one, { ...one, id: 'c2', shift: 'C', place: BLANK }]), ['c1']);
});
