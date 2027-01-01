import { assert, test } from 'vitest';
import { around, dayOf, fit, follow, lanes, num, ticks, zoom } from './timeline';

test('co giãn quanh điểm đang trỏ và vị trí không bị giới hạn', () => {
  const v = zoom({ at: 100, days: 100 }, 0.5, 0.25);
  assert.deepEqual(v, { at: 112.5, days: 50 });
  assert.equal(v.at + v.days * 0.25, 125, 'điểm đang trỏ đứng yên');
  assert.equal(zoom(v, 0.001, 0.5).days, 14);
  assert.equal(zoom(v, 999, 0.5).days, 3660);
  for (const day of ['1500-03-01', '1950-01-01', '2150-01-01', '4000-01-01']) assert.deepEqual(fit({ at: num(day), days: 100 }), { at: num(day), days: 100 });
  assert.include(ticks({ at: num('2150-01-01'), days: 100 }, 900).major.map(t => t.label), 'Tháng 2/2150');
  assert.deepEqual(around({ at: 100, days: 50 }), { at: 50, days: 150 });
});

test('vạch chia theo độ rộng', () => {
  const at = num('2026-12-10');
  assert.equal(dayOf(at), '2026-12-10');
  const month = ticks({ at, days: 60 }, 1000);
  assert.deepEqual(month.major.map(t => t.label), ['Tháng 12/2026', 'Tháng 1/2027', 'Tháng 2/2027']);
  assert.deepEqual(month.minor.slice(0, 2).map(t => t.label), ['14', '21'], 'các ngày thứ 2');
  assert.equal(ticks({ at, days: 30 }, 1000).minor.length, 30);
  assert.deepEqual(ticks({ at, days: 1500 }, 700).minor, []);
  assert.deepEqual(ticks({ at, days: 10950 }, 900).major.map(t => t.label).slice(-5), ['2035', '2040', '2045', '2050', '2055']);
  assert.include(ticks({ at, days: 3000 }, 700).major.map(t => t.label), '2028');
  for (let days = 14; days < 3660; days *= 1.3) for (const list of Object.values(ticks({ at: at + 0.37, days }, 900))) {
    assert.lengthOf(new Set(list.map(t => t.n)), list.length, `khoá của vạch trùng nhau khi xem ${days} ngày`);
    for (const [i, t] of list.entries()) if (i) assert.isAbove((t.x - list[i - 1].x) * 9, 19, `vạch quá sát nhau khi xem ${days} ngày`);
  }
});

test('xem cả năm: tên tháng ngắn hơn cột, không đè lên nhau', () => {
  for (const width of [900, 1090, 1250]) assert.deepEqual(ticks({ at: num('2027-01-01'), days: 365 }, width).major.slice(0, 3).map(t => t.label), ['1/2027', 'T2', 'T3']);
});

test('nhãn chồng nhau thì xuống làn dưới', () => {
  assert.deepEqual(lanes([{ left: 0, right: 50 }, { left: 40, right: 90 }, { left: 60, right: 80 }, { left: 95, right: 99 }]), [0, 1, 0, 0]);
});

test('khung chạy trên dải, dải chỉ trôi khi khung chạm mép', () => {
  const strip = { at: 0, days: 300 };
  assert.equal(follow(strip, { at: 150, days: 100 }), strip);
  assert.deepEqual(follow(strip, { at: 250, days: 100 }), { at: 50, days: 300 });
  assert.deepEqual(follow(strip, { at: -40, days: 100 }), { at: -40, days: 300 });
  const wide = follow(strip, { at: 0, days: 240 });
  assert.equal(wide.days, 400);
  assert.isTrue(wide.at <= 0 && wide.at + wide.days >= 240);
});
