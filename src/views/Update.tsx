import { useCallback, useEffect, useRef, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { rememberWindow } from '../desktop';
import { hasDraft } from '../draft';
import { browse, RELEASES } from '../external';
import { personal, store, stored } from '../personal';
import { EVENTS, holding, quietClock } from '../quiet';
import release from '../release.json';
import { automatic, explain, lines, offered, retry, sorted, type Release } from '../update';
import { today } from '../logic';
import { dmy, Modal } from '../ui';

const CHECK_MS = 3_600_000, IDLE_LOOK_MS = 30_000;
/** Bản đã tự cài một lần trên máy này. */
const TRIED = 'quan-ly-du-an/tu-cap-nhat';
/** Bản mới nhất mà máy này đã xem ghi chú. */
const SEEN = 'quan-ly-du-an/ghi-chu-da-xem';
/** latest.json có riêng bộ cài cho từng ứng dụng, tên do scripts/release.mjs ghi. */
const MAIN = __EDITION__ === 'admin' ? { target: 'admin' } : {}, SPARE = { target: __EDITION__ === 'admin' ? 'admin-du-phong' : 'du-phong' };
/** Người dùng đang gõ hoặc đang mở biểu mẫu thì không chen ngang. */
const working = () => !!document.querySelector('dialog[open]') || (document.activeElement?.matches('input, textarea, select') ?? false);
/** Đã lâu không ai dùng thì con trỏ nằm trong ô tìm kiếm không sao, chỉ giữ lại những gì đang nhập dở. Màn hình khoá không phải biểu mẫu, ghi chú bản mới cũng vậy: máy lưu hồ sơ không có ai ngồi trước để đóng. */
export const drafting = () => hasDraft() || !!document.querySelector('dialog[open]:not(.lock, :has(.whats-new)), [data-unsaved]') || !!(document.activeElement?.closest('form:not(.lock form)') && (document.activeElement as HTMLInputElement).value);

export function Notes({ list = [] }: { list?: string[] }) {
  const { news, fixes } = sorted(list);
  const part = (title: string, items: string[]) => items.length > 0 && <section className="release-notes"><h3>{title}</h3><ul>{items.map(x => <li key={x}>{x}</li>)}</ul></section>;
  return <>{part('Có gì trong bản này', news)}{part('Sửa lỗi', fixes)}</>;
}

/** Máy chưa vào công ty nào là vừa cài, không phải vừa cập nhật, nên coi như đã xem. */
export const skipNotes = () => store(SEEN, __VERSION__);
/** Vừa cập nhật xong thì hiện ghi chú một lần. Đóng rồi mới tính là đã xem, vì máy có thể tự cập nhật lúc không có ai. */
export function WhatsNew() {
  const [open, setOpen] = useState(() => stored(SEEN) !== __VERSION__);
  return open && <Modal title={`Đã cập nhật lên bản ${__VERSION__}`} onClose={() => { skipNotes(); setOpen(false); }}>
    <div className="body whats-new"><Notes list={release.notes} /></div>
  </Modal>;
}

/** Đã vào phần mềm thì nút chỉ hiện khi có bản mới; `ask` tăng là người dùng bấm kiểm tra trong Cài đặt. `signedIn` sai ở các màn hình trước khi vào phần mềm: chưa hỏi được database nên ai cũng được mời cập nhật. */
export function UpdateButton({ admin, unsaved, signedIn = true, ask = 0 }: { admin: boolean; unsaved: boolean; signedIn?: boolean; ask?: number }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<Release | null>(null);
  const [waiting, setWaiting] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [part, setPart] = useState<number | null>(null);
  const found = useRef<Update | null>(null);
  /** Bản đã hoặc đang tải sẵn. `done` cho biết tải được không. */
  const ahead = useRef<{ version: string; done: Promise<boolean> } | null>(null);
  /** Bản đã tải xong và được tự cài, đang chờ lúc rảnh. */
  const ready = useRef('');
  /** Lần kiểm tra đầu, ngay sau khi vào phần mềm, thì cài luôn không chờ rảnh. */
  const opening = useRef(true);
  const pending = useRef(unsaved);
  useEffect(() => { pending.current = unsaved; }, [unsaved]);
  /** Người dùng đóng hộp thoại lúc đang tải nghĩa là để sau: có thể họ đang gõ ở chỗ khác. */
  const closed = useRef(false);
  // Bấm ở màn hình "Đang mở…" rồi vào được phần mềm: hộp thoại đã mất nên cũng là để sau.
  useEffect(() => () => { closed.current = true; }, []);
  const busy = useRef(false); // đang tải thì không hỏi lại, kẻo bỏ mất bản đang tải

  const byItself = async (version: string, done: Promise<boolean>) => {
    closed.current = false;
    busy.current = true;
    setPart(0);
    setOpen(true);
    try {
      // Tải hỏng, hoặc người dùng đã đóng hộp thoại, thì vào làm việc bình thường, nút Cập nhật vẫn còn đó.
      if (await done && !closed.current && !pending.current && !holding()) {
        await rememberWindow().catch(() => {});
        store(TRIED, version);
        setPart(1);
        await found.current?.install();
        return;
      }
      setOpen(false);
    } catch (e) { setError(`Không cài được bản mới. ${explain(e)}`); }
    setPart(null);
    busy.current = false;
  };
  const look = useCallback(async (quiet: boolean) => {
    if (busy.current) return;
    setChecking(true);
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const u = await retry(() => check({ timeout: 20_000, ...MAIN }), quiet ? [] : undefined);
      // Không hỏi được database thì vẫn cho quản trị cập nhật.
      const schema = signedIn && u ? await (await import('../cloud')).schemaVersion().catch(e => { if (admin) return ''; throw e; }) : '';
      if (!busy.current) {
        if (!u || ahead.current?.version !== u.version) { found.current = u; ahead.current = null; }
        const r = u && { version: u.version, date: String(u.rawJson.pub_date ?? ''), schema: String(u.rawJson.schema ?? ''), self: String(u.rawJson.self ?? ''), notes: lines(u.body) };
        const offer = offered(r, admin || !signedIn, schema);
        setNext(offer);
        if (u && offer && signedIn && !ahead.current && personal().download) {
          let total = 0, got = 0;
          const done = u.download(e => {
            if (e.event === 'Started') total = e.data.contentLength ?? 0;
            else if (e.event === 'Progress') got += e.data.chunkLength;
            if (busy.current) setPart(total ? got / total : 0);
          }).then(() => true, () => { if (ahead.current?.version === u.version) ahead.current = null; return false; });
          ahead.current = { version: u.version, done };
        }
        setWaiting(r && !offer ? r.version : '');
        setError('');
        ready.current = '';
        if (offer && signedIn && ahead.current && automatic(offer, admin, schema, __SCHEMA__, stored(TRIED))) {
          const { version, done } = ahead.current;
          if (opening.current && !pending.current && !working() && !holding()) void byItself(version, done);
          else void done.then(ok => { if (ok && ahead.current?.version === version) ready.current = version; });
        }
        opening.current = false;
      }
    } catch (e) { if (!quiet) setError(`Không kiểm tra được bản mới. ${explain(e)}`); }
    setChecking(false);
  }, [admin, signedIn]);
  useEffect(() => {
    void look(true);
    const timer = setInterval(() => void look(true), CHECK_MS);
    return () => clearInterval(timer);
  }, [look]);

  // Bản ra lúc đang dùng thì chờ tới khi không ai dùng nữa rồi tự cài.
  useEffect(() => {
    if (!signedIn) return;
    const clock = quietClock(Date.now()), used = () => clock.use(Date.now());
    const timer = setInterval(() => {
      const quiet = clock.look(Date.now()), version = ready.current;
      if (!quiet || !version || busy.current || ahead.current?.version !== version || stored(TRIED) === version || !personal().download || pending.current || holding() || drafting()) return;
      void byItself(version, ahead.current.done);
    }, IDLE_LOOK_MS);
    EVENTS.forEach(e => addEventListener(e, used, { capture: true, passive: true }));
    return () => { clearInterval(timer); EVENTS.forEach(e => removeEventListener(e, used, { capture: true })); };
  }, [signedIn]);

  useEffect(() => { if (ask) { closed.current = false; setOpen(true); void look(false); } }, [ask, look]);

  /** Tải, kiểm tra chữ ký rồi chạy bộ cài. Windows đóng ứng dụng và mở lại bản mới. Đóng hộp thoại lúc đang tải thì bản đã tải được giữ lại, bấm Cập nhật ngay lần nữa là cài luôn. */
  const run = async () => {
    if (!found.current || busy.current) return;
    busy.current = true;
    closed.current = false;
    setError('');
    setPart(0);
    let total = 0, got = 0;
    try {
      const { version } = found.current;
      if (!await ahead.current?.done) {
        const { check } = await import('@tauri-apps/plugin-updater');
        const load = async (from: Update) => {
          await from.download(e => {
            if (e.event === 'Started') { total = e.data.contentLength ?? 0; got = 0; setPart(0); }
            else if (e.event === 'Progress') { got += e.data.chunkLength; setPart(total ? got / total : 0); }
          });
          found.current = from;
        };
        // Nơi chính hỏng hẳn thì lấy cùng bản đó ở nơi dự phòng. Chữ ký vẫn được kiểm như nhau.
        await retry(() => load(found.current!), [2000, 5000], async () => {
          const spare = await check({ timeout: 20_000, ...SPARE });
          if (spare?.version !== version) throw new Error('Không có bản này ở nơi dự phòng.');
          await load(spare);
        });
        ahead.current = { version, done: Promise.resolve(true) };
      }
      if (!closed.current) {
        await rememberWindow().catch(() => {});
        setPart(1);
        await found.current.install();
        return;
      }
      setPart(null);
    } catch (e) { setPart(null); setError(`Không cài được bản mới. ${explain(e)}`); }
    busy.current = false;
  };
  return (
    <>
      {(next || !signedIn) && <button type="button" className="bell" onClick={() => { closed.current = false; setOpen(true); void look(false); }}>Cập nhật{next && <b>{next.version}</b>}</button>}
      {open && <Modal title="Cập nhật" onClose={() => { closed.current = true; setOpen(false); }}>
        <div className="body update">
          <p>Đang dùng bản {__VERSION__}</p>
          {next ? <>
            <p><b>Có bản {next.version}</b>{next.date && `, phát hành ${dmy(today(new Date(next.date)))}`}</p>
            <Notes list={next.notes} />
            {unsaved && <p className="warn">Còn thay đổi chưa lưu.</p>}
            {part === null
              ? <button type="button" className="primary" disabled={unsaved} onClick={() => void run()}>Cập nhật ngay</button>
              : <><progress value={part} aria-label="Đang tải" /><p role="status">{part < 1 ? `Đang tải ${Math.round(part * 100)}%` : 'Đang cài đặt'}</p></>}
          </> : <p role="status">{checking ? 'Đang kiểm tra' : waiting ? `Có bản ${waiting}, chờ quản trị nâng cấp cơ sở dữ liệu` : !error && 'Đây là bản mới nhất'}</p>}
          {error && <>
            <p className="warn" role="alert">{error}</p>
            <button type="button" onClick={() => void browse(RELEASES)}>Tải bộ cài</button>
          </>}
        </div>
      </Modal>}
    </>
  );
}
