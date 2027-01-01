// Bản web của công ty, phần nằm trên máy quản trị: nhớ trang ở đâu, giữ khoá Cloudflare và tự đưa bản mới lên sau khi Gantto Admin cập nhật.
import { CLOUD, DESKTOP } from './backend';
import { accountsOf, cloudflare, CloudflareError, domainOf, pickScript, publish, takeDown, type Cf, type Place, type WebFile } from './cloudflare';
import { refOf, type Link } from './connection';
import { backend } from './store';
import { store, stored, useStored } from './personal';
import { hold } from './quiet';
import { seal, unseal } from './secret';

export interface Site extends Place { /** Công ty nào, theo mã dự án Supabase. */ ref: string; name: string; /** Tên miền riêng, rỗng là chưa gắn. */ domain: string; version: string }
const SITE = 'quan-ly-du-an/ban-web', KEY = 'quan-ly-du-an/khoa-cloudflare', FAILED = 'quan-ly-du-an/ban-web-loi';
const link: Link = { url: CLOUD?.url ?? '', key: CLOUD?.key ?? '' };

/** Máy đã đổi sang công ty khác thì trang của công ty cũ không tính. */
function readSite(text: string | null, ref: string): Site | null {
  try {
    const v = JSON.parse(text ?? 'null') as Site | null;
    return v && v.ref === ref && [v.account, v.script, v.subdomain, v.name, v.version].every(x => typeof x === 'string' && x) ? { ...v, domain: v.domain ?? '' } : null;
  } catch { return null; }
}
const site = () => readSite(stored(SITE), refOf(link.url));
export const useSite = () => readSite(useStored(SITE), refOf(link.url));
/** Lỗi của lần tự cập nhật gần nhất. */
export const useSiteError = () => useStored(FAILED) ?? '';


export const plainUrl = (s: Place) => `https://${s.script}.${s.subdomain}.workers.dev/`;
export const siteUrl = (s: Site) => (s.domain ? `https://${s.domain}/` : plainUrl(s));

/** Gantto của nhân viên lấy địa chỉ trong database để vẽ mã QR, nên ghi ở đó trước rồi mới nhớ trên máy này. */
async function save(s: Site | null) {
  await (await backend).setSiteAddress(s ? siteUrl(s) : '');
  store(SITE, s && JSON.stringify(s));
}

// ---------- Khoá Cloudflare ----------

const keep = async (key: string) => { if (DESKTOP) store(KEY, await seal(key)); else if (__DEMO__) store(KEY, 'mau'); };
export const useKeyKept = () => !!useStored(KEY);
/** Rỗng là chưa có, hoặc Windows không mở được. */
export const keptKey = async () => (__DEMO__ ? stored(KEY) ?? '' : unseal(stored(KEY)));
export const forgetKey = () => store(KEY, null);
/** Lưu khoá mà chưa đưa gì lên. Đã có bản web thì khoá phải vào được đúng tài khoản đang đặt trang. */
export const saveKey = (key: string) => once(async () => {
  const cf = await connect(key), list = await accountsOf(cf), s = __DEMO__ ? null : site();
  if (s && !list.some(a => a.id === s.account)) throw new Error('Khoá này thuộc tài khoản Cloudflare khác với nơi đang đặt bản web. Muốn chuyển sang tài khoản đó thì bấm Đổi khoá Cloudflare ở phần Bản web của công ty.');
  await cf('GET', `/accounts/${s?.account ?? list[0].id}/workers/scripts`);
  await keep(key);
  store(FAILED, null);
});
async function saved(): Promise<Cf> {
  if (__DEMO__) return sample;
  const key = await keptKey();
  if (!key) throw new CloudflareError(401, 'Máy này chưa có khoá Cloudflare. Hãy dán khoá.', true);
  return connect(key);
}
export const connect = async (key: string): Promise<Cf> => (__DEMO__ ? sample : cloudflare(key, DESKTOP ? (await import('@tauri-apps/plugin-http')).fetch : (...a) => fetch(...a)));
/** Bản xem thử không gọi tới Cloudflare. */
const sample: Cf = async (_, path) => (path.startsWith('/accounts?') ? [{ id: 'mau', name: 'Công ty mẫu' }] : path.endsWith('-session') ? { jwt: 'mau' } : path.endsWith('/subdomain') ? { subdomain: '' } : []);

// ---------- Đưa lên ----------

const carried = async (): Promise<WebFile[]> => {
  if (__DEMO__) return [{ path: '/index.html', data: '' }];
  return (await fetch('./ban-web.json')).json();
};
let last: Promise<void> = Promise.resolve();
/** Lần lượt từng việc, để lần tự cập nhật không chen vào lúc quản trị đang gỡ trang. */
const once = (job: () => Promise<void>) => (last = hold(last.catch(() => {}).then(job)));

/** Lần đầu, hoặc sau khi đổi khoá. */
export const open = (key: string, account: string, subdomain: string, name: string) => once(async () => {
  const cf = await connect(key), place = { account, subdomain, script: await pickScript(cf, account, link) };
  await publish(cf, place, link, name, await carried());
  await keep(key);
  await save({ ...place, name, ref: refOf(link.url), domain: await domainOf(cf, place), version: __VERSION__ });
  store(FAILED, null);
});
export const refresh = () => once(async () => {
  const s = site();
  if (!s) return;
  const cf = await saved();
  await publish(cf, s, link, s.name, await carried());
  await save({ ...s, domain: await domainOf(cf, s), version: __VERSION__ });
  store(FAILED, null);
});
/** Tên miền gắn trên trang Cloudflare thì ở đây phải hỏi mới biết. */
export async function lookDomain() {
  const s = site();
  if (!s) return;
  const domain = await domainOf(await saved(), s), now = site();
  if (now && now.domain !== domain) await save({ ...now, domain });
}
export const close = () => once(async () => {
  const s = site();
  if (!s) return;
  await takeDown(await saved(), s).catch((e: unknown) => { if (!(e instanceof CloudflareError && e.code === 10007)) throw e; }); // đã bị xoá trên Cloudflare
  await save(null);
  store(KEY, null);
  store(FAILED, null);
});

/** Gantto Admin vừa lên bản mới thì bản web lên theo. Hỏng thì trang cũ vẫn chạy, lần sau thử lại. */
export async function keepFresh() {
  const s = site();
  if (!s || s.version === __VERSION__) return;
  await refresh().catch((e: Error) => store(FAILED, e.message));
}
