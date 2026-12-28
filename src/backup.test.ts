import { assert, test } from 'vitest';
import { checked, openBackup } from './backup';
import { blend } from './changes';
import { lostProduct } from './logic';
import { makeSeed } from './seed';

test('khôi phục bản sao lưu có buổi bị chấm hai lần: giữ một dòng, để database không từ chối', () => {
  const db = makeSeed('2026-12-27'), d = db.duties[0];
  const twice = { ...db, duties: [...db.duties, { ...d, id: 'trung', place: 'CT' }] };
  const out = checked(twice, db.settings);
  assert.lengthOf(out.duties, db.duties.length);
  assert.deepEqual(out.duties.find(x => x.person === d.person && x.date === d.date && x.shift === d.shift), d);
  assert.strictEqual(checked(db, db.settings).duties.length, db.duties.length);
});

test('mốc của sản phẩm vừa bị người khác xoá: bản sao lưu vẫn khôi phục được, biểu mẫu thì báo để xem lại', () => {
  const db = makeSeed('2026-12-27'), step = { key: 'rieng', name: 'Mốc riêng', product: 'x', plan: '', done: '' };
  const was = { ...db.projects[0], products: [{ id: 'x', name: 'Báo cáo', deadline: '', copies: 0 }] }, now = { ...was, products: [] }, next = { ...was, milestones: [...was.milestones, step] };
  const saved = blend(now, was, next);
  assert.isTrue(lostProduct(saved, next));
  assert.isFalse(lostProduct(blend(was, was, next), next));
  assert.isFalse(lostProduct(saved, saved), 'dữ liệu có sẵn như vậy thì vẫn sửa được phần khác');
  const kept = { ...db, projects: [saved, ...db.projects.slice(1)] };
  assert.deepEqual(checked(kept, db.settings).projects, kept.projects);
});

test('file sao lưu dạng chữ bị cắt giữa chừng thì báo rõ', async () => {
  const error = await openBackup(new TextEncoder().encode('{"db": {').buffer, '').catch((e: Error) => e.message);
  assert.equal(error, 'File sao lưu đã bị hỏng.');
});
