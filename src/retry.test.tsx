// @vitest-environment happy-dom
// Không hỏi được máy chủ thì phải nói ra và thử lại được, không đứng mãi ở "Đang kiểm tra".
import { act } from 'react';
import { afterEach, assert, beforeEach, test, vi } from 'vitest';
import type { Row } from './functions';
import { button, buttons, field, show, type } from './testui';
import { ClaudeLogin } from './views/ClaudeLogin';
import { WebSite } from './views/WebSite';

const at = vi.hoisted(() => ({ rows: (async () => []) as () => Promise<unknown> }));
vi.mock('./functions', async load => ({ ...await load<typeof import('./functions')>(), rows: () => at.rows() }));
vi.mock('./install', async load => ({ ...await load<typeof import('./install')>(), sources: async () => ({}) }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), CLOUD: { target: 'app', url: 'https://abcdefghij0123456789.supabase.co', key: 'sb_publishable_thu_nghiem' } }));
beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const down = async () => { throw new Error('Không kết nối được Supabase.'); };
const tags = () => [...document.querySelectorAll('.panel-head .tag')].map(x => x.textContent);
const press = (name: string) => act(async () => { button(name).click(); });

test('bản web: không hỏi được hàm đang chạy bản nào thì báo lỗi, thử lại được thì hiện đủ', async () => {
  at.rows = down;
  await act(async () => { show(<WebSite />); });
  assert.deepEqual([tags(), document.querySelector('[role=alert]')!.textContent], [[], 'Không kết nối được Supabase.']);
  at.rows = async (): Promise<Row[]> => [{ fn: 'accounts', have: '2', want: '2', ready: true }, { fn: 'mcp', have: '1.0.0', want: '1.0.0', ready: true }, { fn: 'push', have: '', want: '1.0.0', ready: false }];
  await press('Thử lại');
  assert.deepEqual(tags(), ['Bản mới nhất', 'Đang chạy, bản 1.0.0', 'Chưa bật']);
  assert.include(buttons(), 'Bật thông báo đẩy');
});

test('đăng nhập MCP: mất mạng thì thử lại ngay tại chỗ, yêu cầu hết hạn thì chỉ báo', async () => {
  const send = vi.fn(async (): Promise<Response> => { throw new TypeError('mất mạng'); });
  vi.stubGlobal('fetch', send);
  await act(async () => { show(<ClaudeLogin request="a" />); });
  assert.include(document.body.textContent, 'Không kết nối được máy chủ.');
  send.mockResolvedValue(Response.json({ login: 'browser', host: 'claude.ai', app: 'Claude' }));
  await press('Thử lại');
  assert.exists(field('Mật khẩu Gantto'));

  document.body.replaceChildren();
  send.mockResolvedValue(Response.json({ error: 'Yêu cầu này đã hết hạn.' }, { status: 400 }));
  await act(async () => { show(<ClaudeLogin request="b" />); });
  assert.include(document.body.textContent, 'Yêu cầu này đã hết hạn.');
  assert.notInclude(buttons(), 'Thử lại');
});

test('bật thông báo đẩy: huỷ rồi mở lại thì mã đã dán và câu báo cũ không còn', async () => {
  at.rows = async (): Promise<Row[]> => [{ fn: 'accounts', have: '2', want: '2', ready: true }, { fn: 'mcp', have: '1.0.0', want: '1.0.0', ready: true }, { fn: 'push', have: '', want: '1.0.0', ready: false }];
  await act(async () => { show(<WebSite />); });
  await press('Bật thông báo đẩy');
  const box = () => document.querySelector<HTMLInputElement>('input[placeholder^=sbp_]')!;
  type(box(), 'sbp_ma_thu');
  await act(async () => { box().form!.requestSubmit(); });
  assert.lengthOf(document.querySelectorAll('[role=alert]'), 1);
  await press('Huỷ');
  await press('Bật thông báo đẩy');
  assert.equal(box().value, '');
  assert.lengthOf(document.querySelectorAll('[role=alert]'), 0);
});
