// @vitest-environment happy-dom
// Các màn hình hỏi máy chủ: trả lời chậm, hỏng giữa chừng hoặc tới lúc hộp đang mở.
import { act, type ReactNode } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import type { User } from './access';
import * as L from './logic';
import { makeSeed } from './seed';
import { replaceAll, update } from './store';
import { button, buttons, click, field, show, type } from './testui';
import { Bell } from './views/Bell';
import { ClaudeHelp } from './views/Claude';
import { Functions, useFunctions } from './views/Functions';
import { Keys } from './views/Keys';
import { PersonalSettings } from './views/Personal';
import { Storage } from './views/Storage';

const at = vi.hoisted(() => ({
  cloud: false, down: false, count: 3, quota: null as number | null, save: () => {}, notices: { seen: 0, list: [] as object[] }, seen: [] as number[],
  rows: [] as object[], apply: async (): Promise<boolean> => true, keeping: '', can: (_: string): boolean => true,
}));
// Kho dữ liệu nạp lúc chưa nối máy chủ nên sửa được ngay trên máy, còn màn hình thì thấy công ty đã nối.
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), get CLOUD() { return at.cloud ? { url: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co', key: 'k', target: 'app' } : null; } }));
vi.mock('./desktop', async load => ({ ...await load<typeof import('./desktop')>(), opensWithWindows: async () => false, setOpensWithWindows: async () => {}, setBackground: async () => {}, setStartsSmall: async () => {} }));
vi.mock('./functions', async load => ({ ...await load<typeof import('./functions')>(), rows: async () => at.rows, applyToken: () => at.apply(), refresh: () => at.apply(), useKeeping: () => at.keeping }));
vi.mock('./store', async load => {
  const real = await load<typeof import('./store')>();
  return { ...real, useAccess: () => { const a = real.useAccess(); return { ...a, can: (p: never, r: never) => at.can(r) && a.can(p, r) }; }, backend: Promise.resolve({
    claudeCount: async () => { if (at.down) throw new Error('Mất mạng.'); return at.count; }, dropClaude: async () => { at.down = true; },
    storageUse: async () => ({ total: 1e8, quota: at.quota, parts: { history: 0, snapshots: 0, projects: 0, duties: 0, other: 1e8 } }),
    setQuota: (n: number) => new Promise<void>(done => { at.save = () => { at.quota = n; done(); }; }),
    health: async () => ({ backup: null, push: null, pull: 1e6, size: 1e8, waiting: 0 }),
    notices: async () => at.notices, seen: async (n: number) => { at.seen.push(n); },
  }) };
});
const text = () => document.body.textContent!;
const draw = (ui: ReactNode) => act(async () => { show(ui); });
const tap = (name: string) => act(async () => { button(name).click(); });
const user = { id: 'u', name: 'A', role: 'dieuphoi', person: 'kt2', username: 'a', mustChange: false } as User;
beforeEach(() => { localStorage.clear(); Object.assign(at, { cloud: true, down: false, count: 3, quota: null, keeping: '', seen: [], can: () => true }); act(() => replaceAll(makeSeed(L.today()))); });

test('ngắt kết nối MCP xong mà đếm lại không được: ghi là không còn kết nối, không báo lỗi', async () => {
  vi.stubGlobal('fetch', async () => new Response('{}'));
  await draw(<ClaudeHelp onClose={() => {}} />);
  await vi.waitFor(() => assert.include(text(), '3 kết nối MCP đang mở'));
  await tap('Ngắt mọi kết nối MCP');
  await tap('Ngắt hết, phải đăng nhập lại');
  assert.include(text(), 'Chưa có kết nối MCP nào.');
  assert.notInclude(text(), 'Mất mạng.');
  vi.unstubAllGlobals();
});

test('đổi gói Supabase: ô giữ gói vừa chọn và khoá tới khi lưu xong', async () => {
  await draw(<Storage />);
  const pick = () => field('Gói Supabase') as unknown as HTMLSelectElement, next = [...pick().options].find(o => o.value !== pick().value)!.value;
  await act(async () => { pick().value = next; pick().dispatchEvent(new Event('change', { bubbles: true })); });
  assert.deepEqual([pick().value, pick().disabled], [next, true]);
  await act(async () => { at.save(); });
  assert.deepEqual([pick().value, pick().disabled], [next, false]);
});

const Fns = () => <Functions {...useFunctions()} />;
const row = (fn: string, have: string) => ({ fn, have, want: '9', ready: true });
test('cài hàm hỏng giữa chừng: hàm đã lên thì bảng ghi bản mới', async () => {
  at.rows = [row('accounts', '1'), row('mcp', '1')];
  at.apply = async () => { at.rows = [row('accounts', '9'), row('mcp', '1')]; throw new Error('Hỏng ở hàm thứ hai.'); };
  await draw(<Fns />);
  await tap('Dùng mã quyền hẹp');
  type(document.querySelector('form input')!, 'sbp_x');
  await act(async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  assert.include(text(), 'Hỏng ở hàm thứ hai.');
  assert.deepEqual([...document.querySelectorAll('tbody tr')].map(r => r.lastElementChild!.textContent), ['Bản mới nhất', 'Còn bản cũ']);
});

test('đang đổi mã thì chưa xoá mã được, kẻo mã mới vẫn được giữ sau khi xoá', async () => {
  let done = () => {};
  Object.assign(at, { keeping: 'narrow', rows: [row('accounts', '9')], apply: () => new Promise<boolean>(ok => { done = () => ok(true); }) });
  await draw(<Fns />);
  await tap('Đổi mã');
  type(document.querySelector('form input')!, 'sbp_x');
  await act(async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  assert.isTrue(button('Ngừng tự cập nhật').disabled);
  await act(async () => { done(); });
});

test('biểu mẫu dán mã dài vừa đóng: phần đó được đưa về trước mắt', async () => {
  const seen = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
  at.rows = [row('accounts', '9')];
  const titles = () => seen.mock.contexts.map(x => (x as Element).querySelector('h2')?.textContent);
  await draw(<><Keys settle={async () => {}} rest={p => p} /><Fns /></>);
  await tap('Dùng mã quyền hẹp');
  assert.deepEqual(titles(), []);
  await tap('Huỷ');
  await act(async () => { document.querySelector<HTMLElement>('[aria-label="Lưu mã Supabase"]')!.click(); });
  await tap('Huỷ');
  assert.deepEqual(titles(), ['Hàm trên Supabase', 'Tự động cập nhật']);
  seen.mockRestore();
});

test('chuông: thông báo về lúc hộp đang mở thì đóng hộp cũng tính là đã xem', async () => {
  vi.useFakeTimers();
  const p = makeSeed(L.today()).projects[0], n = (seq: number) => ({ seq, at: new Date().toISOString(), by: 'B', batch: `b${seq}`, project: p.id, company: p.company, kind: 'moc', changes: [] });
  at.notices = { seen: 0, list: [n(1)] };
  show(<Bell user={user} onSettings={() => {}} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(800); });
  click(document.querySelector<HTMLElement>('.bell')!);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  at.notices = { seen: 1, list: [n(2), n(1)] };
  act(() => update(d => ({ ...d, projects: d.projects.map((x, i) => (i ? x : { ...x, note: 'mới' })) })));
  await act(async () => { await vi.advanceTimersByTimeAsync(800); });
  click(button('Đóng'));
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  assert.deepEqual(at.seen, [1, 2]);
  vi.useRealTimers();
});

test('thẻ nhắc việc: mốc vừa đánh dấu xong thì rời thẻ', async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 16) });
  act(() => replaceAll(makeSeed('2026-12-30')));
  show(<Bell user={user} onSettings={() => {}} />);
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  const card = () => document.querySelector('.due-pop');
  assert.ok(card(), 'thẻ nhắc phải hiện');
  act(() => update(d => ({ ...d, projects: d.projects.map(x => ({ ...x, deadline: '', products: [], milestones: x.milestones.map(m => ({ ...m, done: m.done || '2026-12-30' })) })) })));
  assert.isNull(card());
  vi.useRealTimers();
});

test('đưa cài đặt về mặc định lần thứ hai: nút hỏi lại cũng thu về', async () => {
  await draw(<PersonalSettings user={user} at="ho-tro" tabs={[{ id: 'tong-quan', label: 'Tổng quan' }]} onUpdate={() => {}} onClose={() => {}} />);
  const ask = buttons().find(b => /mặc định/.test(b))!;
  for (const turn of [1, 2]) {
    await tap(ask);
    assert.notInclude(buttons(), ask);
    await act(async () => { document.querySelector<HTMLElement>('.danger.solid')!.click(); });
    assert.include(buttons(), ask, `lượt ${turn}`);
  }
});
