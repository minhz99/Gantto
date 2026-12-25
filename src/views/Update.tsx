import { useCallback, useEffect, useRef, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { offered, type Release } from '../update';
import { dmy, Modal } from '../ui';

const CHECK_MS = 3_600_000;

export function UpdateButton({ admin, unsaved }: { admin: boolean; unsaved: boolean }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<Release | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [part, setPart] = useState<number | null>(null);
  const found = useRef<Update | null>(null);
  const busy = useRef(false); // đang tải thì không hỏi lại, kẻo bỏ mất bản đang tải

  const look = useCallback(async (quiet: boolean) => {
    if (busy.current) return;
    setChecking(true);
    try {
      const [{ check }, { schemaVersion }] = await Promise.all([import('@tauri-apps/plugin-updater'), import('../cloud')]);
      const [u, schema] = await Promise.all([check({ timeout: 20_000 }), schemaVersion()]);
      if (!busy.current) {
        found.current = u;
        setNext(offered(u && { version: u.version, date: String(u.rawJson.pub_date ?? ''), schema: String(u.rawJson.schema ?? '') }, admin, schema));
        setError('');
      }
    } catch { if (!quiet) setError('Không kiểm tra được bản mới. Hãy thử lại.'); }
    setChecking(false);
  }, [admin]);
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
      await found.current.downloadAndInstall(e => {
        if (e.event === 'Started') total = e.data.contentLength ?? 0;
        else if (e.event === 'Progress') { got += e.data.chunkLength; setPart(total ? got / total : 0); }
        else setPart(1);
      });
    } catch { setPart(null); setError('Không cài được bản mới. Hãy thử lại.'); }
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
          </> : <p role="status">{checking ? 'Đang kiểm tra' : !error && 'Đây là bản mới nhất'}</p>}
          {error && <p className="warn" role="alert">{error}</p>}
        </div>
      </Modal>}
    </>
  );
}
