// Nối thẳng hai máy bằng WebRTC và chuyển một file qua đó. Đường truyền luôn được mã hoá.
// Hai máy tìm nhau qua database (xem call_hub() trong supabase/migrations), nên biết chắc đầu bên kia là ai. Nội dung file không đi qua đâu khác.
import type { Disk, Source } from './disk';
import { crc32 } from './zipper';

export type Message = string | ArrayBuffer;
export interface Pipe {
  send(m: Message): void;
  /** Chờ tin kế tiếp, đường truyền đứt thì báo lỗi. */
  next(): Promise<Message>;
  close(): void;
}
export class LinkError extends Error {}
/** Bên kia từ chối hoặc hỏng, kèm lý do để hiện cho người dùng. */
export class RefusedError extends Error {}

const BLOCK = 1 << 20, PIECE = 64 << 10, WINDOW = 8 << 20, SILENCE = 5 * 60_000;

/** Hàng đợi tin nhận được. */
export function inbox(silence = SILENCE) {
  const list: Message[] = [];
  let error: Error | null = null, wake: (() => void) | null = null;
  return {
    put(m: Message) { list.push(m); wake?.(); },
    fail(e: Error) { error ??= e; wake?.(); },
    async next(): Promise<Message> {
      const until = Date.now() + silence;
      while (!list.length) {
        if (error) throw error;
        if (Date.now() >= until) throw new LinkError('Máy kia không trả lời.');
        await new Promise<void>(r => { const t = setTimeout(r, until - Date.now()); wake = () => { clearTimeout(t); r(); }; });
        wake = null;
      }
      return list.shift()!;
    },
  };
}

interface Note { at?: number; size?: number; crc?: number; got?: number; ok?: boolean; error?: string }
const tell = (p: Pipe, n: Note) => p.send(JSON.stringify(n));
async function hear(p: Pipe): Promise<Note> {
  const m = await p.next();
  if (typeof m !== 'string') throw new LinkError('Máy kia gửi sai thứ tự.');
  const n = JSON.parse(m) as Note;
  if (n.error) throw new RefusedError(String(n.error).slice(0, 200));
  return n;
}
export const refuse = (p: Pipe, error: string) => { try { tell(p, { error }); } catch { /* đường truyền đã đứt */ } };
export const agree = (p: Pipe) => tell(p, { ok: true });

async function sumOf(src: Source, upto: number): Promise<number> {
  let crc = 0;
  for (let at = 0; at < upto;) {
    const data = await src.read(at, Math.min(BLOCK, upto - at));
    if (!data.length) return -1;
    crc = crc32(data, crc);
    at += data.length;
  }
  return crc;
}

type Progress = (done: number, total: number) => void;

/** Bên gửi. Bên nhận đã có một phần từ lần trước thì gửi tiếp từ đó, sau khi so lại phần đó còn đúng. */
export async function sendFile(p: Pipe, src: Source, on: Progress = () => {}) {
  const asked = await hear(p), have = Number(asked.at) || 0, before = have > 0 && have <= src.size ? await sumOf(src, have) : 0;
  let at = have > 0 && have <= src.size && before === asked.crc ? have : 0, crc = at ? before : 0, got = at;
  tell(p, { size: src.size, at });
  on(at, src.size);
  while (at < src.size) {
    const data = await src.read(at, Math.min(BLOCK, src.size - at));
    if (!data.length) throw new RefusedError('File vừa bị sửa, hãy thử lại.');
    crc = crc32(data, crc);
    for (let i = 0; i < data.length; i += PIECE) p.send(data.slice(i, i + PIECE).buffer);
    at += data.length;
    while (at - got > WINDOW) { got = (await hear(p)).got ?? got; on(got, src.size); }
  }
  tell(p, { crc });
  for (;;) {
    const n = await hear(p);
    if (n.ok) return on(src.size, src.size);
    if (n.got !== undefined) on(n.got, src.size);
  }
}

/** Bên nhận, ghi vào `part`. `size` là dung lượng đã khai trong danh sách, có thì phải đúng. Nhận đủ và đúng thì trả về, chưa báo xong cho bên gửi. */
export async function takeFile(p: Pipe, disk: Disk, part: string, size: number | null, on: Progress = () => {}): Promise<number> {
  let total = (await disk.stat(part))?.size ?? 0, crc = 0;
  if (total) { const src = await disk.open(part); try { crc = await sumOf(src, total); } finally { await src.close(); } }
  tell(p, { at: total, crc });
  const head = await hear(p), whole = Number(head.size);
  if (!Number.isSafeInteger(whole) || whole < 0 || (size !== null && whole !== size)) throw new RefusedError('Dung lượng file không đúng như đã khai.');
  if (head.at !== total) {
    if (head.at !== 0) throw new LinkError('Máy kia gửi sai thứ tự.');
    await disk.remove(part);
    total = 0;
    crc = 0;
  }
  if (!whole) await disk.append(part, new Uint8Array());
  on(total, whole);
  let held: Uint8Array[] = [], n = 0;
  while (total < whole) {
    const m = await p.next();
    if (typeof m === 'string') { const { error } = JSON.parse(m) as Note; throw error ? new RefusedError(error.slice(0, 200)) : new LinkError('Máy kia gửi sai thứ tự.'); }
    held.push(new Uint8Array(m));
    n += m.byteLength;
    if (!m.byteLength || total + n > whole) throw new RefusedError('Máy kia gửi quá dung lượng đã khai.');
    if (n < BLOCK && total + n < whole) continue;
    const data = new Uint8Array(n);
    let at = 0;
    for (const h of held) { data.set(h, at); at += h.length; }
    crc = crc32(data, crc);
    await disk.append(part, data);
    total += n;
    held = [];
    n = 0;
    tell(p, { got: total });
    on(total, whole);
  }
  if ((await hear(p)).crc !== crc) { await disk.remove(part); throw new LinkError('File nhận được không khớp, sẽ gửi lại.'); }
  return whole;
}

// ---------- WebRTC ----------

/** Chỉ để mỗi máy biết địa chỉ của mình nhìn từ internet, khi hai máy khác mạng. Không nhận nội dung nào. */
const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
const GATHER = 4000, OPEN = 30_000;

/** Gom đủ địa chỉ rồi mới gửi một lần, thay vì gửi lắt nhắt qua database. */
const gathered = (pc: RTCPeerConnection) => new Promise<string>(done => {
  const end = () => { clearTimeout(t); done(pc.localDescription?.sdp ?? ''); };
  const t = setTimeout(end, GATHER);
  if (pc.iceGatheringState === 'complete') return end();
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') end(); });
});
const CUT = 'Đứt kết nối giữa hai máy.', BLOCKED = 'Không nối thẳng được tới máy lưu hồ sơ từ mạng này.';

function pipeOf(pc: RTCPeerConnection, ch: RTCDataChannel): Promise<Pipe> {
  const box = inbox();
  ch.binaryType = 'arraybuffer';
  ch.onmessage = e => box.put(e.data as Message);
  ch.onclose = () => box.fail(new LinkError(CUT));
  pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') { box.fail(new LinkError(CUT)); pc.close(); } });
  const pipe: Pipe = { send: m => { if (ch.readyState !== 'open') throw new LinkError(CUT); ch.send(m as ArrayBuffer); }, next: box.next, close: () => { box.fail(new LinkError(CUT)); pc.close(); } };
  if (ch.readyState === 'open') return Promise.resolve(pipe);
  return new Promise((ok, no) => {
    const t = setTimeout(() => { pc.close(); no(new LinkError(BLOCKED)); }, OPEN);
    ch.onopen = () => { clearTimeout(t); ok(pipe); };
    pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') { clearTimeout(t); no(new LinkError(BLOCKED)); } });
  });
}

/** Máy gọi. `ask` gửi lời chào qua database rồi chờ máy kia trả lời. */
export async function dial(ask: (offer: string) => Promise<string>, config = ICE): Promise<Pipe> {
  const pc = new RTCPeerConnection(config);
  try {
    const ch = pc.createDataChannel('ho-so');
    await pc.setLocalDescription(await pc.createOffer());
    await pc.setRemoteDescription({ type: 'answer', sdp: await ask(await gathered(pc)) });
    return await pipeOf(pc, ch);
  } catch (e) { pc.close(); throw e; }
}

/** Máy được gọi. */
export async function pickUp(offer: string, reply: (answer: string) => Promise<void>, config = ICE): Promise<Pipe> {
  const pc = new RTCPeerConnection(config);
  try {
    const channel = new Promise<Pipe>((ok, no) => {
      const t = setTimeout(() => no(new LinkError(BLOCKED)), OPEN + GATHER);
      pc.ondatachannel = e => { clearTimeout(t); pipeOf(pc, e.channel).then(ok, no); };
    });
    channel.catch(() => {});
    await pc.setRemoteDescription({ type: 'offer', sdp: offer });
    await pc.setLocalDescription(await pc.createAnswer());
    await reply(await gathered(pc));
    return await channel;
  } catch (e) { pc.close(); throw e; }
}
