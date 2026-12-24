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
