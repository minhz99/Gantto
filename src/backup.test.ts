import { assert, test } from 'vitest';
import { checked } from './backup';
import { makeSeed } from './seed';

test('khôi phục bản sao lưu có buổi bị chấm hai lần: giữ một dòng, để database không từ chối', () => {
  const db = makeSeed('2026-12-27'), d = db.duties[0];
  const twice = { ...db, duties: [...db.duties, { ...d, id: 'trung', place: 'CT' }] };
  const out = checked(twice, db.settings);
  assert.lengthOf(out.duties, db.duties.length);
  assert.deepEqual(out.duties.find(x => x.person === d.person && x.date === d.date && x.shift === d.shift), d);
  assert.strictEqual(checked(db, db.settings).duties.length, db.duties.length);
});
