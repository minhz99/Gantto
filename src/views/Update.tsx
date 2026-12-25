import { useCallback, useEffect, useRef, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { browse, DOWNLOAD } from '../external';
import { explain, offered, retry, type Release } from '../update';
import { dmy, Modal } from '../ui';

const CHECK_MS = 3_600_000;

/** `signedIn` sai ở các màn hình trước khi vào phần mềm: chưa hỏi được database nên ai cũng được mời cập nhật. */
export function UpdateButton({ admin, unsaved, signedIn = true }: { admin: boolean; unsaved: boolean; signedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<Release | null>(null);
  const [waiting, setWaiting] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [part, setPart] = useState<number | null>(null);
  const found = useRef<Update | null>(null);
  const busy = useRef(false); // đang tải thì không hỏi lại, kẻo bỏ mất bản đang tải

  const look = useCallback(async (quiet: boolean) => {
    if (busy.current) return;
    setChecking(true);
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const u = await retry(() => check({ timeout: 20_000 }), quiet ? [] : undefined);
      // Không hỏi được database thì vẫn cho quản trị cập nhật.
      const schema = signedIn && !admin ? await (await import('../cloud')).schemaVersion() : '';
      if (!busy.current) {
        found.current = u;
        const r = u && { version: u.version, date: String(u.rawJson.pub_date ?? ''), schema: String(u.rawJson.schema ?? '') };
        const offer = offered(r, admin || !signedIn, schema);
        setNext(offer);
        setWaiting(r && !offer ? r.version : '');
        setError('');
      }
    } catch (e) { if (!quiet) setError(`Không kiểm tra được bản mới. ${explain(e)}`); }
    setChecking(false);
  }, [admin, signedIn]);
  useEffect(() => {
    void look(true);
    const timer = setInterval(() => void look(true), CHECK_MS);
    return () => clearInterval(timer);
  }, [look]);

  /** Tải, kiểm tra chữ ký rồi chạy bộ cài. Windows đóng ứng dụng và mở lại bản mới. */
  const run = async () => {
    if (!found.current || busy.current) return;
    busy.current = true;
    setError('');
    setPart(0);
    let total = 0, got = 0;
    try {
      const update = found.current;
      const { check } = await import('@tauri-apps/plugin-updater');
      const install = (from: Update) => from.downloadAndInstall(e => {
        if (e.event === 'Started') { total = e.data.contentLength ?? 0; got = 0; setPart(0); }
        else if (e.event === 'Progress') { got += e.data.chunkLength; setPart(total ? got / total : 0); }
        else setPart(1);
      });
      // Nơi chính hỏng hẳn thì lấy cùng bản đó ở nơi dự phòng. Chữ ký vẫn được kiểm như nhau.
      await retry(() => install(update), [2000, 5000], async () => {
        const spare = await check({ timeout: 20_000, target: 'du-phong' });
        if (spare?.version !== update.version) throw new Error('Không có bản này ở nơi dự phòng.');
        await install(spare);
      });
    } catch (e) { setPart(null); setError(`Không cài được bản mới. ${explain(e)}`); }
    busy.current = false;
  };
  return (
    <>
      <button type="button" className="bell" onClick={() => { setOpen(true); void look(false); }}>Cập nhật{next && <b>{next.version}</b>}</button>
      {open && <Modal title="Cập nhật" onClose={() => setOpen(false)}>
        <div className="body update">
          <p>Đang dùng bản {__VERSION__}</p>
          {next ? <>
            <p><b>Có bản {next.version}</b>{next.date && `, phát hành ${dmy(next.date.slice(0, 10))}`}</p>
            {unsaved && <p className="warn">Còn thay đổi chưa lưu.</p>}
            {part === null
              ? <button type="button" className="primary" disabled={unsaved} onClick={() => void run()}>Cập nhật ngay</button>
              : <><progress value={part} aria-label="Đang tải" /><p role="status">{part < 1 ? `Đang tải ${Math.round(part * 100)}%` : 'Đang cài đặt'}</p></>}
          </> : <p role="status">{checking ? 'Đang kiểm tra' : waiting ? `Có bản ${waiting}, chờ quản trị nâng cấp cơ sở dữ liệu` : !error && 'Đây là bản mới nhất'}</p>}
          {error && <>
            <p className="warn" role="alert">{error}</p>
            <button type="button" onClick={() => void browse(DOWNLOAD)}>Tải bộ cài</button>
          </>}
        </div>
      </Modal>}
    </>
  );
}
