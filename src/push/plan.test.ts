import { assert, test } from 'vitest';
import { makeSeed } from '../seed';
import * as L from '../logic';
import { MAX_A_DAY, plan, vietnam, type Sub } from './plan';
import { handler } from './server';
import { b64url, newVapid } from './webpush';

const day = '2026-12-28', db = makeSeed(day);
const person = db.projects.find(p => p.tech)!.tech;
/** Giờ Việt Nam trong ngày `day`. */
const at = (h: number, m = 0, d = day) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h - 7, m));
const blank: Sub = { id: 's1', endpoint: 'https://fcm.googleapis.com/x', p256dh: '', auth: '', morning: 7, remind: false, seq: 10, day: null, count: 0, morning_on: null, evening_on: null, remind_on: null, last_at: null, person, notices: [], trips: [] };
const notice = (seq: number) => ({ seq, at: at(9).toISOString(), who: 'Chị Lan', project: db.projects.find(p => p.tech === person)!.id, added: true, before: null, after: null });

test('giờ Việt Nam', () => {
  assert.deepEqual(vietnam(at(0, 30)), { day, hour: 0.5 });
  assert.deepEqual(vietnam(at(23, 45)), { day, hour: 23.75 });
});

test('buổi sáng: đúng giờ đã chọn, một lần mỗi ngày, gom cả thay đổi; ngoài giờ thì không gửi gì', () => {
  assert.lengthOf(plan(blank, { db, seq: 20 }, at(6, 45)).messages, 0, 'chưa tới 7 giờ');
  const s = { ...blank, notices: [notice(12)] };
  const r = plan(s, { db, seq: 20 }, at(7, 5));
  assert.lengthOf(r.messages, 1);
  assert.match(r.messages[0].title, /mốc cần lo/);
  assert.include(r.messages[0].body, 'Chị Lan');
  assert.deepEqual([r.next.morning_on, r.next.count, r.next.seq], [day, 1, 12]);
  assert.lengthOf(plan({ ...s, ...r.next, notices: [] }, { db, seq: 20 }, at(7, 20)).messages, 0, 'đã báo sáng nay');
  for (const h of [3, 22, 23]) assert.lengthOf(plan({ ...s, morning: 5 }, { db, seq: 20 }, at(h)).messages, 0, `${h} giờ`);
});

test('thay đổi trong ngày: gom lại, cách nhau ít nhất ba giờ, không quá ba thông báo một ngày, không báo lại', () => {
  const base = { ...blank, morning_on: day };
  const one = plan({ ...base, notices: [notice(11)] }, { db, seq: 20 }, at(13));
  assert.equal(one.messages[0].title, 'Thay đổi ở dự án của bạn');
  assert.equal(one.next.seq, 11);
  const soon = plan({ ...base, ...one.next, notices: [notice(12)] }, { db, seq: 20 }, at(14));
  assert.lengthOf(soon.messages, 0, 'mới báo cách đây một giờ');
  assert.equal(soon.next.seq, 11, 'để dành lần sau');
  const later = plan({ ...base, ...soon.next, notices: [notice(12)] }, { db, seq: 20 }, at(16, 30));
  assert.lengthOf(later.messages, 1);
  const full = plan({ ...base, day, count: MAX_A_DAY, notices: [notice(13)] }, { db, seq: 20 }, at(18));
  assert.lengthOf(full.messages, 0);
  assert.equal(plan({ ...base, ...later.next, notices: [] }, { db, seq: 30 }, at(17)).next.seq, 30, 'không có gì liên quan thì nhảy tới bản mới nhất');
  assert.equal(plan({ ...base, day: '2026-12-27', count: 3 }, { db, seq: 20 }, at(9)).next.count, 0, 'ngày mới đếm lại');
});

test('tối trước ngày đi công tác, và nhắc chấm công nếu người đó bật', () => {
  const tomorrow = L.addDays(day, 1), trip = { ...db.trips[0], id: 'c-mai', firm: true, from: tomorrow, to: L.addDays(day, 3), title: 'Khảo sát Nhà máy A', people: [{ person, role: '' }] };
  const work = { db: { ...db, trips: [...db.trips, trip], duties: [] }, seq: 20 };
  const r = plan({ ...blank, morning_on: day }, work, at(18, 10));
  assert.deepEqual(r.messages.map(m => m.title), ['Ngày mai đi công tác']);
  assert.include(r.messages[0].body, 'Khảo sát Nhà máy A');
  assert.lengthOf(plan({ ...blank, ...r.next }, work, at(19)).messages, 0, 'một lần mỗi tối');
  const weekday = L.weekday(day) >= 1 && L.weekday(day) <= 5;
  const remind = plan({ ...blank, morning_on: day, evening_on: day, remind: true }, work, at(17, 40));
  assert.deepEqual(remind.messages.map(m => m.url), weekday ? ['#cham-cong'] : []);
  const marked = { ...work, db: { ...work.db, duties: [{ id: 'd1', person, date: day, place: 'VP', shift: 'S' as const }] } };
  assert.lengthOf(plan({ ...blank, morning_on: day, evening_on: day, remind: true }, marked, at(17, 40)).messages, 0, 'đã chấm thì thôi');
  assert.lengthOf(plan({ ...blank, morning_on: day, evening_on: day }, work, at(17, 40)).messages, 0, 'không bật nhắc');
});

test('hàm push: lịch chạy phải có đúng mã, gửi thử dùng phiên của điện thoại, đăng ký đã huỷ thì báo xoá', async () => {
  const v = await newVapid(), calls: { url: string; init: RequestInit }[] = [];
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const keys = { p256dh: b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), auth: b64url(crypto.getRandomValues(new Uint8Array(16))) };
  const subs = [{ ...blank, ...keys, notices: [notice(12)] }, { ...blank, ...keys, id: 's2', endpoint: 'https://web.push.apple.com/da-huy', notices: [notice(12)] }];
  const send = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/rpc/push_work')) return Response.json({ key: v.public, site: 'https://gantto.a.workers.dev/', seq: 20, subs, db });
    if (String(url).endsWith('/rpc/push_test')) return (init.headers as Record<string, string>).Authorization === 'Bearer phien-dien-thoai' ? Response.json({ endpoint: blank.endpoint, ...keys }) : Response.json({ message: 'Không có quyền.' }, { status: 403 });
    if (String(url).endsWith('/rpc/push_done')) return new Response(null, { status: 204 });
    return new Response(null, { status: String(url).includes('da-huy') ? 410 : 201 });
  }) as typeof fetch;
  const h = handler({ url: 'https://abc.supabase.co', key: 'sb_publishable_x', secret: 'sb_secret_x', vapid: v.secret, cron: 'ma-rieng', version: '9.9.9', send, now: () => at(7, 10) });
  const base = 'https://abc.supabase.co/functions/v1/push';
  assert.deepEqual(await (await h(new Request(`${base}/version`))).json(), { version: '9.9.9', ready: true });
  assert.equal((await h(new Request(`${base}/run`, { method: 'POST', headers: { 'x-gantto-cron': 'sai' } }))).status, 403);
  assert.equal((await h(new Request(`${base}/run`, { method: 'POST' }))).status, 403);
  assert.lengthOf(calls, 0);
  assert.deepEqual(await (await h(new Request(`${base}/run`, { method: 'POST', headers: { 'x-gantto-cron': 'ma-rieng' } }))).json(), { subs: 2, sent: 1 });
  const done = JSON.parse(String(calls.find(c => c.url.endsWith('/push_done'))!.init.body)).results;
  assert.deepEqual(done.map((x: { id: string; gone?: boolean }) => [x.id, !!x.gone]), [['s1', false], ['s2', true]]);
  assert.equal(done[0].morning_on, day);
  assert.equal((calls[0].init.headers as Record<string, string>).apikey, 'sb_secret_x');
  calls.length = 0;
  assert.equal((await h(new Request(`${base}/test`, { method: 'POST' }))).status, 401);
  assert.equal((await h(new Request(`${base}/test`, { method: 'POST', headers: { authorization: 'Bearer khac' } }))).status, 400);
  assert.equal((await h(new Request(`${base}/test`, { method: 'POST', headers: { authorization: 'Bearer phien-dien-thoai' } }))).status, 200);
  assert.isTrue(calls.every(c => (c.init.headers as Record<string, string>).apikey !== 'sb_secret_x'), 'gửi thử không dùng khoá bí mật');
  const off = handler({ url: 'https://abc.supabase.co', key: 'k', secret: 's', vapid: '', cron: '', version: '9.9.9', send });
  assert.deepEqual(await (await off(new Request(`${base}/version`))).json(), { version: '9.9.9', ready: false });
  assert.equal((await off(new Request(`${base}/run`, { method: 'POST', headers: { 'x-gantto-cron': '' } }))).status, 503);
});
