import { assert, test } from 'vitest';
import { mayChange } from './access';
import { credit } from './attendance';
import { diff } from './changes';
import { addProduct, blankProject, newProject, validate } from './logic';
import { migrate } from './migrate';
import { makeSeed } from './seed';
import { DEFAULTS, EARLIER, isOver, newSteps, settingsError, settingsOf } from './settings';
import type { Duty, Place, Project, Settings } from './types';

const seed = makeSeed('2026-12-24');
const duty = (date: string, place: Place): Duty => ({ id: 'd', person: 'a', date, place, shift: 'S' });

test('dữ liệu có từ trước giữ đúng cách tính cũ, công ty mới dùng mức chung', () => {
  const { settings: _s, ...old } = seed;
  assert.deepEqual(settingsOf(migrate(old) as typeof seed), EARLIER);
  assert.deepEqual(settingsOf({ settings: [] }), DEFAULTS);
  const sum = (s: typeof EARLIER) => [credit(duty('2026-12-22', 'CT'), s), credit(duty('2026-12-22', 'VP'), s), credit(duty('2026-12-26', 'CT'), s), credit(duty('2026-12-26', 'VP1'), s), credit(duty('2026-12-22', 'NP'), s)];
  assert.deepEqual(sum(EARLIER), [0.55, 0.5, 1, 0.5, 0]);
  assert.deepEqual(sum(DEFAULTS), [0.5, 0.5, 0.5, 0.5, 0]);
});

test('giới hạn bằng 0 là không giới hạn', () => {
  assert.isFalse(isOver(DEFAULTS, 50));
  assert.deepEqual([6, 7].map(n => isOver(EARLIER, n)), [false, true]);
});

test('dự án mới và sản phẩm thêm dùng mốc của công ty', () => {
  const steps = [{ key: 'mem', name: 'Bản nháp', range: false }, { key: 'm1', name: 'Chạy thử', range: true }];
  assert.deepEqual(newSteps({ ...DEFAULTS, steps }), [{ key: 'mem', name: 'Bản nháp', plan: '', done: '' }, { key: 'm1', name: 'Chạy thử', from: '', plan: '', done: '' }]);
  let n = 0;
  const p = addProduct({ ...blankProject(), milestones: [] }, () => `s${++n}`, steps);
  assert.deepEqual(p.milestones.map(m => m.name), ['Bản nháp']);
});

test('cài đặt sai thì không nhận', () => {
  assert.equal(settingsError(DEFAULTS), '');
  assert.equal(settingsError(EARLIER), '');
  for (const over of [{ tech: ' ' }, { max: -1 }, { max: 1.5 }, { trip: 11 }, { trip: NaN }, { audit: 'x'.repeat(61) }, { fields: [{ key: 'a', name: ' ', kind: 'chu' }] }, { fields: [{ key: 'a', name: 'x', kind: 'khác' }] }, { fields: [EARLIER.fields[0], EARLIER.fields[0]] }, { steps: [{ key: 'a@b', name: 'x', range: false }] },
    { steps: [{ key: 'a', name: ' ', range: false }] }, { steps: [DEFAULTS.steps[0], DEFAULTS.steps[0]] }]) {
    assert.notEqual(settingsError({ ...DEFAULTS, ...over } as Settings), '', JSON.stringify(over));
    assert.notEqual(validate({ ...seed, settings: [{ ...DEFAULTS, ...over }] }), '');
  }
});

test('hai mục có sẵn trước đây thành mục tự đặt, không mất giá trị', () => {
  const { fields: _f, ...s } = EARLIER, strip = ({ extra: _e, ...p }: Project) => p;
  const one = { ...blankProject(), id: 'a', company: 'A', copies: 5, auditYear: '2023', auditBy: 'B' };
  const many = { ...one, id: 'b', copies: 0, firstAudit: true, products: [{ id: 's1', name: 'X', deadline: '', copies: 3 }, { id: 's2', name: 'Y', deadline: '', copies: 0 }] };
  const db = migrate({ ...seed, settings: [{ ...s, audit: 'Lần trước' }], projects: [strip(one), strip(many)], assignments: [] }) as typeof seed;
  assert.deepEqual(db.settings[0].fields.map(x => x.name), ['Số quyển báo cáo cần in', 'Lần trước']);
  assert.deepEqual(db.projects.map(p => p.extra), [{ copies: '5', lantruoc: '2023, B' }, { copies: 'X: 3', lantruoc: 'Lần đầu' }]);
  assert.equal(validate(db), '');
  assert.deepEqual(migrate(db), db, 'chạy lại không đổi gì');
  assert.notEqual(validate({ ...db, projects: [{ ...one, extra: { a: 1 } }] }), '');
});

test('chỉ quản trị đổi được cài đặt', () => {
  const [c] = diff(seed, { ...seed, settings: [{ ...seed.settings[0], trip: 2 }] });
  assert.deepEqual((['admin', 'dieuphoi', 'nhanvien'] as const).map(role => mayChange({ role, person: 'a' }, c, c.before)), [true, false, false]);
});

test('dự án mới mặc định công khai, dữ liệu cũ thiếu quyền xem thì không tự mở', () => {
  assert.isTrue(newProject(DEFAULTS, '2026-12-25').shared);
  assert.isFalse(blankProject().shared);
});
