import { assert, test } from 'vitest';
import { validate } from './logic';
import { importOld, names, NEW, readOldFiles, SKIP, toDate } from './oldfiles';
import type { Db } from './types';

/** Tạo tệp Excel nhỏ trong bộ nhớ: mỗi trang là danh sách ô. Tên người và công ty đều là giả. */
function excel(sheets: Record<string, Record<string, string | number>>): ArrayBuffer {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const list = Object.entries(sheets), strings: string[] = [];
  const files: Record<string, string> = {
    'xl/workbook.xml': `<workbook><sheets>${list.map(([n], i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${list.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
  };
  list.forEach(([, cells], i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><sheetData><row><c r="ZZ1" s="1"/>${Object.entries(cells).map(([ref, v]) =>
      (typeof v === 'number' ? `<c r="${ref}" s="2"><v>${v}</v></c>` : `<c r="${ref}" t="s"><v>${strings.push(v) - 1}</v></c>`)).join('')}</row></sheetData></worksheet>`;
  });
  files['xl/sharedStrings.xml'] = `<sst>${strings.map(s => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`;
  const parts: Uint8Array[] = [], index: Uint8Array[] = [], enc = new TextEncoder();
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), body = enc.encode(text), head = new DataView(new ArrayBuffer(30)), dir = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); head.setUint16(26, n.length, true);
    dir.setUint32(0, 0x02014b50, true); dir.setUint32(20, body.length, true); dir.setUint16(28, n.length, true); dir.setUint32(42, at, true);
    parts.push(new Uint8Array(head.buffer), n, body); index.push(new Uint8Array(dir.buffer), n);
    at += 30 + n.length + body.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(10, Object.keys(files).length, true); end.setUint32(16, at, true);
  const all = [...parts, ...index, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  all.reduce((n, p) => { out.set(p, n); return n + p.length; }, 0);
  return out.buffer;
}
const day = (d: string) => Date.parse(d) / 864e5 + 25569;
const HEAD = { D1: 'Công ty', AB1: 'File mềm', AD1: 'In file cứng' };
const projects = excel({
  'Thoi han du an': {
    ...HEAD,
    A3: 1, D3: 'Nhà máy Một & Hai', E3: 'KTNL', F3: day('2026-04-01'), G3: '75 ngày', H3: 'Lê Thị Bán', J3: day('2026-05-04'), K3: '05.05.26', AB3: day('2026-06-01'), H4: 'Trần Văn Kỹ', J4: 'Nam', AD4: day('2026-06-10'),
    A5: 2, D5: 'Nhà máy Ba', E5: 'DA#', F5: day('2026-05-02'), G6: day('2026-08-30'), H6: 'Trần Văn Kỹ', J6: day('2026-07-15'), J5: 'Minh B',
    A7: 3, D7: 'Dự án xưa', F7: day('2019-01-02'), H8: 'Người Cũ', A9: 4, D9: 'Chỉ có tên', A11: 5,
  },
  'Thong tin ': { A3: 1, E3: 'Hà Nội', F3: 'Xi măng', H3: 1200, I3: '05/2023', N3: 'Anh Mẫu - Phòng kỹ thuật\nSĐT: 0900 000 000\nmau@vi-du.test' },
  'Lịch CT': { A1: 'Năm 2026', A3: 'Tháng', C3: 5, A6: 'Trần Văn Kỹ', E6: 5.5, F6: 2.2, G6: 3.3, A7: 'Hoàng Nam', F7: '2.2', A8: 0 },
  'Nhân sự': { A5: 1, B5: 'Trần Văn Kỹ', D5: 1, E5: 'Lê Thị Bán', K5: '012345678', A6: 2, B6: 'Đỗ Nam', A7: 3, B7: 'Hoàng Nam', A8: 4, B8: 'Vũ Minh', A9: 5, B9: 'Hồ Minh', A10: 'Tổng', A11: 1, B11: 'Đỗ Nam' },
});
const duty = excel({ T5: { C3: 'Tuần 1 -', E3: day('2026-05-09'), K3: 'Tuần 2 -', M3: day('2026-05-10'), B5: 'Công tác', C5: 'S', D5: 'Kỹ', F5: 'C', G5: 'Kỹ', B22: 'VP A', C22: 'S+C', D22: 'Nam', K22: 'S', L22: 'Nam', B35: 'VP B', C35: 'S', D35: 'Lạ', AQ5: 'Kỹ', AR5: 2 } });
const empty: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], trips: [], groups: [], settings: [] };

test('đọc ngày kiểu số và kiểu chữ', () => {
  assert.deepEqual([day('2026-05-04'), '26.04.18', '26/04/2018', '31.02.20', '75 ngày', 5].map(toDate), ['2026-05-04', '2018-04-26', '2018-04-26', '', '', '']);
});

test('nhập hai file cũ, nhập lại không nhân đôi', async () => {
  const old = await readOldFiles([projects, duty]);
  assert.equal(old.projects.length, 3, 'bỏ dòng chỉ có tên');
  assert.equal(old.warnings.length, 1, '10/05/2026 là chủ nhật');
  assert.deepEqual(names(old, 2025).filter(u => !u.sure).map(u => [u.name, u.guess]).sort(), [['Kỹ', 'Trần Văn Kỹ'], ['Lạ', NEW], ['Minh B', 'Hồ Minh'], ['Nam', 'Hoàng Nam']]);
  const { db, added } = importOld(empty, old, 2025, {}, '2026-12-24');
  assert.equal(validate(db), '');
  assert.deepEqual(added, { people: 5, projects: 2, open: 1, assignments: 7, duties: 5 });
  const [one, two] = db.projects;
  assert.deepEqual([one.company, one.deadline, one.address, one.toe, one.code, one.auditYear, one.contact, one.phone, one.milestones.map(m => m.done).join()], ['Nhà máy Một & Hai', '2026-06-15', 'Hà Nội', 0, '', '2023', 'Anh Mẫu - Phòng kỹ thuật, mau@vi-du.test', '0900 000 000', ',2026-06-01,2026-06-10']);
  assert.deepEqual([two.type, two.deadline], ['DA#', '2026-08-30']);
  const who = (id: string) => db.people.find(p => p.id === id)?.name;
  assert.deepEqual(db.assignments.map(a => [who(a.person), a.date, a.kind, a.project].join(' ')).sort(), [
    'Hoàng Nam 2026-05-04 hientruong x-da-1', 'Hoàng Nam 2026-05-05 hientruong x-da-1', 'Hồ Minh 2026-07-15 hientruong x-da-2',
    'Trần Văn Kỹ 2026-05-04 dichuyen x-da-1', 'Trần Văn Kỹ 2026-05-05 hientruong x-da-1', 'Trần Văn Kỹ 2026-05-06 nghi ', 'Trần Văn Kỹ 2026-07-15 hientruong x-da-2',
  ].sort());
  assert.notInclude(JSON.stringify(db), '012345678');
  const again = importOld(db, old, 2025, {}, '2026-12-24');
  assert.deepEqual(again.db, db);
  assert.equal(again.skipped, 2);
});

test('theo lựa chọn ghép tên của người dùng, không đụng dữ liệu đang có', async () => {
  const old = await readOldFiles([duty]);
  const mine: Db = { ...empty, people: [{ id: 'a', name: 'Đỗ  Nam', short: 'Nam', dept: 'KT', active: true }], duties: [{ id: 'd', person: 'a', date: '2026-05-09', place: 'CT', shift: 'S' }] };
  const { db } = importOld(mine, { ...old, people: [{ name: 'Đỗ Nam', dept: 'KT' }] }, 2025, { Nam: 'Đỗ Nam', Lạ: SKIP }, '2026-12-24');
  assert.deepEqual(db.people[0], mine.people[0]);
  assert.deepEqual(db.duties.filter(d => d.person === 'a').map(d => d.place + d.shift), ['CTS', 'VP1C']);
  assert.equal(db.people.length, 2);
});

test('hai người bỏ dấu ra giống nhau, hai dự án trùng số: không nhập nhầm vào nhau', async () => {
  const sheet = (company: string, signed: string, tech: string) => excel({ 'Thoi han du an': { ...HEAD, A3: 1, D3: company, F3: day(signed), H4: tech, J4: day(signed) } });
  const old = await readOldFiles([sheet('Nhà máy A', '2025-05-04', 'Vũ Hùng'), sheet('Nhà máy B', '2026-05-04', 'Vũ Hưng')]);
  const { db } = importOld(empty, old, 2025, {}, '2026-12-24');
  assert.equal(validate(db), '');
  for (const list of [db.people, db.projects, db.assignments]) assert.equal(new Set((list as { id: string }[]).map(x => x.id)).size, 2);
  const name = (id: string) => db.people.find(p => p.id === id)?.name;
  assert.deepEqual(db.projects.map(p => [p.company, name(p.tech)]), [['Nhà máy A', 'Vũ Hùng'], ['Nhà máy B', 'Vũ Hưng']]);
  assert.deepEqual(db.assignments.map(a => [name(a.person), db.projects.find(p => p.id === a.project)?.company]), [['Vũ Hùng', 'Nhà máy A'], ['Vũ Hưng', 'Nhà máy B']]);
  assert.deepEqual(importOld(db, old, 2025, {}, '2026-12-24').db, db, 'nhập lại không thêm gì');
});

test('tệp lạ thì báo rõ', async () => {
  for (const f of [new TextEncoder().encode('không phải excel, chỉ là chữ thôi').buffer as ArrayBuffer, excel({ Khác: { A1: 1 } }), excel({ 'Thoi han du an': { D1: 'Cột lạ' } })]) {
    let error = '';
    try { await readOldFiles([f]); } catch (e) { error = (e as Error).constructor.name; }
    assert.equal(error, 'ExcelError');
  }
});
