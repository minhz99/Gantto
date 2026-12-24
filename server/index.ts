// Máy chủ của phần mềm. Cấu hình bằng biến môi trường: PORT, HOST, DATA_DIR, TRUST_PROXY=1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { Database } from './database';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const BACKUPS = path.join(DATA, 'backups');
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || 'localhost';
const KEEP_BACKUPS = 14;

fs.mkdirSync(BACKUPS, { recursive: true });
const db = new Database(path.join(DATA, 'qlda.db'));

/** Mỗi ngày một bản, giữ 14 bản gần nhất. */
function backup() {
  try {
    const file = path.join(BACKUPS, `qlda-${new Date().toISOString().slice(0, 10)}.db`);
    if (!fs.existsSync(file)) {
      fs.rmSync(`${file}.tmp`, { force: true });
      db.backup(`${file}.tmp`);
      fs.renameSync(`${file}.tmp`, file);
    }
    const old = fs.readdirSync(BACKUPS).filter(f => /^qlda-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -KEEP_BACKUPS);
    for (const f of old) fs.rmSync(path.join(BACKUPS, f), { force: true });
  } catch (e) { console.error('Không sao lưu được:', e); }
}
backup();
setInterval(backup, 60 * 60_000).unref();

const app = createApp({ db, dist: path.join(ROOT, 'dist'), trustProxy: process.env.TRUST_PROXY === '1' });
app.on('error', e => { console.error(e.message); process.exit(1); });
app.listen(PORT, HOST, () => console.log(`Máy chủ đang chạy ở cổng ${PORT}. Dữ liệu: ${DATA}`));
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(sig, () => { void app.stop().then(() => { db.close(); process.exit(0); }); });
}
