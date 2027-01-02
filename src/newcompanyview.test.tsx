// @vitest-environment happy-dom
// Dựng công ty mới: quay lại dán mã khác thì những gì đã chọn ở tài khoản Supabase trước chỉ còn khi vẫn có thật.
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { button, click, field, show, type } from './testui';
import { NewCompany } from './views/NewCompany';

const has = vi.hoisted(() => ({ fail: 0, born: null as { ref: string; name: string } | null, projects: [] as { ref: string; name: string; status: string }[], orgs: [] as { slug: string; name: string }[], targets: [] as { name: string; tried: { current: unknown } }[] }));
vi.mock('./external', async load => ({ ...await load<typeof import('./external')>(), caller: async () => async () => ({}) }));
vi.mock('./install', async load => ({ ...await load<typeof import('./install')>(), projects: async () => has.projects, organizations: async () => has.orgs, sources: async () => ({}), setUp: async (plan: { target: { name: string; tried: { current: unknown } } }, _: unknown, created: (ref: string, name: string) => void) => { if (has.born) { plan.target.tried.current = null; created(has.born.ref, has.born.name); } has.targets.push(plan.target); if (has.fail) throw new (await import('./install')).InstallError(has.fail, 'Mã hết hạn.'); throw new Error('Dự án này đang chứa dữ liệu khác.'); } }));

beforeEach(() => localStorage.clear());
const ADMIN: [string, string][] = [['Họ tên', 'Lan'], ['Email', 'lan@vi-du.vn'], ['Mật khẩu, ít nhất', 'matkhau123'], ['Nhập lại mật khẩu', 'matkhau123']];
const next = () => act(async () => { document.querySelector('form')!.requestSubmit(); });
const pick = (name: string, value: string) => act(() => { const el = field(name); el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); });
const fill = (list: [string, string][]) => { for (const [name, value] of list) type(field(name), value); };
const labels = () => [...document.querySelectorAll('label')].map(l => l.firstChild!.textContent);

const seen = vi.fn();
Element.prototype.scrollIntoView = seen;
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
  fill(ADMIN);
  await next();
  assert.include(document.querySelector('[role=alert]')!.textContent, 'dữ liệu khác');
  assert.deepEqual(seen.mock.contexts.map(x => (x as Element).getAttribute('role')), ['alert'], 'câu báo nằm cuối biểu mẫu nên phải kéo tới');
  click(button('Quay lại'));
  has.projects = [];
  await next();
  assert.include(labels(), 'Tên công ty');
  assert.equal(field('Nhóm trên Supabase').value, 'hai');
  assert.isNull(document.querySelector('[role=alert]'));
});

test('các lần bấm Cài đặt nhớ chung lần tạo dự án chưa rõ kết quả, dán mã khác thì quên', async () => {
  has.projects = [];
  has.orgs = [{ slug: 'mot', name: 'Một' }];
  has.targets.length = 0;
  show(<NewCompany onBack={() => {}} onDone={() => {}} />);
  click(button('Tôi đã có tài khoản, tiếp tục'));
  type(field('Dán mã vào đây'), 'sbp_mot');
  await next();
  fill([['Tên công ty', 'A'], ...ADMIN]);
  await next();
  const [{ tried }] = has.targets;
  tried.current = { name: 'A', organization: 'mot', known: [] };
  await next();
  assert.equal(has.targets[1].tried, tried);
  click(button('Quay lại'));
  await next();
  assert.isNotNull(tried.current, 'quay lại rồi tiếp tục với đúng mã cũ');

  // Lần đầu chưa có nhóm nào nên phần mềm tự tạo "tu-tao", rồi người dùng tạo thêm nhóm khác trên trang Supabase.
  click(button('Quay lại'));
  has.orgs = [];
  await next();
  tried.current = { name: 'A', organization: 'tu-tao', known: [] };
  click(button('Quay lại'));
  has.orgs = [{ slug: 'khac', name: 'Khác' }, { slug: 'tu-tao', name: 'Tự tạo' }];
  await next();
  assert.equal(field('Nhóm trên Supabase').value, 'tu-tao', 'người dùng chưa chọn nhóm nào thì giữ nhóm của lần dở dang');

  has.projects = [{ ref: 'a', name: 'A', status: '' }];
  click(button('Quay lại'));
  await next();
  pick('Nơi cất dữ liệu', 'a');
  await next();
  assert.isNull(tried.current, 'đã chọn hẳn một dự án có sẵn');
  tried.current = { name: 'A', organization: 'tu-tao', known: [] };
  click(button('Quay lại'));
  type(field('Dán mã vào đây'), 'sbp_hai');
  await next();
  assert.isNull(tried.current);
});

test('mã hết hạn lúc đang cài: về trang có ô dán mã, kèm câu báo, những gì đã điền còn nguyên', async () => {
  has.projects = [];
  has.orgs = [{ slug: 'mot', name: 'Một' }];
  show(<NewCompany onBack={() => {}} onDone={() => {}} />);
  click(button('Tôi đã có tài khoản, tiếp tục'));
  type(field('Dán mã vào đây'), 'sbp_mot');
  await next();
  fill([['Tên công ty', 'A'], ...ADMIN]);
  has.fail = 401;
  seen.mockClear();
  await next();
  has.fail = 0;
  assert.deepEqual(seen.mock.contexts.map(x => (x as Element).textContent), ['Mã hết hạn.'], 'câu báo nằm dưới cả phần hướng dẫn nên phải kéo tới');
  assert.deepEqual([field('Dán mã vào đây').value, document.querySelector('[role=alert]')!.textContent], ['', 'Mã hết hạn.']);
  type(field('Dán mã vào đây'), 'sbp_hai');
  await next();
  assert.deepEqual([field('Tên công ty').value, field('Email').value], ['A', 'lan@vi-du.vn']);
});

test('cài dở mà trang bị tải lại: nhận lại đúng dự án vừa tạo, không tạo thêm. Tài khoản Supabase khác thì thôi', async () => {
  let draw: ReturnType<typeof show> | undefined;
  const start = async (token: string) => { draw?.(null); draw = show(<NewCompany onBack={() => {}} onDone={() => {}} />); click(button('Tôi đã có tài khoản, tiếp tục')); type(field('Dán mã vào đây'), token); await next(); };
  has.projects = [];
  has.orgs = [{ slug: 'mot', name: 'Một' }];
  has.targets.length = 0;
  await start('sbp_mot');
  fill([['Tên công ty', 'Nắng Mới'], ...ADMIN]);
  await next();
  const half = { name: 'Nắng Mới', organization: 'mot', known: ['x'] };
  has.targets[0].tried.current = half;
  await start('sbp_mot');
  assert.equal(field('Tên công ty').value, 'Nắng Mới');
  fill(ADMIN);
  await next();
  assert.deepEqual(has.targets.at(-1)!.tried.current, half);
  // Dự án đã tạo xong, đang cài thì tải lại.
  has.born = { ref: 'moi', name: 'Nắng Mới' };
  await next();
  has.born = null;
  has.projects = [{ ref: 'moi', name: 'Nắng Mới', status: '' }];
  await start('sbp_mot');
  assert.equal(field('Nơi cất dữ liệu').value, 'moi');
  has.projects = [];
  has.orgs = [{ slug: 'hai', name: 'Hai' }];
  await start('sbp_hai');
  assert.equal(field('Tên công ty').value, '');
});
