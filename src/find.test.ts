import { assert, test } from 'vitest';
import { best, find, rank, wordsOf } from './find';
import { today } from './logic';
import { makeSeed } from './seed';

const db = makeSeed(today());

test('tìm không cần dấu, đủ mọi từ, khớp từ đầu tên đứng trước', () => {
  assert.equal(rank('Nhà máy Xi măng Núi Đá', wordsOf('xi nui')), 2);
  assert.equal(rank('Nhà máy Xi măng Núi Đá', wordsOf('xi thep')), 0);
  assert.deepEqual(best(['Cáp An', 'An Bình', 'Lan'], x => x, wordsOf('an')), ['An Bình', 'Cáp An', 'Lan']);
});

test('tìm ra dự án, khách hàng và người, ô trống thì không ra gì', () => {
  const p = db.projects[0], who = db.people.find(x => x.active)!;
  assert.isTrue(find(db, p.company).some(h => h.kind === 'project' && h.project.company === p.company));
  assert.isTrue(find(db, p.company).some(h => h.kind === 'client'));
  assert.isTrue(find(db, who.name).some(h => h.kind === 'person' && h.person.id === who.id));
  assert.deepEqual(find(db, '  '), []);
});
