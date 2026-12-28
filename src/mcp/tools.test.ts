// Công cụ sửa dữ liệu: chỉ đổi đúng những gì được gửi.
import { assert, test } from 'vitest';
import type { Change } from '../changes';
import { makeSeed } from '../seed';
import type { Project } from '../types';
import type { Api } from './api';
import { callTool, load } from './tools';

const seed = makeSeed('2026-12-24');
/** Chạy một công cụ dưới quyền người quản lý dự án, trả về những thay đổi đã gửi lên database. */
async function run(name: string, args: Record<string, unknown>, projects = seed.projects) {
  const sent: Change[] = [];
  const api: Api = {
    me: async () => null, begin: async () => {}, save: async c => { sent.push(...c); return {}; },
    pull: async () => ({ seq: 1, whole: true, touched: [], rows: { ...seed, projects } }),
  };
  await callTool({ api, me: { name: 'Lan', person: '', role: 'dieuphoi' }, now: '2026-12-24', db: () => load(api) }, name, args);
  return sent;
}
const fails = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);
const base = seed.projects.find(p => !p.products.length)!;
const one: Project = { ...base, signed: '2026-10-01', deadline: '2027-03-01', note: '', milestones: [{ key: 'khaosat', name: 'Khảo sát', plan: '2027-01-10', done: '' }] };

test('mục gửi null là không đổi, chuỗi rỗng mới là xoá', async () => {
  const after = async (args: object) => (await run('cap_nhat_du_an', { du_an: one.id, ...args }, [one]))[0].after as unknown as Project;
  const kept = await after({ ghi_chu: 'Mới', han: null, ngay_ky: null });
  assert.deepEqual([kept.note, kept.deadline, kept.signed], ['Mới', '2027-03-01', '2026-10-01']);
  assert.equal((await after({ han: '' })).deadline, '');
  const step = (await run('cap_nhat_moc', { du_an: one.id, moc: 'khaosat', da_xong: true, ngay_xong: '2026-12-20', ngay_du_kien: null }, [one])).find(c => c.table === 'projects')!.after as unknown as Project;
  assert.deepInclude(step.milestones[0], { plan: '2027-01-10', done: '2026-12-20' });
  assert.match(await fails(run('cap_nhat_du_an', { du_an: one.id, han: 20270301 }, [one])), /YYYY-MM-DD/);
});

test('ngày ký không được sau thời hạn của sản phẩm, như biểu mẫu dự án', async () => {
  const many: Project = { ...one, deadline: '', products: [{ id: 'sp1', name: 'Báo cáo', deadline: '2027-02-01', copies: 0 }] };
  assert.match(await fails(run('cap_nhat_du_an', { du_an: one.id, ngay_ky: '2027-02-02' }, [many])), /thời hạn của sản phẩm/);
  assert.lengthOf(await run('cap_nhat_du_an', { du_an: one.id, ngay_ky: '2027-01-02' }, [many]), 1);
});
