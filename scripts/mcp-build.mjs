// Gói hàm mcp (src/mcp/main.ts) và hàm push (src/push/main.ts), mỗi hàm cùng mọi phần nó dùng thành một file JavaScript, để đưa lên Supabase qua Management API.
// Dùng ở scripts/mcp.mjs và trong bản dựng Gantto Admin (vite.config.ts), để Gantto Admin tự cài được hàm.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));

async function bundle(entry, name) {
  const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const out = await build({
    root, configFile: false, logLevel: 'warn', define: { __VERSION__: JSON.stringify(version) },
    ssr: { noExternal: true, target: 'webworker' },
    build: { ssr: entry, write: false, target: 'es2022', minify: false, rollupOptions: { output: { entryFileNames: 'index.js', format: 'es' } } },
  });
  const chunks = (Array.isArray(out) ? out : [out]).flatMap(o => o.output).filter(c => c.type === 'chunk');
  if (chunks.length !== 1) throw new Error(`Hàm ${name} phải gói được thành đúng một file.`);
  const code = chunks[0].code;
  if (/\bfrom\s+["'](?!\.)/.test(code) || /\brequire\(/.test(code)) throw new Error(`Bản dựng hàm ${name} còn trỏ tới thư viện ngoài, Supabase sẽ không chạy được.`);
  return code;
}

export const bundleMcp = () => bundle('src/mcp/main.ts', 'mcp');
export const bundlePush = () => bundle('src/push/main.ts', 'push');
