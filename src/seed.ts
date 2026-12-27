// Dữ liệu giả để dùng thử. Người, công ty và lịch đều do máy đặt ra, ngày tính theo hôm nay.
import * as L from './logic';
import { DEFAULTS } from './settings';
import type { Assignment, Db, Dept, Duty, Kind, Person, Project, Shift, Stage, Trip } from './types';

export function makeSeed(now: string): Db {
  const D = (n: number) => L.addDays(now, n);
  const person = (name: string, dept: Dept, i: number): Person => ({ id: dept.toLowerCase() + (i + 1), name, short: name.split(' ').at(-1) ?? name, dept, team: '', active: true });
  const people = [
    ...['Trần Gia Bảo', 'Lê Hữu Phúc', 'Hoàng Nhật Nam', 'Đỗ Khánh Lâm', 'Bùi Tiến Sơn', 'Phan Anh Khoa',
      'Võ Thành Trung', 'Đinh Quốc Việt', 'Hồ Minh Quân', 'Dương Hải Đăng', 'Mai Xuân Tùng', 'Tạ Đình Phong',
      'Lương Bá Kiên'].map((n, i) => person(n, 'KT', i)),
    ...['Trịnh Thu Trang', 'Cao Phương Linh', 'Lý Hà My', 'Chu Bảo Yến', 'Đoàn Mai Chi', 'Tống Diệu Hoa',
      'Hà Kim Oanh'].map((n, i) => person(n, 'KD', i)),
  ];
  // công ty, loại, kỹ thuật, kinh doanh, tình trạng, ký cách đây, hạn còn, ngành
  const rows: [string, string, number, number, Stage, number, number, string][] = [
    ['Gạch men Bình Minh', 'Tư vấn', 1, 1, 'viet', 70, -6, 'Gạch ốp lát'],
    ['Nhà máy Dệt Sông Xanh', 'Tư vấn', 1, 2, 'lam', 40, 9, 'Dệt nhuộm'],
    ['Thép Đại Thành', 'Đánh giá', 1, 3, 'viet', 60, 4, 'Cán thép'],
    ['Toà nhà Văn phòng Hướng Dương', 'Tư vấn', 1, 1, 'sap', 12, 48, 'Toà nhà'],
    ['Nhà máy Sữa Đồng Cỏ', 'Tư vấn + Đánh giá', 1, 4, 'viet', 82, 20, 'Chế biến sữa'],
    ['Nhà máy Giấy Tre Việt', 'Đánh giá', 1, 5, 'tamdung', 120, -30, 'Giấy bao bì'],
    ['Nhà máy Nhựa Tân Kỳ', 'Tư vấn', 1, 2, 'sap', 5, 62, 'Ép nhựa'],
    ['Nhà máy Xi măng Núi Đá', 'Tư vấn', 2, 3, 'lam', 33, 27, 'Xi măng'],
    ['Bệnh viện Đa khoa Phương Đông', 'Tư vấn', 2, 6, 'viet', 58, 12, 'Bệnh viện'],
    ['Nhà máy Linh kiện Ánh Sao', 'Đánh giá', 2, 1, 'viet', 66, -2, 'Điện tử'],
    ['Nhà máy Bia Mùa Vàng', 'Tư vấn', 3, 4, 'lam', 28, 34, 'Đồ uống'],
    ['Nhà máy Thức ăn chăn nuôi Hoà Phú', 'Tư vấn', 3, 5, 'sap', 9, 55, 'Thức ăn chăn nuôi'],
    ['Khách sạn Biển Bạc', 'Tư vấn', 4, 7, 'viet', 61, 7, 'Khách sạn'],
    ['Nhà máy Cáp điện Trường Sơn', 'Tư vấn + Đánh giá', 4, 2, 'lam', 30, 31, 'Dây và cáp điện'],
    ['Nhà máy Cao su Đất Đỏ', 'Đánh giá', 4, 3, 'sap', 7, 58, 'Cao su'],
    ['Nhà máy Ô tô Thăng Tiến', 'Tư vấn', 5, 1, 'viet', 74, 16, 'Lắp ráp ô tô'],
    ['Nhà máy May Cánh Diều', 'Đánh giá', 5, 6, 'viet', 52, 23, 'May mặc'],
    ['Trung tâm Thương mại Quảng Trường', 'Tư vấn', 6, 7, 'lam', 25, 38, 'Toà nhà'],
    ['Nhà máy Kính Pha Lê', 'Tư vấn', 7, 4, 'viet', 69, 11, 'Kính xây dựng'],
    ['Nhà máy Bánh kẹo Hương Quê', 'Đánh giá', 7, 5, 'sap', 10, 50, 'Thực phẩm'],
    ['Nhà máy Phân bón Phù Sa', 'Tư vấn', 8, 2, 'viet', 77, 18, 'Phân bón'],
    ['Nhà máy Gỗ Rừng Thông', 'Đánh giá', 9, 3, 'lam', 22, 41, 'Chế biến gỗ'],
    ['Nhà máy Dược Thảo Mộc', 'Tư vấn', 10, 6, 'sap', 6, 60, 'Dược phẩm'],
    ['Nhà máy Hoá chất Bắc Hà', 'Tư vấn', 2, 1, 'xong', 160, -40, 'Hoá chất'],
    ['Nhà máy Pin Tia Chớp', 'Tư vấn', 3, 2, 'xong', 150, -35, 'Pin và ắc quy'],
    ['Nhà máy Thuỷ sản Cửa Biển', 'Đánh giá', 5, 4, 'xong', 140, -28, 'Thuỷ sản'],
    // Dự án các năm trước của khách hàng cũ.
    ['Gạch men Bình Minh', 'Đánh giá', 2, 1, 'xong', 760, -690, 'Gạch ốp lát'],
    ['Gạch men Bình Minh', 'Tư vấn', 3, 1, 'xong', 1150, -1080, 'Gạch ốp lát'],
    ['Thép Đại Thành', 'Tư vấn + Đánh giá', 1, 3, 'xong', 800, -720, 'Cán thép'],
  ];
  const projects: Project[] = rows.map(([company, type, t, s, status, ago, left, industry], i) => ({
    ...L.blankProject(), id: 'p' + (i + 1), company, type, tech: 'kt' + t, sales: 'kd' + s,
    // Giai đoạn đang làm để phần mềm tự suy ra từ mốc và lịch bên dưới.
    status: status === 'tamdung' || status === 'xong' ? status : 'auto', signed: D(-ago), deadline: D(left),
    milestones: [
      // Dự án đang làm thì để trống, ngày khảo sát lấy từ lịch.
      { key: 'khaosat', name: 'Khảo sát', ...(status === 'sap' && i % 2 ? { from: D(4 + (i % 9)) } : {}), plan: status === 'sap' ? D(6 + (i % 9)) : '', done: status === 'sap' || status === 'lam' ? '' : D(8 - ago) },
      // Gần đến hạn thì bản mềm đã gửi, trừ một dự án để trễ làm ví dụ.
      { key: 'mem', name: 'Gửi BC', plan: D(left - 9),
        done: status === 'xong' ? D(left - 8) : status === 'viet' && left <= 7 && left !== -2 ? D(left - 8) : '' },
      ...(i === 4 ? [{ key: 'gopy', name: 'Khách góp ý', plan: D(left - 6), done: '' }] : []),
      ...(status === 'viet' || status === 'lam' ? [{ key: 'baocao', name: 'Viết báo cáo', from: D(left - 24), plan: D(left - 11), done: status === 'viet' && left <= 7 && left !== -2 ? D(left - 11) : '' }] : []),
      { key: 'cung', name: 'In BC', plan: D(left - 3), done: status === 'xong' ? D(left - 2) : '' },
    ],
    industry, helpers: i % 3 === 0 ? ['kt' + (t % 13 + 1)] : [], firstAudit: i % 4 === 0,
    auditYear: i % 4 ? String(Number(now.slice(0, 4)) - 3) : '', copies: 3 + (i % 3), note: status === 'tamdung' ? 'Chờ nhà máy bổ sung số liệu.' : '',
  }));

  // Hai tình huống thật hay gặp: đã in báo cáo còn chờ nghiệm thu, và một hợp đồng có hai sản phẩm.
  const waiting = projects[15];
  waiting.milestones = waiting.milestones.map(m => ({ ...m, done: m.done || D(-12 + waiting.milestones.indexOf(m)) }));
  waiting.milestones.push({ key: 'nghiemthu', name: 'Nghiệm thu', plan: D(17), done: '' });
  let n = 0;
  const two = L.addProduct(projects[4], () => `s${++n}`);
  two.products = [{ ...two.products[0], name: 'Tư vấn' }, { id: 's2', name: 'Đánh giá', deadline: D(96), copies: 4 }];
  two.milestones = two.milestones.map(m => (m.product !== 's2' ? m : { ...m, plan: L.kindOf(m) === 'mem' ? D(75) : L.kindOf(m) === 'cung' ? D(90) : '' }));
  projects[4] = two;

  Object.assign(projects[7], { waiting: 'khach', waitingSince: D(-12), data: ['Hồ sơ pháp lý', 'Danh sách thiết bị', 'Sản lượng theo tháng', 'Bản vẽ mặt bằng', 'Hoá đơn 12 tháng'].map((name, i) => ({ name, state: i < 3 ? 'co' : 'thieu' })) });
  Object.assign(waiting, { waiting: 'coquan', waitingSince: D(-5) });

  const assignments: Assignment[] = [], duties: Duty[] = [];
  const m = L.monday(now);
  const put = (project: string, team: number[], kind: Kind, offsets: number[]) => offsets.forEach(o => team.forEach(t =>
    assignments.push({ id: 'a' + (assignments.length + 1), person: 'kt' + t, date: L.addDays(m, o), kind, work: '', project })));
  put('p2', [1, 9, 10], 'hientruong', [0, 1, 2, 8, 9]);
  put('p8', [2, 11], 'dichuyen', [0, 4]);
  put('p8', [2, 11], 'hientruong', [1, 2, 3]);
  put('p11', [3, 12, 13], 'hientruong', [2, 3, 4, 7, 8]);
  put('p14', [4, 8], 'hientruong', [0, 1, 7, 8, 9, 10]);
  put('p18', [6, 7], 'hientruong', [3, 4, 9, 10, 11]);
  put('p22', [9, 5], 'hientruong', [3, 4, 14, 15]);
  put('p23', [10, 12], 'khaosat', [10]);
  put('p7', [1], 'khaosat', [11]);
  put('p20', [7], 'khaosat', [1]);
  put('p1', [1], 'baocao', [3, 4, 7]);
  put('p16', [5], 'baocao', [0, 1, 2, 7, 8]);
  put('p21', [8], 'baocao', [2, 3, 4]);
  put('', [13], 'dihoc', [0, 1]);
  put('', [6], 'nghi', [0]);
  put('', [11], 'nghi', [8]);
  // Các tuần trước và sau, để góc nhìn theo quý có dữ liệu.
  put('p1', [1, 3], 'hientruong', [-35, -34, -33]);
  put('p10', [2, 12], 'hientruong', [-35, -34]);
  put('p16', [5, 10], 'hientruong', [-35, -34, -33]);
  put('p3', [1, 9], 'hientruong', [-28, -27]);
  put('p9', [2, 11], 'hientruong', [-28, -27, -26]);
  put('p19', [7, 6], 'hientruong', [-28, -27, -26]);
  put('p5', [1, 2], 'hientruong', [-21, -20, -19]);
  put('p13', [4, 8], 'hientruong', [-21, -20]);
  put('p11', [3], 'khaosat', [-21]);
  put('p17', [5, 13], 'hientruong', [-14, -13]);
  put('p21', [8, 3], 'hientruong', [-14, -13, -12]);
  [['p2', 1], ['p8', 2], ['p14', 4], ['p18', 6], ['p22', 9]].forEach(([p, t]) => put(String(p), [Number(t)], 'khaosat', [-14]));
  put('p4', [1], 'khaosat', [14]);
  put('p8', [2, 11], 'hientruong', [14, 15]);
  put('p11', [3], 'baocao', [14, 15, 16]);
  put('p15', [4], 'khaosat', [15]);
  put('p18', [6, 7], 'hientruong', [16, 17]);
  put('p12', [3, 11], 'hientruong', [21, 22, 23]);
  put('p23', [10, 12], 'hientruong', [21, 22, 23]);
  put('p7', [1, 9], 'hientruong', [22, 23, 24]);
  put('p20', [7, 13], 'hientruong', [28, 29]);
  // Một ca trùng cố ý, để thấy cảnh báo.
  put('p12', [12], 'khaosat', [8]);

  const month = now.slice(0, 7);
  [L.addMonths(month, -1), month, L.addMonths(month, 1)].forEach(mm => L.saturdays(mm).forEach((date, w) => {
    const add = (place: string, k: number, shifts: Shift[]) => shifts.forEach(shift =>
      duties.push({ id: 'd' + (duties.length + 1), date, place, person: 'kt' + ((k % 13) + 1), shift }));
    add('CT', w * 3, ['S', 'C']); add('CT', w * 3 + 1, ['S', 'C']); add('VP1', w * 3 + 2, ['S', 'C']);
    add('VP1', w * 3 + 5, ['S']); add('VP2', w * 3 + 7, ['S', 'C']);
  }));
  // Lịch công tác: đã đi, chính thức, dự kiến, chưa có ngày, và sự kiện.
  const trip = (project: string, title: string, place: string, at: number | null, days: number, team: number[], works: string[], firm: boolean): Trip => ({
    id: 'c' + (trips.length + 1), project, survey: false, step: '', title: title || (projects.find(p => p.id === project)?.company ?? ''), place, from: at === null ? '' : L.addDays(m, at), to: at === null ? '' : L.addDays(m, at + days - 1), month: at === null ? L.addMonths(now.slice(0, 7), 1) : '',
    firm, people: team.map((t, i) => ({ person: 'kt' + t, role: works.length > 1 && i < 2 ? ['Trưởng nhóm', 'Đo kiểm'][i] : '' })), works,
    gear: works.includes('hientruong') ? [{ name: 'Máy phân tích chất lượng điện', count: 1 }, { name: 'Camera nhiệt', count: 1 }, ...(team.length > 2 ? [{ name: 'Ampe kìm', count: 2 }] : [])] : [] });
  const trips: Trip[] = [];
  const go = (...a: Parameters<typeof trip>) => trips.push(trip(...a));
  go('', 'Hội thảo khách hàng', 'Hà Nội', -6, 1, [5, 10, 12], ['sukien'], true);
  go('p19', '', 'Hải Dương', -4, 2, [9, 13], ['hientruong'], true);
  go('p13', '', 'Quảng Ninh', 9, 2, [5, 13], ['hientruong'], true);
  go('p9', '', 'Hà Nội', 17, 2, [10, 12], ['hientruong'], false);
  go('p3', '', 'Hải Phòng', 21, 3, [8, 5, 2], ['khaosat', 'hientruong'], false);
  go('p17', '', 'Nam Định', 24, 2, [13, 8], ['hientruong'], false);
  go('p5', '', 'Hưng Yên', 28, 3, [4, 10, 2], ['khaosat', 'hientruong'], false);
  go('', 'Triển lãm công nghiệp', 'TP. HCM', 30, 2, [9, 12], ['sukien'], false);
  go('p21', '', 'Lâm Đồng', null, 0, [8], ['hientruong'], false);
  go('p16', 'Nhà máy Ô tô Thăng Tiến (Đợt 2)', 'Ninh Bình', null, 0, [5, 10], ['hientruong'], false);
  return { version: 2, people, projects, assignments, duties, trips, groups: [],
    settings: [{ ...DEFAULTS, max: 6, types: [{ key: 'tuvan', name: 'Tư vấn' }, { key: 'danhgia', name: 'Đánh giá' }] }],
    customers: [
      { id: 'kh1', name: 'Công ty Cổ phần Gạch men và Vật liệu xây dựng Bình Minh', short: 'Gạch men Bình Minh' },
      { id: 'kh2', name: 'Công ty TNHH Sản xuất và Thương mại Thép Đại Thành', short: 'Thép Đại Thành' },
    ] };
}
