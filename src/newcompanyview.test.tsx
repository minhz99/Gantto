// @vitest-environment happy-dom
// Dựng công ty mới: quay lại dán mã khác thì những gì đã chọn ở tài khoản Supabase trước chỉ còn khi vẫn có thật.
import { act } from 'react';
import { assert, test, vi } from 'vitest';
import { button, click, field, show, type } from './testui';
import { NewCompany } from './views/NewCompany';

const has = vi.hoisted(() => ({ projects: [] as { ref: string; name: string; status: string }[], orgs: [] as { slug: string; name: string }[] }));
vi.mock('./external', async load => ({ ...await load<typeof import('./external')>(), caller: async () => async () => ({}) }));
vi.mock('./install', async load => ({ ...await load<typeof import('./install')>(), projects: async () => has.projects, organizations: async () => has.orgs, sources: async () => ({}), setUp: async () => { throw new Error('Dự án này đang chứa dữ liệu khác.'); } }));

const next = () => act(async () => { document.querySelector('form')!.requestSubmit(); });
const pick = (name: string, value: string) => act(() => { const el = field(name); el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); });
const labels = () => [...document.querySelectorAll('label')].map(l => l.firstChild!.textContent);

test('đổi mã Supabase: dự án đã chọn không còn thì về Tạo mới, nhóm còn thì giữ, câu báo cũ không ở lại', async () => {
  has.projects = [{ ref: 'a', name: 'Cũ', status: '' }];
  has.orgs = [{ slug: 'mot', name: 'Một' }, { slug: 'hai', name: 'Hai' }];
  show(<NewCompany onBack={() => {}} onDone={() => {}} />);
  click(button('Tôi đã có tài khoản, tiếp tục'));
  type(field('Dán mã vào đây'), 'sbp_mot');
  await next();
  pick('Nhóm trên Supabase', 'hai');
  pick('Nơi cất dữ liệu', 'a');
  assert.notInclude(labels(), 'Tên công ty');
  for (const [name, value] of [['Họ tên', 'Lan'], ['Email', 'lan@vi-du.vn'], ['Mật khẩu, ít nhất', 'matkhau123'], ['Nhập lại mật khẩu', 'matkhau123']]) type(field(name), value);
  await next();
  assert.include(document.querySelector('[role=alert]')!.textContent, 'dữ liệu khác');
  click(button('Quay lại'));
  has.projects = [];
  await next();
  assert.include(labels(), 'Tên công ty');
  assert.equal(field('Nhóm trên Supabase').value, 'hai');
  assert.isNull(document.querySelector('[role=alert]'));
});
