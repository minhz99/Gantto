// Nộp, tải hồ sơ, và phần chạy trên máy lưu hồ sơ. Việc dở dang được nhớ trên máy: tắt mở lại, mất mạng hoặc máy kia chưa bật thì tự làm tiếp.
import { baseName, fileError, place, safeName, type Disk } from './disk';
import { agree, dial, LinkError, pickUp, refuse, RefusedError, sendFile, takeFile, type Pipe } from './peer';
import { zipFolder } from './zipper';

export interface Doc {
  id: string; project: string; kind: 'nop' | 'cu'; name: string; size: number; ready: boolean;
  who: string; mine: boolean; at: string;
  /** Chỗ nằm trên máy lưu hồ sơ, chỉ quản trị thấy. */
  path: string;
}
export interface Docs { hub: { name: string; on: boolean; device: string } | null; list: Doc[] }
export interface Call { id: string; op: 'gui' | 'tai'; offer: string; file: string; name: string; size: number; path: string; here: boolean; project: string; company: string }

/** Những hàm của database dùng cho phần này, xem mục Hồ sơ dự án trong supabase/migrations. */
export interface DocsApi {
  docs(): Promise<Docs>;
  offerFile(project: string, name: string, size: number): Promise<string>;
  linkFile(device: string, project: string, name: string, size: number, path: string): Promise<void>;
  dropFile(id: string): Promise<void>;
  setHub(device: string, name: string): Promise<void>;
  callHub(file: string, op: Job['op'], offer: string): Promise<string>;
  callAnswer(call: string): Promise<string | null>;
  /** null là máy này không còn là máy lưu hồ sơ. */
  hubCalls(device: string): Promise<Call[] | null>;
  answerCall(device: string, call: string, answer: string): Promise<void>;
  fileDone(device: string, file: string, path: string): Promise<void>;
}

/** Một việc của máy này. `local` là file chờ gửi, hoặc nơi đang nhận. `saved` là chỗ file đã tải về. */
export interface Job { id: string; op: 'gui' | 'tai'; project: string; company: string; name: string; size: number; local: string; saved: string }
export interface Live { state: 'nen' | 'cho' | 'noi' | 'chay' | 'xong' | 'loi'; done: number; total: number; error: string }
export interface Shown { docs: Docs | null; error: string; jobs: Job[]; live: Record<string, Live>; hubError: string; /** Máy này từng là máy lưu hồ sơ, nay máy khác đã được chọn thay. */ lost: boolean }

interface Places { /** Ngăn chờ gửi của ứng dụng. */ outbox: string; /** Nơi chứa file tải về. */ downloads: string }
interface Memory { get(): string | null; set(v: string): void; /** Việc của mọi tài khoản trên máy này, vì ngăn chờ gửi dùng chung. */ all(): (string | null)[] }
interface Parts {
  api: DocsApi; disk: Disk; places: Places; memory: Memory;
  /** Khác null khi máy này là máy lưu hồ sơ. */
  hub(): { device: string; dir: string } | null;
  /** Có chỗ nào đang hiện danh sách hồ sơ hay không. */
  watching?(): boolean;
  /** Báo việc chuẩn bị file bị hỏng, vì lúc đó người dùng có thể đã sang trang khác. */
  warn?(text: string): void;
  config?: RTCConfiguration;
}

const NOW = { docs: 60_000, hub: 15_000, ask: 1500, answer: 90_000 }, WAITS = [5, 15, 60, 300];
/** Thư mục con chứa file đang nhận trên máy lưu hồ sơ. File trong đó do Gantto đặt tên bằng một mã. */
const PARTS = 'Đang nhận', PART = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.part$/, DAY = 86_400_000, KEEP_PARTS = 30 * DAY;
/** Database trả lời càng lâu thì hỏi lại danh sách càng thưa, tối đa 5 phút, kẻo mọi máy cùng hỏi làm nó chậm thêm. Có thay đổi thì vẫn được báo ngay, xem heard(). */
const restAfter = (took: number) => Math.min(Math.max(NOW.docs, took * 200), 300_000);
/** Người dùng bấm huỷ, không phải lỗi để báo. */
class Cancelled extends Error {}
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
/** Việc còn đang nén, chưa có trong danh sách chung. */
export const isTemp = (j: Job) => j.id.startsWith('moi-');
const said = fileError;

function kept(raw: string | null): Job[] {
  try {
    const v = JSON.parse(raw ?? '[]') as Job[];
    return Array.isArray(v) ? v.filter(j => j && typeof j.id === 'string' && typeof j.local === 'string' && (j.op === 'gui' || j.op === 'tai')) : [];
  } catch { return []; }
}

export function transfers({ api, disk, places, memory, hub, watching = () => true, warn, config }: Parts) {
  let shown: Shown = { docs: null, error: '', jobs: kept(memory.get()), live: {}, hubError: '', lost: false };
  let stopped = false, running = false, fails = 0, retry: ReturnType<typeof setTimeout> | undefined, preparing = 0;
  const listeners = new Set<() => void>(), waiting = new Set<() => void>(), pipes = new Set<Pipe>();
  /** Đường truyền của từng việc đang chạy, và những việc vừa bị huỷ. */
  const lines = new Map<string, Pipe>(), dropped = new Set<string>();
  const check = (id: string) => { if (dropped.has(id)) throw new Cancelled(); };
  const at = (...p: string[]) => p.join(disk.sep);
  const set = (next: Partial<Shown>) => { if (stopped) return; shown = { ...shown, ...next }; listeners.forEach(f => f()); };
  const live = (id: string, next: Partial<Live>) => set({ live: { ...shown.live, [id]: { ...{ state: 'cho', done: 0, total: 0, error: '' } as Live, ...shown.live[id], ...next } } });
  const jobs = (next: Job[]) => { memory.set(JSON.stringify(next.filter(j => !j.saved && !isTemp(j)))); set({ jobs: next }); };
  const todo = () => shown.jobs.filter(j => !j.saved && !isTemp(j));

  // ---------- Danh sách ----------

  async function refresh() {
    const at = told;
    try {
      const docs = await api.docs(), was = shown.docs?.hub?.on;
      if (at < got) return; // lượt hỏi sau đã trả lời trước, bản này cũ hơn
      set({ docs, error: '' });
      if (docs.hub?.on && !was) { fails = 0; void run(); }
      got = at;
    } catch (e) { got = -1; set({ error: said(e) }); }
  }
  /** Đã nghe bao nhiêu tin đổi danh sách, và bản đang có đã tính tới tin thứ mấy. Lệch nhau là bản đang có đã cũ. */
  let told = 0, got = -1;
  let asking = false, missed = false, opened = false, due: ReturnType<typeof setTimeout> | undefined;
  const eager = () => !!hub() || shown.jobs.some(j => !j.saved) || watching();
  /** Hỏi lại khi tới giờ hoặc được báo. Mỗi lúc một lượt: được báo dồn dập, như khi ai đó nộp nhiều file, thì gộp vào lượt kế. */
  async function keepUp() {
    if (asking) { missed = true; return; }
    asking = true;
    clearTimeout(due);
    const from = Date.now();
    await Promise.race([refresh(), pause(30_000)]); // yêu cầu bị treo thì không chờ mãi
    asking = false;
    if (stopped) return;
    const again = missed || (opened && got !== told); // vừa mở trang mà lượt đang chờ lại hỏng thì tải lại, một lần thôi
    missed = opened = false;
    if (again) return void keepUp();
    rest(restAfter(Date.now() - from));
  }
  /** Tới giờ mà không ai xem và không có việc chờ thì chỉ ghi nhận là bản đang có đã cũ, mở ra sẽ tải, xem watch(). */
  function rest(ms: number) { due = setTimeout(() => { if (eager()) void keepUp(); else { told++; rest(ms); } }, ms); }

  // ---------- Gửi và tải ----------

  async function ask({ id: file, op }: Job, offer: string): Promise<string> {
    const call = await api.callHub(file, op, offer), until = Date.now() + NOW.answer;
    let misses = 0;
    while (!stopped && Date.now() < until) {
      check(file);
      // Rớt mạng một hai nhịp thì hỏi lại, không bỏ cả cuộc gọi.
      const answer = await api.callAnswer(call).then(a => { misses = 0; return a; }, e => { if (++misses >= 3) throw e; return null; });
      if (answer) return answer;
      await new Promise<void>(r => { const end = () => { clearTimeout(t); waiting.delete(end); r(); }, t = setTimeout(end, NOW.ask); waiting.add(end); });
    }
    throw new LinkError('Máy lưu hồ sơ chưa trả lời.');
  }
  /** Tin cuối phải tới nơi rồi mới đóng. */
  const finish = async (p: Pipe) => { agree(p); await Promise.race([p.next().catch(() => {}), pause(3000)]); };

  async function sent(j: Job) {
    live(j.id, { state: 'xong', error: '' });
    jobs(shown.jobs.filter(x => x.id !== j.id));
    await disk.remove(j.local).catch(() => {});
  }

  async function work(j: Job) {
    live(j.id, { state: 'noi', error: '' });
    if (j.op === 'gui') {
      // Lần trước máy kia đã nhận đủ nhưng tin báo xong không tới nơi.
      const docs = await api.docs();
      set({ docs });
      if (docs.list.some(d => d.id === j.id && d.ready)) return sent(j);
    }
    check(j.id);
    const pipe = await dial(offer => ask(j, offer), config);
    pipes.add(pipe);
    lines.set(j.id, pipe);
    let shownAt = 0;
    const on = (done: number, total: number) => { if (done === total || Date.now() - shownAt > 200) { shownAt = Date.now(); live(j.id, { state: 'chay', done, total }); } };
    try {
      check(j.id);
      if (j.op === 'gui') {
        const src = await disk.open(j.local);
        try { await sendFile(pipe, src, on); } finally { await src.close(); }
        await sent(j);
      } else {
        await takeFile(pipe, disk, j.local, null, on);
        const dir = at(places.downloads, safeName(j.company));
        check(j.id);
        await disk.mkdir(dir);
        const saved = await place(disk, j.local, dir, safeName(j.name));
        jobs(shown.jobs.map(x => (x.id === j.id ? { ...x, saved } : x)));
        live(j.id, { state: 'xong', error: '' });
        await finish(pipe).catch(() => {});
      }
    } finally { pipes.delete(pipe); lines.delete(j.id); pipe.close(); }
  }

  /** Mỗi lúc một file. Hỏng thì thử lại thưa dần, máy lưu hồ sơ bật lại thì thử ngay. */
  async function run() {
    if (running || stopped) return;
    running = true;
    clearTimeout(retry);
    let failed = false;
    try {
      const tried = new Set<string>();
      for (let j: Job | undefined = todo()[0]; j && !stopped && shown.docs?.hub?.on; j = todo().find(x => !tried.has(x.id))) {
        tried.add(j.id);
        const { id } = j;
        try { await work(j); } catch (e) {
          if (dropped.has(id)) { await disk.remove(j.local).catch(() => {}); continue; } // file đang mở lúc bấm huỷ thì giờ mới xoá được
          failed = true;
          live(id, { state: 'loi', error: e instanceof LinkError || e instanceof RefusedError ? e.message : `Chưa chuyển được: ${said(e)}` });
        }
      }
    } finally { running = false; }
    if (stopped) return;
    if (failed) retry = setTimeout(() => void refresh().then(run), WAITS[Math.min(fails++, WAITS.length - 1)] * 1000); else fails = 0;
    // Việc thêm vào lúc đang chạy đã được vòng lặp lấy, trừ khi nó tới đúng lúc vòng lặp vừa xong.
    if (!failed && todo().length && shown.docs?.hub?.on) void run();
  }

  /** Những việc chuẩn bị hỏng, kèm cách làm tiếp. */
  const broken = new Map<string, () => Promise<void>>();
  /** Nén, chép rồi ghi tên lên database. Hỏng thì việc vẫn nằm trong danh sách kèm lý do, bấm Thử lại là làm tiếp từ chỗ hỏng. */
  async function prepare(temp: Job, verb: string, step: () => Promise<void>): Promise<void> {
    const { id } = temp, clear = async () => { set({ jobs: shown.jobs.filter(j => j.id !== id) }); await disk.remove(temp.local).catch(() => {}); };
    try { await step(); } catch (e) {
      if (dropped.has(id)) return clear();
      if (!shown.jobs.some(j => j.id === id)) set({ jobs: [...shown.jobs, temp] });
      broken.set(id, () => { live(id, { state: 'nen', error: '' }); return prepare(temp, verb, step); });
      live(id, { state: 'loi', error: said(e) });
      if (!stopped) warn?.(`Chưa ${verb} được ${temp.name}. Xem ở trang Hồ sơ, phần Đang chuyển.`);
    }
  }

  /** Những dòng đã nhận lại sau khi câu trả lời bị rớt, để hai việc giống hệt nhau không nhận cùng một dòng. */
  const claimed = new Set<string>();
  /** Ghi tên lên database. Từ lần thứ hai thì xem lại danh sách trước: lần trước có thể đã ghi xong mà câu trả lời không về tới nơi. */
  function writer() {
    let known: Set<string> | null = null;
    return async (same: (d: Doc) => boolean, write: () => Promise<string | void>): Promise<string | void> => {
      if (known) {
        const before = known, { list } = await api.docs(), made = list.find(d => !before.has(d.id) && !claimed.has(d.id) && !shown.jobs.some(j => j.id === d.id) && same(d));
        if (made) { claimed.add(made.id); return made.id; }
      }
      known ??= shown.docs && new Set(shown.docs.list.map(d => d.id));
      return write();
    };
  }

  /** Nén hỏng thì bỏ phần đã ghi, vì lần sau ghi nối vào cuối file. */
  const pack = async (from: string, to: string, key: string) => {
    try { await zipFolder(disk, from, baseName(from), to, (done, total) => { check(key); live(key, { done, total }); }); } catch (e) { await disk.remove(to).catch(() => {}); throw e; }
  };

  /** Chép hoặc nén vào ngăn chờ gửi, nên sau đó sửa, dời hay xoá bản gốc cũng không sao. */
  async function submit(project: string, company: string, from: string, folder: boolean) {
    const key = `moi-${++preparing}`, name = baseName(from) + (folder ? '.zip' : ''), local = at(places.outbox, `${crypto.randomUUID()}.gui`);
    const temp: Job = { id: key, op: 'gui', project, company, name, size: 0, local, saved: '' };
    let packed = false;
    const record = writer();
    set({ jobs: [...shown.jobs, temp] });
    live(key, { state: 'nen' });
    await prepare(temp, 'nộp', async () => {
      if (!packed) {
        await disk.mkdir(places.outbox);
        if (folder) await pack(from, local, key);
        else await disk.copy(from, local);
        packed = true;
      }
      check(key);
      const size = (await disk.stat(local))?.size ?? 0, named = safeName(name);
      const id = await record(d => d.mine && !d.ready && d.kind === 'nop' && d.project === project && d.name === named && d.size === size, () => api.offerFile(project, named, size)) as string;
      // Bấm huỷ lúc đang chờ database trả lời: gỡ dòng vừa tạo rồi dọn như huỷ lúc nén. Gỡ không được thì cũng không gửi.
      if (dropped.has(key)) await api.dropFile(id).catch(() => {});
      check(key);
      jobs(shown.jobs.map(j => (j.id === key ? { ...temp, id, name: named, size } : j)));
      live(id, { state: 'cho', total: size });
      await refresh();
      void run();
    });
  }

  async function fetchDoc(d: Doc, company: string) {
    if (todo().some(j => j.id === d.id)) return;
    dropped.delete(d.id);
    const local = at(places.downloads, `${d.id}.dang-tai`);
    await disk.mkdir(places.downloads);
    jobs([...shown.jobs.filter(j => j.id !== d.id), { id: d.id, op: 'tai', project: d.project, company, name: d.name, size: d.size, local, saved: '' }]);
    live(d.id, { state: 'cho', done: 0, total: d.size, error: '' });
    void refresh().then(run);
  }

  /** Bỏ một việc chưa xong. File đang gửi thì gỡ luôn khỏi danh sách. */
  async function cancel(j: Job) {
    if (isTemp(j)) { // phần nén tự dừng và tự dọn, đã dừng vì hỏng thì dọn ở đây
      dropped.add(j.id);
      if (broken.delete(j.id)) { set({ jobs: shown.jobs.filter(x => x.id !== j.id) }); await disk.remove(j.local).catch(() => {}); }
      return;
    }
    if (j.op === 'gui') await api.dropFile(j.id).catch(e => { if (shown.docs?.list.some(d => d.id === j.id)) throw e; });
    dropped.add(j.id);
    lines.get(j.id)?.close();
    jobs(shown.jobs.filter(x => x.id !== j.id));
    await disk.remove(j.local).catch(() => {});
    await refresh();
  }

  // ---------- Máy lưu hồ sơ ----------

  const serving = new Map<string, { pipe?: Pipe; end: Promise<void> }>(), answered = new Set<string>();

  /** Báo đã nhận xong. Mất mạng lúc này thì không biết database đã ghi hay chưa, nên phải hỏi lại chứ không được dời file đi. */
  async function settle(device: string, file: string, path: string, part: string) {
    for (let i = 0; ; i++) {
      try { return await api.fileDone(device, file, path); } catch (e) {
        const docs = await api.docs().catch(() => null), now = docs?.list.find(d => d.id === file);
        if (now?.ready && now.path === path) return;
        // Chắc chắn chưa ghi thì trả về chỗ đang nhận để lần sau gửi tiếp. Không hỏi được thì để yên: cùng lắm là thừa một bản, không bao giờ mất.
        if (i >= 4 || stopped) { if (docs) await disk.rename(path, part); throw e; }
      }
      await pause(3000);
    }
  }

  async function serve(device: string, dir: string, c: Call, before?: { pipe?: Pipe; end: Promise<void> }, mine: { pipe?: Pipe } = {}) {
    // Máy kia gọi lại nghĩa là lần trước đã hỏng: dừng hẳn lần trước để không cùng ghi một file.
    before?.pipe?.close();
    await before?.end;
    const pipe = await pickUp(c.offer, async answer => {
      try { await api.answerCall(device, c.id, answer); } catch (e) { answered.delete(c.id); throw e; } // chưa trả lời được thì lần sau trả lời lại
    }, config);
    mine.pipe = pipe;
    pipes.add(pipe);
    try {
      if (c.op === 'tai') {
        if (!c.here || !(await disk.stat(c.path).catch(() => null))) throw new RefusedError('File không còn ở chỗ cũ trên máy lưu hồ sơ.');
        const src = await disk.open(c.path);
        try { await sendFile(pipe, src); } finally { await src.close(); }
        return;
      }
      const parts = at(dir, PARTS), part = at(parts, `${c.file}.part`), home = at(dir, safeName(c.company));
      await disk.mkdir(parts);
      await takeFile(pipe, disk, part, c.size);
      await disk.mkdir(home);
      const path = await place(disk, part, home, safeName(c.name));
      await settle(device, c.file, path, part);
      await finish(pipe).catch(() => {});
    } catch (e) {
      refuse(pipe, e instanceof RefusedError ? e.message : e instanceof LinkError ? 'Đứt kết nối giữa hai máy.' : 'Máy lưu hồ sơ không ghi hoặc đọc được file.');
      if (!(e instanceof LinkError)) { set({ hubError: `${c.name}: ${said(e)}` }); await pause(500); }
    } finally { pipes.delete(pipe); pipe.close(); }
  }

  /** Xoá file nhận dở đã lâu mà danh sách không còn nhắc tới: lần nộp đã huỷ, hoặc máy tắt ngang lúc đang nén. Máy gửi giữ bản đủ tới khi nhận xong nên không mất hồ sơ nào. */
  async function sweep(device: string, dir: string) {
    const parts = at(dir, PARTS), found = (await disk.list(parts)).filter(e => !e.dir && PART.test(e.name));
    if (!found.length) return;
    const docs = await api.docs();
    // Chỉ quản trị mới thấy mã của máy lưu, và chỉ quản trị mới chắc chắn thấy đủ danh sách.
    if (docs.hub?.device !== device) return;
    const known = new Set(docs.list.map(d => d.id)), old = Date.now() - KEEP_PARTS;
    for (const e of found) {
      if (known.has(PART.exec(e.name)![1])) continue;
      const path = at(parts, e.name), s = await disk.stat(path).catch(() => null);
      if (s && s.at.getTime() < old) await disk.remove(path).catch(() => {});
    }
  }

  let looking = false, again = false, swept = 0;
  async function look() {
    const h = hub();
    if (!h || stopped) return;
    if (looking) { again = true; return; }
    looking = true;
    try {
      const calls = await api.hubCalls(h.device);
      set({ lost: !calls });
      const open = new Set(calls?.map(c => c.id));
      for (const id of answered) if (!open.has(id)) answered.delete(id); // đã trả lời xong hoặc hết hạn, không còn được hỏi tới
      for (const c of calls ?? []) {
        if (answered.has(c.id)) continue;
        answered.add(c.id);
        const mine: { pipe?: Pipe; end: Promise<void> } = { end: Promise.resolve() };
        // Nhiều người tải cùng một hồ sơ được, còn nhận thì mỗi file chỉ một lượt ghi.
        const key = c.op === 'gui' ? c.file : c.id;
        mine.end = serve(h.device, h.dir, c, serving.get(key), mine).catch(() => {}).finally(() => { if (serving.get(key) === mine) serving.delete(key); });
        serving.set(key, mine);
      }
      // Database vừa xác nhận đây là máy lưu hồ sơ. Mỗi ngày một lần là đủ, hỏng thì mai làm lại.
      if (calls && Date.now() - swept > DAY) { swept = Date.now(); void sweep(h.device, h.dir).catch(() => {}); }
    } catch { /* mất mạng thì lần sau hỏi lại */ }
    looking = false;
    if (again) { again = false; void look(); }
  }

  /** Gắn file có sẵn trên máy này vào dự án. Thư mục thì nén thành một bản trong thư mục hồ sơ. */
  async function attach(project: string, company: string, from: string, folder: boolean) {
    const h = hub();
    if (!h) throw new Error('Máy này không phải máy lưu hồ sơ.');
    // Nén ở chỗ đang nhận, xong hẳn mới đưa vào thư mục của công ty.
    const key = `moi-${++preparing}`, home = at(h.dir, safeName(company)), parts = at(h.dir, PARTS), part = at(parts, `${crypto.randomUUID()}.part`), name = safeName(`${baseName(from)}${folder ? '.zip' : ''}`);
    const temp: Job = { id: key, op: 'gui', project, company, name, size: 0, local: part, saved: '' };
    let path = folder ? '' : from;
    const record = writer();
    if (folder) { set({ jobs: [...shown.jobs, temp] }); live(key, { state: 'nen' }); }
    await prepare(temp, 'gắn', async () => {
      if (!path) {
        await disk.mkdir(parts);
        await pack(from, part, key);
        check(key);
        await disk.mkdir(home);
        path = await place(disk, part, home, name);
      }
      const s = await disk.stat(path);
      if (!s) throw new Error('Không đọc được file này.');
      await record(d => d.kind === 'cu' && d.project === project && d.path === path, () => api.linkFile(h.device, project, safeName(baseName(path)), s.size, path));
      set({ jobs: shown.jobs.filter(j => j.id !== key) });
      await refresh();
    });
  }

  // ---------- Vòng đời ----------

  /** Dọn những gì còn sót sau khi bị tắt ngang lúc đang nén. File chờ của tài khoản khác trên máy này thì để yên. */
  async function tidy() {
    const keep = new Set([...shown.jobs, ...memory.all().flatMap(kept)].map(j => baseName(j.local)));
    for (const e of await disk.list(places.outbox).catch(() => [])) if (e.name.endsWith('.gui') && !keep.has(e.name)) await disk.remove(at(places.outbox, e.name)).catch(() => {});
  }
  void tidy();
  void keepUp();
  void look();
  const looks = setInterval(() => void look(), NOW.hub);

  return {
    get: () => shown,
    /** Đang nén, gửi, nhận hay tải, hoặc nén hỏng chưa ai xem: những việc đó mở lại phần mềm là mất. Việc chờ máy kia bật lại thì không tính, vì mở lại phần mềm là tự làm tiếp. */
    busy: () => running || serving.size > 0 || shown.jobs.some(isTemp),
    subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; },
    /** Database vừa báo có thay đổi. */
    heard(kind: 'goi' | 'ho-so') {
      if (kind === 'goi') { waiting.forEach(f => f()); void look(); }
      else { told++; if (eager()) void keepUp(); }
    },
    /** Vừa mở chỗ hiện danh sách: nếu trong lúc đóng có thay đổi chưa tải thì tải ngay. */
    watch() { if (asking) opened = true; else if (got !== told) void keepUp(); },
    refresh, look, submit, fetchDoc, cancel, attach,
    clearHubError: () => set({ hubError: '' }),
    async drop(id: string) { await api.dropFile(id); await refresh(); },
    /** Thử lại ngay, không chờ tới lượt. */
    now(j: Job) {
      const redo = broken.get(j.id);
      if (redo) { broken.delete(j.id); void redo(); return; }
      fails = 0;
      void refresh().then(run);
    },
    stop() { stopped = true; clearTimeout(retry); clearTimeout(due); clearInterval(looks); waiting.forEach(f => f()); pipes.forEach(p => p.close()); },
  };
}
export type Transfers = ReturnType<typeof transfers>;
