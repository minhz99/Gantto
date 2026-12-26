// Chạy trên máy Windows của GitHub: mở ứng dụng vừa cài, thử quyền đọc ghi file và WebRTC ngay bên trong nó.
// node scripts/try-files.mjs --config <file> [cấu hình gốc]   ghi cấu hình của bản để thử: như bản thật, thêm cổng điều khiển và nơi cập nhật giả
// node scripts/try-files.mjs <đường dẫn .exe>   mở bản đó và thử
import fs from 'node:fs';
import path from 'node:path';
import { open, PORT, TEST_FEED } from './inside.mjs';

if (process.argv[2] === '--config') {
  const [w] = JSON.parse(fs.readFileSync(process.argv[4] ?? 'src-tauri/tauri.conf.json', 'utf8')).app.windows;
  fs.writeFileSync(process.argv[3], JSON.stringify({ app: { windows: [{ ...w, additionalBrowserArgs: `${w.additionalBrowserArgs} --remote-debugging-port=${PORT}` }] },
    plugins: { updater: { endpoints: [TEST_FEED], dangerousInsecureTransportProtocol: true } } })); // cho scripts/try-handover.mjs
  process.exit(0);
}
const outside = path.join(process.env.USERPROFILE, 'ngoai-quyen.txt');
fs.writeFileSync(outside, 'bí mật');
const app = await open(process.argv[2]);

async function inside(outside) {
  const call = window.__TAURI_INTERNALS__.invoke, out = [];
  const ok = (what, yes, more = '') => out.push([!!yes, what, String(more)]);
  const refused = async (what, p) => p.then(() => ok(what, false, 'lại được phép'), e => ok(what, /forbidden|not allowed|cannot traverse directory/i.test(String(e)), e));
  const write = (p, data, options) => call('plugin:fs|write_file', data, { headers: { path: encodeURIComponent(p), options: JSON.stringify(options) } });
  // BaseDirectory: 7 là Tải xuống, 15 là AppLocalData.
  const downloads = await call('plugin:path|resolve_directory', { directory: 7 }), local = await call('plugin:path|resolve_directory', { directory: 15 });
  ok('biết thư mục Tải xuống và ngăn của ứng dụng', /Downloads$/i.test(downloads) && /vn\.quanlyduan\.app$/i.test(local), `${downloads} | ${local}`);
  for (const dir of [`${downloads}\\Gantto\\Công ty Thử`, `${local}\\cho-gui`]) {
    const a = `${dir}\\thử.part`, b = `${dir}\\thử.zip`;
    try {
      await call('plugin:fs|mkdir', { path: dir, options: { recursive: true } });
      if (await call('plugin:fs|exists', { path: b })) await call('plugin:fs|remove', { path: b });
      await write(a, new Uint8Array([1, 2, 3]), { append: true });
      await write(a, new Uint8Array(3_000_000).fill(4), { append: true });
      const w = await call('plugin:fs|open', { path: a, options: { write: true } });
      await call('plugin:fs|seek', { rid: w, offset: 1, whence: 0 });
      await call('plugin:fs|write', { rid: w, data: [9] });
      await call('plugin:resources|close', { rid: w });
      await call('plugin:fs|rename', { oldPath: a, newPath: b });
      await call('plugin:fs|copy_file', { fromPath: b, toPath: a });
      const r = await call('plugin:fs|open', { path: a, options: { read: true } }), s = await call('plugin:fs|fstat', { rid: r });
      const got = new Uint8Array(await call('plugin:fs|read', { rid: r, len: 4 }));
      await call('plugin:resources|close', { rid: r });
      const names = (await call('plugin:fs|read_dir', { path: dir })).map(x => x.name);
      await call('plugin:fs|remove', { path: a });
      ok(`đọc ghi trong ${dir}`, s.size === 3_000_003 && [...got.slice(0, 4)].join() === '1,9,3,4' && names.includes('thử.zip'), `${s.size} ${got} ${names}`);
    } catch (e) { ok(`đọc ghi trong ${dir}`, false, e); }
  }
  await refused('không đọc được file ngoài', call('plugin:fs|open', { path: outside, options: { read: true } }));
  await refused('không ghi được file ngoài', write(outside, new Uint8Array([1]), {}));
  await refused('không ra ngoài bằng ..', call('plugin:fs|open', { path: `${downloads}\\Gantto\\..\\..\\ngoai-quyen.txt`, options: { read: true } }));
  await refused('không đọc được dữ liệu đăng nhập của ứng dụng', call('plugin:fs|read_dir', { path: `${local}\\EBWebView` }));

  const a = new RTCPeerConnection(), b = new RTCPeerConnection(), found = [];
  a.onicecandidate = e => { if (e.candidate) { found.push(e.candidate.candidate); void b.addIceCandidate(e.candidate); } };
  b.onicecandidate = e => { if (e.candidate) void a.addIceCandidate(e.candidate); };
  const ch = a.createDataChannel('x'), heard = new Promise(r => { b.ondatachannel = e => { e.channel.onmessage = m => r(m.data); }; });
  ch.onopen = () => ch.send('chào');
  await a.setLocalDescription(); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(); await a.setRemoteDescription(b.localDescription);
  const said = await Promise.race([heard, new Promise(r => setTimeout(() => r('hết giờ'), 15000))]);
  ok('hai đầu WebRTC nối được', said === 'chào', said);
  ok('dùng địa chỉ mạng nội bộ thật, không qua tên .local', found.length && found.every(c => !c.includes('.local')), found.join(' | '));
  ok('hỏi được Supabase có tạm dừng không', await call('asleep', { project: 'khong hop le' }).catch(String) === false && await call('asleep', { project: 'abcdefghijklmnopqrst' }).catch(String) === false);
  const fresh = () => call('never_started').catch(String);
  const before = await fresh();
  await call('plugin:autostart|enable'); const on = await fresh();
  await call('plugin:autostart|disable'); const off = await fresh();
  ok('máy mới thì chưa từng đặt mở cùng Windows, bật rồi thì đã đặt', before === true && on === false, `${before} ${on}`);
  ok('đã tự tắt mở cùng Windows thì còn dấu', off === false, off);
  return out;
}
const said = await app.evaluate(`(${inside})(${JSON.stringify(outside)})`, 60_000);
app.close();
if (!Array.isArray(said?.result?.value)) { console.log(JSON.stringify(said)); throw new Error('HỎNG không chạy được phép thử'); }
let bad = 0;
for (const [yes, what, more] of said.result.value) { console.log(yes ? 'OK  ' : 'HỎNG', what, yes ? '' : more); if (!yes) bad++; }
process.exit(bad ? 1 : 0);
