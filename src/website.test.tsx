// @vitest-environment happy-dom
// Bản web trên Cloudflare: đổi tài khoản, hỏng giữa chừng, rời trang lúc đang đưa lên.
import { act } from 'react';
import { assert, beforeEach, test, vi } from 'vitest';
import { button, buttons, click, field, show, type } from './testui';
import { useStore } from './store';
import { drafting } from './views/Update';
import { PushSetup } from './views/PushSetup';
import { WebSite } from './views/WebSite';

const REF = 'abcdefghij0123456789';
const at = vi.hoisted(() => ({ asked: [] as { id: string; done: (name: string) => void; fail: (why: string) => void }[], open: null as null | { account: string; subdomain: string; fail: (why: string) => void } }));
vi.mock('./functions', async load => ({ ...await load<typeof import('./functions')>(), rows: async () => [] }));
vi.mock('./backend', async load => ({ ...await load<typeof import('./backend')>(), CLOUD: { target: 'app', url: 'https://abcdefghij0123456789.supabase.co', key: 'sb_publishable_thu_nghiem' } }));
vi.mock('./cloudflare', async load => ({ ...await load<typeof import('./cloudflare')>(),
  accountsOf: async () => ['a', 'b', 'c'].map(id => ({ id, name: `Tài khoản ${id}` })),
  subdomainOf: (_: unknown, id: string) => new Promise((ok, no) => { at.asked.push({ id, done: ok, fail: why => no(new Error(why)) }); }) }));
vi.mock('./site', async load => ({ ...await load<typeof import('./site')>(), connect: async () => null, lookDomain: async () => {},
  open: (_: string, account: string, subdomain: string) => new Promise((_ok, no) => { at.open = { account, subdomain, fail: why => no(new Error(why)) }; }) }));
beforeEach(() => { localStorage.clear(); at.asked = []; at.open = null; });

const choose = (id: string) => act(async () => { const el = field('Tài khoản Cloudflare') as unknown as HTMLSelectElement; el.value = id; el.dispatchEvent(new Event('change', { bubbles: true })); });
const text = () => document.querySelector('.site')!.textContent!;
async function start() {
  let draw!: ReturnType<typeof show>;
  await act(async () => { draw = show(<WebSite />); });
  return draw;
}
const look = async () => { type(field('Dán khoá'), 'khoá'); await act(async () => { document.querySelector('.site form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); };

test('hỏi tên miền bị lỗi: nói ra và thử lại được ngay tại chỗ', async () => {
  await start();
  await look();
  assert.isTrue(button('Đưa web lên').disabled);
  await act(async () => at.asked[0].fail('Khoá thiếu quyền.'));
  assert.include(text(), 'Khoá thiếu quyền.');
  await act(async () => { button('Thử lại').click(); });
  await act(async () => at.asked[1].done('cong-ty'));
  assert.notInclude(text(), 'Khoá thiếu quyền.');
  assert.isFalse(button('Đưa web lên').disabled);
});

test('đổi nhanh tài khoản: câu trả lời của tài khoản trước về muộn thì bỏ', async () => {
  await start();
  await look();
  await choose('b');
  await choose('c');
  await act(async () => at.asked[2].done('mien-c'));
  await act(async () => at.asked[1].done('mien-b'));
  await act(async () => at.asked[0].fail('về muộn'));
  assert.notInclude(text(), 'về muộn');
  await act(async () => { button('Đưa web lên').click(); });
  assert.deepEqual([at.open?.account, at.open?.subdomain], ['c', 'mien-c']);
});

test('đổi khoá sang tài khoản khác thì báo trước là địa chỉ đổi. Rời trang mà hỏng thì báo ở trang đang xem', async () => {
  let notice = '';
  const Peek = () => <i>{notice = useStore().notice}</i>;
  localStorage.setItem('quan-ly-du-an/ban-web', JSON.stringify({ ref: REF, account: 'a', script: 'gantto', subdomain: 'cu', name: 'Gantto', domain: '', version: '0.0.1' }));
  show(<Peek />);
  const draw = await start();
  click(button('Đổi khoá Cloudflare'));
  await look();
  assert.notInclude(text(), 'địa chỉ web sẽ đổi');
  await choose('b');
  assert.include(text(), 'Địa chỉ cũ gantto.cu.workers.dev không tự gỡ');
  await act(async () => at.asked[1].done('moi'));
  await act(async () => { button('Đưa web lên').click(); });
  assert.include(buttons(), 'Đang đưa lên');
  draw(null);
  await act(async () => at.open!.fail('Mất mạng.'));
  assert.equal(notice, 'Chưa đưa được bản web lên Cloudflare: Mất mạng.');
});

test('đã dán khoá hay mã mà bỏ đó thì máy không tự cập nhật, kẻo mất khoá', async () => {
  const draw = await start();
  await look();
  (document.activeElement as HTMLElement | null)?.blur();
  assert.isTrue(drafting());
  draw(<PushSetup site row={{ fn: 'push', have: '', want: '1', ready: false }} lost={false} reload={async () => []} />);
  click(button('Bật thông báo đẩy'));
  (document.activeElement as HTMLElement | null)?.blur();
  assert.isFalse(drafting());
  type(field('Dán mã'), 'sbp_x');
  (document.activeElement as HTMLElement | null)?.blur();
  assert.isTrue(drafting());
});
