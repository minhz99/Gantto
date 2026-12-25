import fs from 'node:fs';
import { assert, test } from 'vitest';

const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));

test('ứng dụng .exe chỉ nối được tới đúng dự án Supabase, và repo chỉ có khoá công khai', () => {
  const { url, key } = read('../supabase/project.json');
  const csp = read('./tauri.conf.json').app.security.csp;
  assert.deepEqual(csp['connect-src'].split(' ').filter((s: string) => /supabase/.test(s)), [url, url.replace('https', 'wss')]);
  assert.notMatch(JSON.stringify(csp), /unsafe|\*/);
  assert.match(key, /^sb_publishable_/);
});

test('cập nhật chỉ lấy từ kho riêng của dự án, có khoá kiểm chữ ký, giao diện không có quyền nào khác', () => {
  const conf = read('./tauri.conf.json'), { pubkey, endpoints } = conf.plugins.updater;
  assert.deepEqual(endpoints, [`${read('../supabase/project.json').url}/storage/v1/object/authenticated/ban-cai/latest.json`]);
  assert.match(Buffer.from(pubkey, 'base64').toString(), /^untrusted comment: minisign public key/);
  assert.isTrue(conf.bundle.createUpdaterArtifacts);
  assert.deepEqual(read('./capabilities/default.json').permissions, ['updater:default']);
  assert.equal(conf.version, read('../package.json').version);
});
