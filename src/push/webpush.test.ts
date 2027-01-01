import { assert, test } from 'vitest';
import { b64url, encrypt, knownPush, newVapid, publicOf, push, unb64url, vapidHeader, type Target } from './webpush';

const enc = new TextEncoder();
async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', key as Uint8Array<ArrayBuffer>, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data as Uint8Array<ArrayBuffer>));
}
const cat = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap(x => [...x]));

/** Phía trình duyệt nhận: giải mã đúng như RFC 8291, độc lập với phần mã hoá. */
async function browser() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const ua = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  const target: Target = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: b64url(ua), auth: b64url(auth) };
  async function open(body: Uint8Array) {
    const salt = body.slice(0, 16), rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0), idlen = body[20], as = body.slice(21, 21 + idlen);
    assert.equal(rs, 4096);
    const peer = await crypto.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, pair.privateKey, 256));
    const ikm = await hmac(await hmac(auth, shared), cat(enc.encode('WebPush: info\0'), ua, as, Uint8Array.of(1)));
    const prk = await hmac(salt, ikm);
    const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), Uint8Array.of(1)))).slice(0, 16);
    const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), Uint8Array.of(1)))).slice(0, 12);
    const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + idlen)));
    assert.equal(plain.at(-1), 2, 'bản ghi cuối');
    return new TextDecoder().decode(plain.slice(0, -1));
  }
  return { target, open };
}

test('nội dung mã hoá chỉ trình duyệt đã đăng ký mở được', async () => {
  const b = await browser(), other = await browser();
  const body = await encrypt(b.target, 'Mốc Khảo sát của Nhà máy A đến hạn ngày mai');
  assert.equal(await b.open(body), 'Mốc Khảo sát của Nhà máy A đến hạn ngày mai');
  let failed = false;
  try { await other.open(body); } catch { failed = true; }
  assert.isTrue(failed);
  assert.notDeepEqual(await encrypt(b.target, 'x'), await encrypt(b.target, 'x'), 'mỗi lần một khoá tạm');
});

test('thẻ VAPID ký đúng bằng khoá của công ty, đúng nơi nhận và có hạn', async () => {
  const v = await newVapid();
  assert.equal(publicOf(v.secret), v.public);
  assert.lengthOf(unb64url(v.public), 65);
  const now = Date.UTC(2026, 11, 27);
  const h = await vapidHeader('https://web.push.apple.com/QGuQyavXut', v, 'https://gantto.a.workers.dev/', now);
  const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h)!;
  assert.equal(k, v.public);
  const [head, claims, sig] = t.split('.');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(unb64url(claims))), { aud: 'https://web.push.apple.com', exp: now / 1000 + 43200, sub: 'https://gantto.a.workers.dev/' });
  const key = await crypto.subtle.importKey('raw', unb64url(v.public), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.isTrue(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64url(sig), enc.encode(`${head}.${claims}`)));
});

test('chỉ gửi tới máy chủ thông báo của trình duyệt; đăng ký đã huỷ thì báo để xoá', async () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x'])
    assert.isTrue(knownPush(ok), ok);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.vn/x', 'https://abc.supabase.co/rest/v1/', 'https://169.254.169.254/', 'không phải địa chỉ'])
    assert.isFalse(knownPush(bad), bad);
  const v = await newVapid(), b = await browser(), seen: { url: string; init: RequestInit }[] = [];
  const reply = (status: number) => (async (url: string | URL | Request, init?: RequestInit) => { seen.push({ url: String(url), init: init! }); return new Response(null, { status }); }) as typeof fetch;
  assert.equal(await push(b.target, { title: 'A' }, v, 'https://x.vn/', reply(201)), 'ok');
  assert.equal(JSON.parse(await b.open(new Uint8Array(seen[0].init.body as ArrayBuffer))).title, 'A');
  assert.equal((seen[0].init.headers as Record<string, string>)['Content-Encoding'], 'aes128gcm');
  assert.equal(await push(b.target, {}, v, 'https://x.vn/', reply(410)), 'gone');
  assert.equal(await push(b.target, {}, v, 'https://x.vn/', reply(500)), 'fail');
  assert.equal(await push({ ...b.target, endpoint: 'https://abc.supabase.co/' }, {}, v, 'https://x.vn/', reply(201)), 'gone');
  assert.lengthOf(seen, 3);
  for (const code of [400, 401, 403, 413]) assert.equal(await push(b.target, {}, v, 'https://x.vn/', reply(code)), 'refused', `${code}`);
  for (const code of [408, 429, 503]) assert.equal(await push(b.target, {}, v, 'https://x.vn/', reply(code)), 'fail', `${code}: lượt sau gửi lại`);
});
