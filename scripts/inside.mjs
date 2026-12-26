// Mở một bản dựng để thử (có cổng điều khiển, xem try-files.mjs --config) và chạy mã ngay trong cửa sổ của nó.
import { spawn } from 'node:child_process';
import path from 'node:path';

export const PORT = 9333, TEST_FEED = 'http://127.0.0.1:9334/latest.json';
export async function open(exe) {
  const app = spawn(path.resolve(exe));
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    await new Promise(r => setTimeout(r, 1000));
    page = (await fetch(`http://127.0.0.1:${PORT}/json`).then(r => r.json(), () => [])).find(x => x.type === 'page');
  }
  if (!page) { const code = app.exitCode; app.kill(); throw new Error(`HỎNG không vào được ứng dụng (${code === null ? 'ứng dụng vẫn chạy' : `đã thoát, mã ${code}`})`); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const waiting = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result ?? m.error); };
  const evaluate = (expression, ms) => new Promise(ok => {
    const id = waiting.size + 1;
    waiting.set(id, ok); setTimeout(() => ok(null), ms);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  // Cổng mở trước khi giao diện tải xong, nên phải đợi tới lúc gọi được phần vỏ.
  const READY = `location.hostname === 'tauri.localhost' && document.readyState === 'complete' && !!window.__TAURI_INTERNALS__?.invoke`;
  let ready = false;
  for (let i = 0; i < 30 && !ready; i++) {
    ready = (await evaluate(READY, 2000))?.result?.value === true;
    if (!ready) await new Promise(r => setTimeout(r, 1000));
  }
  if (!ready) { app.kill(); throw new Error('HỎNG giao diện không tải xong'); }
  /** Chạy một hàm trong cửa sổ, trả về giá trị của nó. */
  const run = async (f, ...args) => {
    const r = await evaluate(`(${f})(...${JSON.stringify(args)})`, 30_000);
    if (!r?.result || r.exceptionDetails) throw new Error(`HỎNG ${JSON.stringify(r)}`);
    return r.result.value;
  };
  return { app, evaluate, run, close: () => app.kill() };
}
