// Database tự nâng cấp: chỉ chạy đúng file kế tiếp do nhà phát hành ký, và không làm đổi dữ liệu đang có.
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, assert, beforeAll, test } from 'vitest';
// @ts-expect-error script thuần JavaScript, không có khai báo kiểu
import { BASE, BY_HAND, message, read, signAll } from '../scripts/sign-db.mjs';
import { versionIn } from '../src/functions';
import { selfSteps, type Step } from '../src/install';
import { makeSeed } from '../src/seed';
import { STUBS } from './stubs';

const dir = new URL('./migrations/', import.meta.url), migrations = read(dir) as { name: string; sql: string }[];
const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${n}`, session = (n: number) => `00000000-0000-4000-9000-00000000000${n}`;
const pair = generateKeyPairSync('ed25519'), raw = (k: typeof pair.publicKey) => Buffer.from(k.export({ format: 'jwk' }).x!, 'base64url');
const LAST = migrations.at(-1)!.name, seed = makeSeed('2026-12-24');
let pg: PGlite;
const rows = async (sql: string, args: unknown[] = []) => (await pg.query<Record<string, any>>(sql, args)).rows;
const all = async () => Object.fromEntries(await Promise.all(['public.people', 'public.projects', 'public.accounts', 'private.log', 'private.migrations', 'private.snapshots'].map(async t => [t, (await rows(`select to_jsonb(x) as r from ${t} x order by to_jsonb(x)::text`)).map(r => r.r)])));

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(STUBS);
  for (const [i, m] of migrations.entries()) { await pg.exec(m.sql); if (i > 6) await pg.query('insert into private.migrations (name) values ($1)', [m.name]); }
  await pg.exec(`insert into private.migrations (name) values ('${migrations[6].name}') on conflict do nothing; delete from public.settings;`);
  for (const t of ['people', 'projects'] as const) for (const r of seed[t]) await pg.query(`insert into public.${t} select * from jsonb_populate_record(null::public.${t}, $1)`, [JSON.stringify(r)]);
  for (const [n, role] of [[1, 'admin'], [2, 'dieuphoi'], [3, 'nhanvien']] as const) {
    await pg.query('insert into auth.users values ($1, $2)', [uuid(n), `${n}@vi-du.test`]);
    await pg.query('insert into public.accounts (id, username, name, role, active, must_change) values ($1, $2, $2, $3, true, false)', [uuid(n), `${n}`, role]);
    await pg.query('insert into auth.sessions values ($1, $2)', [session(n), uuid(n)]);
  }
  await pg.exec('update public.accounts set temp_until = null; delete from private.temporary');
}, 60_000);
afterAll(() => pg.close());

const upgrade = (n: number, steps: object[]): Promise<number | string> => pg.transaction(async tx => {
  await tx.query("select set_config('test.uid', $1, true), set_config('test.jwt', $2, true)", [uuid(n), JSON.stringify({ session_id: session(n), amr: [{ method: 'password' }] })]);
  await tx.exec('set local role authenticated');
  return (await tx.query<{ r: number }>('select public.upgrade($1) as r', [JSON.stringify(steps)])).rows[0].r;
}).catch((e: Error) => e.message);
/** Ký như lúc phát hành, tiếp sau file mới nhất đang có. */
const signed = (list: { name: string; sql: string }[], key = pair.privateKey): Step[] => {
  const signatures = signAll([...migrations, ...list], key) as Record<string, string>;
  return selfSteps(LAST, { migrations: [...migrations, ...list], accounts: '', signatures })!;
};
const A = { name: '20990101000000_a', sql: "create table public.moi (id text primary key, chu text not null default 'Tiếng Việt; có dấu');\ndo $$ begin perform 1; end $$;\ninsert into public.moi (id) values ('1');" };
const B = { name: '20990102000000_b', sql: "alter table public.moi add column so int not null default 0;\nalter table public.projects add column moi text not null default '';" };

test('kiểm chữ ký Ed25519 đúng như thư viện chuẩn, sai một bit là từ chối', async () => {
  const ok = async (m: Buffer, s: Buffer, k: Buffer) => (await rows('select private.ed25519_ok($1, $2, $3) as r', [m, s, k]))[0].r;
  // Hai ví dụ trong RFC 8032, mục 7.1.
  const hex = (s: string) => Buffer.from(s, 'hex');
  assert.isTrue(await ok(hex(''), hex('e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b'), hex('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a')));
  assert.isTrue(await ok(hex('72'), hex('92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00'), hex('3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c')));
  const L = 2n ** 252n + 27742317777372353535851937790883648493n;
  for (let i = 0; i < 12; i++) {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519'), k = raw(publicKey), m = randomBytes(i * 7), s = sign(null, m, privateKey);
    assert.isTrue(await ok(m, s, k));
    const bad = Buffer.from(s);
    bad[i * 5] ^= 1 << i % 8;
    assert.isFalse(await ok(m, bad, k));
    assert.isFalse(await ok(Buffer.concat([m, Buffer.from([0])]), s, k));
    assert.isFalse(await ok(m, s, raw(pair.publicKey)));
    // Cộng thêm bậc của nhóm vào nửa sau vẫn thoả phương trình, nhưng không phải chữ ký hợp lệ.
    let v = BigInt(`0x${Buffer.from(s.subarray(32)).reverse().toString('hex')}`) + L;
    const twin = Buffer.from(s);
    for (let j = 32; j < 64; j++) { twin[j] = Number(v & 255n); v >>= 8n; }
    assert.isFalse(await ok(m, twin, k));
  }
  assert.isFalse(await ok(hex(''), hex('00'), hex('00')));
});

test('khoá trong database là khoá đang ký bộ cài', async () => {
  const { pubkey } = JSON.parse(fs.readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8')).plugins.updater;
  const key = Buffer.from(Buffer.from(pubkey, 'base64').toString().split('\n')[1], 'base64').subarray(10).toString('hex');
  assert.deepEqual(await rows("select encode(private.release_key(), 'hex') as k"), [{ k: key }]);
  assert.match(String(await upgrade(1, signed([A]))), /không đúng chữ ký/, 'khoá khác thì không chạy');
});

test('tự nâng cấp: từ chối mọi thứ không đúng, đúng thì chạy trọn và giữ nguyên dữ liệu', async () => {
  await pg.exec(`create or replace function private.release_key() returns bytea language sql immutable set search_path = '' as $$ select '\\x${raw(pair.publicKey).toString('hex')}'::bytea $$`);
  const before = await all(), [a, b] = signed([A, B]);
  assert.match(String(await upgrade(2, [a])), /Chỉ quản trị/);
  assert.match(String(await upgrade(3, [a])), /Chỉ quản trị/);
  const wrong = /không đúng chữ ký hoặc không đúng thứ tự/;
  assert.match(String(await upgrade(1, [{ ...a, sql: `${a.sql} drop table public.duties;` }])), wrong, 'sửa nội dung');
  assert.match(String(await upgrade(1, [{ ...a, name: '20990101000001_a' }])), wrong, 'đổi tên');
  assert.match(String(await upgrade(1, [b])), wrong, 'nhảy cóc');
  for (const sig of [undefined, '', 'x', `${a.sig.slice(0, -1)}g`, '0'.repeat(128)]) assert.match(String(await upgrade(1, [{ ...a, sig }])), wrong);
  assert.match(String(await upgrade(1, [{ ...a, sql: undefined }])), wrong);
  // File đã ký nhưng hỏng, hoặc làm đổi dữ liệu.
  const id = seed.projects[0].id;
  for (const [sql, why] of [['select 1/0;', /division/], [`update public.projects set note = 'x' where id = '${id}';`, /đổi 1 dòng/], ['drop table public.duties, public.assignments, public.people cascade;', /Đã dừng nâng cấp/],
    ['alter table public.projects drop column code;', /Đã dừng nâng cấp/], ["update public.accounts set active = false where role = 'dieuphoi';", /đổi 1 dòng/]] as const) assert.match(String(await upgrade(1, signed([A, { name: B.name, sql }]))), why, sql);
  assert.deepEqual(await all(), before, 'mọi lần bị từ chối đều không để lại gì');
  assert.equal(await upgrade(1, [a, b]), 2);
  assert.deepEqual(await rows('select * from public.moi'), [{ id: '1', chu: 'Tiếng Việt; có dấu', so: 0 }]);
  const after = await all();
  assert.deepEqual(after['public.projects'].map(({ moi, ...p }: Record<string, unknown>) => p), before['public.projects']);
  assert.deepEqual([after['public.people'], after['public.accounts'], after['private.log']], [before['public.people'], before['public.accounts'], before['private.log']]);
  assert.deepEqual((await rows('select kind from private.snapshots')).map(r => r.kind), ['before'], 'tự sao lưu một lần');
  assert.deepEqual(await rows('select max(name) as n from private.migrations'), [{ n: B.name }]);
  assert.equal(await upgrade(1, [a, b]), 0, 'máy khác vừa nâng cấp xong');
  assert.lengthOf(await rows('select from private.snapshots'), 1);
}, 60_000);

/* Khoá ký lộ hoặc sắp mất thì đổi như ở docs/supabase.md. */
test('thay khoá ký: file đổi khoá ký bằng khoá cũ, từ đó chỉ khoá mới dùng được', async () => {
  const next = generateKeyPairSync('ed25519');
  const C = { name: '20990105000000_doi_khoa', sql: `create or replace function private.release_key() returns bytea language sql immutable set search_path = '' as $$ select '\\x${raw(next.publicKey).toString('hex')}'::bytea $$;` };
  const D = { name: '20990106000000_d', sql: 'create table public.sau_doi_khoa (id text primary key);' }, list = [...migrations, A, B, C, D];
  const step = (m: typeof C, key: typeof pair.privateKey) => ({ ...m, sig: (signAll(list, key) as Record<string, string>)[m.name] }), wrong = /không đúng chữ ký/;
  assert.match(String(await upgrade(1, [step(C, next.privateKey)])), wrong, 'khoá mới không tự đưa mình vào được');
  assert.match(String(await upgrade(1, [step(C, pair.privateKey), step(D, pair.privateKey)])), wrong, 'khoá cũ hết tác dụng ngay sau file đổi khoá');
  assert.equal(await upgrade(1, [step(C, pair.privateKey)]), 1);
  assert.match(String(await upgrade(1, [step(D, pair.privateKey)])), wrong);
  assert.equal(await upgrade(1, [step(D, next.privateKey)]), 1);
}, 60_000);

test('biết lúc nào phải dán mã truy cập', () => {
  const by = { name: '20990103000000_c', sql: `${BY_HAND}\nselect 1;` }, list = [...migrations, A, by, { name: '20990104000000_d', sql: '' }];
  const src = { migrations: list, accounts: '', signatures: signAll(list, pair.privateKey) as Record<string, string> };
  assert.isUndefined(src.signatures[BASE]);
  assert.isUndefined(src.signatures[by.name]);
  assert.isNull(selfSteps(LAST, src), 'có file phải làm bằng tay ở giữa');
  assert.deepEqual(selfSteps(by.name, src)?.map(s => s.name), ['20990104000000_d']);
  assert.isNull(selfSteps('', src));
  assert.isNull(selfSteps(migrations.find(m => m.name < BASE)!.name, src));
  assert.isNull(selfSteps(LAST, { migrations: list, accounts: '' }), 'bản không ký');
  assert.match(message('a', 'b', 'c').toString(), /^gantto-nang-cap\na\nb\n[0-9a-f]{64}$/);
});

/* Gantto Admin so số bản để biết hàm accounts đang chạy là bản cũ. Sửa hàm đó thì tăng VERSION rồi ghi mã mới vào đây.
   Bản cũ của hàm phải chạy được với database mới. Không giữ được như vậy thì thêm file nâng cấp có dòng `-- @can-ma-truy-cap`. */
test('hàm accounts không đổi mà quên tăng số bản', () => {
  const code = fs.readFileSync(new URL('./functions/accounts/index.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.deepEqual([versionIn(code), createHash('sha256').update(code).digest('hex')], ['2', '539d21cb55094dd8e814f509ce679c98d6d84cf7c52042bfda7bf894d1cfc462']);
});

/* Lệnh gọi qua API của Supabase bị chặn nếu sửa hoặc xoá mà không có `where` (phần mở rộng safeupdate), kể cả trong file nâng cấp đã ký. Muốn sửa mọi dòng thì viết `where true`. */
const unguarded = (sql: string) => sql.replace(/--.*$|\/\*[\s\S]*?\*\//gm, '').split(';').filter(s => /\b(update\s+(only\s+)?[\w."]+(\s+(as\s+)?\w+)?\s+set|delete\s+from)\b/i.test(s) && !/\bdo\s+update\s+set\b/i.test(s) && !/\bwhere\b/i.test(s)).map(s => s.trim());
test('file nâng cấp chạy được qua API của Supabase', () => {
  assert.deepEqual(unguarded('update public.a set x = 1; delete from a; update a t set x = 2 where true; insert into a values (1) on conflict (id) do update set x = 1; create trigger t before update on a'), ['update public.a set x = 1', 'delete from a']);
  for (const m of migrations.filter(x => x.name > BASE)) assert.deepEqual(unguarded(m.sql), [], m.name);
});
