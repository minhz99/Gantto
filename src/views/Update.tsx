import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../backend';
import { newer, readInstaller, type Installer, type Release } from '../update';
import { dmy, Field, Modal } from '../ui';

const CHECK_MS = 3_600_000;
const cloud = () => import('../cloud');
const said = (e: unknown, other: string) => (e instanceof ApiError ? e.message : other);

/** Tải bản mới, kiểm tra chữ ký rồi chạy bộ cài. Windows đóng ứng dụng và mở lại bản mới. */
async function install(progress: (part: number) => void) {
  const [{ invoke }, { Update }, { updateSource }] = await Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/plugin-updater'), cloud()]);
  const { url, headers } = await updateSource();
  const rid = await invoke<number | null>('find_update', { url, headers });
  if (rid === null) throw new ApiError(422, 'Chưa tải được bản mới. Hãy thử lại sau ít phút.');
  let total = 0, got = 0;
  // Chỉ cần mã tham chiếu, các trường còn lại để hiển thị.
  await new Update({ rid, currentVersion: __VERSION__, version: '', rawJson: {} }).downloadAndInstall(e => {
    if (e.event === 'Started') total = e.data.contentLength ?? 0;
    else if (e.event === 'Progress') { got += e.data.chunkLength; progress(total ? got / total : 0); }
    else progress(1);
  }, { headers });
}

export function UpdateButton({ admin, unsaved }: { admin: boolean; unsaved: boolean }) {
  const [open, setOpen] = useState(false);
  const [release, setRelease] = useState<Release | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [part, setPart] = useState<number | null>(null);

  const look = useCallback(async (quiet: boolean) => {
    setChecking(true);
    try { setRelease(await (await cloud()).latestRelease()); setError(''); } catch (e) { if (!quiet) setError(said(e, 'Không kiểm tra được bản mới.')); }
    setChecking(false);
  }, []);
  useEffect(() => {
    void look(true);
    const timer = setInterval(() => void look(true), CHECK_MS);
    return () => clearInterval(timer);
  }, [look]);

  const next = release && newer(release.version, __VERSION__) ? release : null;
  const run = async () => {
    setError('');
    setPart(0);
    try { await install(setPart); } catch (e) { setPart(null); setError(said(e, 'Không cài được bản mới. Hãy thử lại.')); }
  };
  return (
    <>
      <button type="button" className="bell" onClick={() => { setOpen(true); void look(false); }}>Cập nhật{next && <b>{next.version}</b>}</button>
      {open && <Modal title="Cập nhật" onClose={() => setOpen(false)}>
        <div className="body update">
          <p>Đang dùng bản {__VERSION__}</p>
          {next ? <>
            <p><b>Có bản {next.version}</b>, phát hành {dmy(next.pub_date.slice(0, 10))}</p>
            {unsaved && <p className="warn">Còn thay đổi chưa lưu.</p>}
            {part === null
              ? <button type="button" className="primary" disabled={unsaved} onClick={() => void run()}>Tải và cài đặt</button>
              : <><progress value={part} aria-label="Đang tải" /><p role="status">{part < 1 ? `Đang tải ${Math.round(part * 100)}%` : 'Đang cài đặt'}</p></>}
          </> : <p role="status">{checking ? 'Đang kiểm tra' : !error && 'Đây là bản mới nhất'}</p>}
          {error && <p className="warn" role="alert">{error}</p>}
          {admin && part === null && <Publish current={release} onDone={setRelease} />}
        </div>
      </Modal>}
    </>
  );
}

function Publish({ current, onDone }: { current: Release | null; onDone: (r: Release) => void }) {
  const [file, setFile] = useState<Installer | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState('');
  const pick = async (f: File | undefined) => {
    setFile(null); setMsg(''); setBad('');
    if (!f) return;
    const read = await f.arrayBuffer().then(readInstaller).catch(() => null);
    if (!read) setBad('Tệp này không phải gói bộ cài tải từ GitHub.');
    else if (current && newer(current.version, read.version)) setBad(`Bản ${read.version} cũ hơn bản đang phát hành.`);
    else setFile(read);
  };
  const send = async () => {
    if (!file) return;
    setBusy(true); setBad('');
    try {
      onDone(await (await cloud()).publishRelease(file));
      setMsg(`Đã phát hành bản ${file.version}`);
      setFile(null);
    } catch (e) { setBad(said(e, 'Không đăng được bản mới.')); }
    setBusy(false);
  };
  return (
    <section>
      <h3>Phát hành bản mới</h3>
      <Field label="Gói bộ cài (.zip)"><input type="file" accept=".zip" disabled={busy} onChange={e => void pick(e.target.files?.[0])} /></Field>
      {file && <button type="button" className="primary" disabled={busy} onClick={() => void send()}>{busy ? 'Đang đăng' : `Phát hành bản ${file.version} cho mọi máy`}</button>}
      {msg && <p role="status">{msg}</p>}
      {bad && <p className="warn" role="alert">{bad}</p>}
    </section>
  );
}
