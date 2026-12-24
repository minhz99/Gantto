import { assert, test } from 'vitest';
import { dayOf, fit, lanes, num, ticks, zoom } from './timeline';

const all = { at: 0, days: 1000 };

test('co giãn quanh điểm đang trỏ và không ra ngoài phạm vi', () => {
  const v = zoom({ at: 100, days: 100 }, 0.5, 0.25, all);
  assert.deepEqual(v, { at: 112.5, days: 50 });
  assert.equal(v.at + v.days * 0.25, 125, 'điểm đang trỏ đứng yên');
  assert.equal(zoom(v, 0.001, 0.5, all).days, 14);
  assert.deepEqual(zoom(v, 999, 0.5, all), all);
  assert.deepEqual(fit({ at: 980, days: 100 }, all), { at: 900, days: 100 });
  assert.deepEqual(fit({ at: -5, days: 100 }, { at: 0, days: 10 }), { at: 0, days: 10 });
});

test('vạch chia theo độ rộng', () => {
  const at = num('2026-12-10');
  assert.equal(dayOf(at), '2026-12-10');
  const month = ticks({ at, days: 60 }, 1000);
  assert.deepEqual(month.major.map(t => t.label), ['Tháng 12/2026', 'Tháng 1/2027', 'Tháng 2/2027']);
  assert.deepEqual(month.minor.slice(0, 2).map(t => t.label), ['14', '21'], 'các ngày thứ 2');
  assert.equal(ticks({ at, days: 30 }, 1000).minor.length, 30);
  assert.deepEqual(ticks({ at, days: 1500 }, 700).minor, []);
  assert.include(ticks({ at, days: 3000 }, 700).major.map(t => t.label), '2028');
});

test('nhãn chồng nhau thì xuống làn dưới', () => {
  assert.deepEqual(lanes([{ left: 0, right: 50 }, { left: 40, right: 90 }, { left: 60, right: 80 }, { left: 95, right: 99 }]), [0, 1, 0, 0]);
});
