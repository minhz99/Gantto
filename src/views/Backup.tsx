import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CLOUD, DESKTOP, type Snapshot } from '../backend';
import { checked, companyOf, FILE_TYPES, openBackup, type Restored, type Staff } from '../backup';
import { download } from '../download';
import { fileName, folder, forgetFolder, pickFolder, saveToFolder, sealNow } from '../folder';
import { today } from '../logic';
import { backend, replaceAll, useStore } from '../store';
import type { Db } from '../types';
import { dmy, Field, Modal } from '../ui';
import { keyId, type BackupKey } from '../vault';
import { LoadError, useSubmit } from './Gate';
import { RecoveryKey } from './RecoveryKey';

/** Câu báo nằm ở phần vừa bấm, kẻo khuất khi hộp đã cuộn. `dau` là đầu hộp. */
type Place = 'dau' | 'khoa' | 'file';
const KINDS: Record<Snapshot['kind'], string> = { auto: 'Tự động', manual: 'Tự bấm', before: 'Trước khi khôi phục' };
/** Dữ liệu đang chờ xác nhận để thay cho dữ liệu hiện tại. */
interface Ready { db: Db; from: string; /** Có khi mở từ file, để chuyển file đó sang bản đọc được. */ staff?: Staff[]; /** Công ty và lúc tạo ghi trong file. */ company?: string; at?: string }

export function Backup({ onClose }: { onClose: () => void }) {
  const { db, unsaved, notice } = useStore();
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [msg, show] = useState<{ text: string; at: Place }>({ text: '', at: 'dau' }), setMsg = (text: string, at: Place = 'dau') => show({ text, at });
  const said = (at: Place) => msg.text && msg.at === at && !notice && <p role="status" className="good">{unsaved ? 'Đang lưu' : msg.text}</p>;
  const load = useCallback(async () => { if (CLOUD) setList(await (await backend).snapshots()); }, []);
  const first = useSubmit(load);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  const take = useSubmit(async () => { setMsg(''); await (await backend).takeSnapshot(false); setMsg('Đã sao lưu.'); await first.submit(); });
  const [picked, setPicked] = useState(0);
  const open = useSubmit(async () => {
    setMsg('');
    const s = list?.find(x => x.id === picked);
    if (s) setReady({ db: checked(await (await backend).readSnapshot(s.id), db.settings), from: `Bản sao lưu ${when(s.at)}` });
  });

  if (ready) return <Confirm ready={ready} onBack={() => setReady(null)} onDone={() => { setReady(null); setMsg('Đã khôi phục.'); void load().catch(() => {}); }} />;
  return (
    <Modal title="Sao lưu và khôi phục" onClose={onClose}>
      <div className="body backup">
        {said('dau')}
        {CLOUD && <section>
          <h3>Bản sao lưu trên Supabase</h3>
          {!list && !first.error && <p role="status">Đang mở...</p>}
          {list && !list.length && <p>Chưa có bản nào.</p>}
          {!!list?.length && <div className="row">
            <Field label="Bản sao lưu"><select value={picked} onChange={e => setPicked(Number(e.target.value))}>
              <option value={0}>Chọn bản sao lưu</option>
              {list.map(s => <option key={s.id} value={s.id}>{when(s.at)}, {KINDS[s.kind].toLowerCase()}, {s.projects} dự án</option>)}
            </select></Field>
            <button type="button" disabled={!picked || open.busy} onClick={() => void open.submit()}>Khôi phục</button>
          </div>}
          <div><button type="button" className="primary" disabled={take.busy || unsaved > 0} onClick={() => void take.submit()}>Sao lưu ngay</button></div>
          <LoadError load={first} />{take.error}{open.error}
        </section>}
        {CLOUD && <Outside db={db} said={said} onDone={setMsg} />}
        <section><h3>Khôi phục từ file</h3><OpenFile settings={db.settings} onOpen={(r, name) => setReady({ db: r.db, from: name, staff: r.staff, company: r.company, at: r.at })} /></section>
      </div>
    </Modal>
  );
}
const when = (at: string) => {
  const d = new Date(at);
  return `${dmy(today(d))} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
};

/** Khoá khôi phục, lưu file bằng tay và thư mục tự lưu. */
function Outside({ db, said, onDone }: { db: Db; said: (at: Place) => ReactNode; onDone: (msg: string, at: Place) => void }) {
  const { unsaved } = useStore();
  const [key, setKey] = useState<BackupKey | null>(null);
  const [id, setId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [making, setMaking] = useState(false);
  const [auto, setAuto] = useState(folder);
  const use = async (k: BackupKey | null) => { setKey(k); setId(k ? await keyId(k) : ''); };
  const first = useSubmit(async () => { await use(await (await backend).backupKey()); setLoaded(true); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  const toFile = useSubmit(async () => {
    download(await sealNow(await backend, db), fileName());
    onDone(`Đã lưu ${fileName()}.`, 'file');
  });
  const readable = useSubmit(async () => {
    const { readableBackup, readableName } = await import('../sheets');
    download(await readableBackup(db, await (await backend).backupStaff(), new Date(), companyOf(CLOUD?.url)), readableName(today()));
    onDone(`Đã lưu ${readableName(today())}.`, 'file');
  });
  const toFolder = async () => { setAuto(await saveToFolder(await backend, db)); };
  const pick = useSubmit(async () => { if (await pickFolder()) await toFolder(); });
  return (
    <>
      <section>
        <h3>Khoá khôi phục</h3>
        {loaded && (key ? <div className="row"><p>Mã khoá <b>{id}</b></p><button type="button" onClick={() => setMaking(true)}>Đổi khoá</button></div>
          : <div className="row"><p className="warn">Chưa có khoá nên chưa lưu được file sao lưu.</p><button type="button" className="primary" onClick={() => setMaking(true)}>Tạo khoá khôi phục</button></div>)}
        <LoadError load={first} />{said('khoa')}
      </section>
      <section>
        <h3>Lưu ra ngoài Supabase</h3>
        <div className="row">
          <button type="button" className="primary" disabled={!key || toFile.busy || unsaved > 0} onClick={() => void toFile.submit()}>Lưu file sao lưu</button>
          {DESKTOP && !auto && <button type="button" disabled={!key || pick.busy} onClick={() => void pick.submit()}>Tự lưu vào thư mục trên máy</button>}
          <button type="button" disabled={readable.busy || unsaved > 0} onClick={() => void readable.submit()}>Tải bản đọc được (.zip)</button>
        </div>
        <p className="hint">File .zip không mã hoá, cất ở nơi chỉ người có quyền mới vào được.</p>
        {auto && <div className="row">
          <p>Tự lưu vào <b>{auto.dir}</b>{auto.at && !auto.error && <><br />Lần gần nhất {when(auto.at)}</>}</p>
          <button type="button" disabled={pick.busy} onClick={() => void pick.submit()}>Đổi thư mục</button>
          <button type="button" onClick={() => setAuto(forgetFolder())}>Ngừng tự lưu</button>
        </div>}
        {auto?.error && <p className="warn" role="alert">Không ghi được vào thư mục này: {auto.error}</p>}
        {said('file')}{toFile.error}{pick.error}{readable.error}
      </section>
      {making && <RecoveryKey replacing={!!key} onClose={() => { setMaking(false); void first.submit(); }} onDone={k => { setMaking(false); void use(k); onDone('Đã đặt khoá khôi phục.', 'khoa'); if (auto) void toFolder(); }} />}
    </>
  );
}

/** Chọn file và gõ khoá, dùng cho lúc khôi phục và lúc dựng lại công ty. */
export function OpenFile({ settings, label = 'Mở file', onOpen }: { settings: Db['settings']; label?: string; onOpen: (r: Restored, name: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [secret, setSecret] = useState('');
  const { submit, busy, error, setError } = useSubmit(async () => { if (file) onOpen(await openBackup(await file.arrayBuffer().catch(() => { throw new Error('Không đọc được file này, có thể nó vừa bị sửa hoặc dời đi. Chọn lại file.'); }), secret, settings), file.name); });
  return (
    <form className="row" onSubmit={submit}>
      <Field label="File sao lưu"><input required type="file" accept={FILE_TYPES} onChange={e => { setError(''); setFile(e.target.files?.[0] ?? null); }} /></Field>
      <Field label="Khoá khôi phục, hoặc mật khẩu của file cũ"><input type="password" autoComplete="off" value={secret} onChange={e => setSecret(e.target.value)} /></Field>
      <button disabled={busy || !file}>{busy ? 'Đang mở' : label}</button>
      {error}
    </form>
  );
}

function Confirm({ ready, onBack, onDone }: { ready: Ready; onBack: () => void; onDone: () => void }) {
  const { db } = useStore();
  const zipped = useSubmit(async () => {
    const { readableBackup, readableName } = await import('../sheets');
    download(await readableBackup(ready.db, ready.staff ?? [], new Date(), ready.company ?? ''), readableName(today()));
  });
  // File của công ty khác thì phải đánh dấu đã biết mới thay được. File cũ không ghi công ty thì chỉ nhắc.
  const other = !!CLOUD && !!ready.company && ready.company !== companyOf(CLOUD.url), unknown = !!ready.staff && !ready.company;
  const [sure, setSure] = useState(false);
  /** Bấm Huỷ lúc còn đang chụp dữ liệu hiện tại thì không thay nữa. */
  const left = useRef(false);
  useEffect(() => { left.current = false; return () => { left.current = true; }; }, []);
  const { submit, busy, error } = useSubmit(async () => {
    if (CLOUD) await (await backend).takeSnapshot(true);
    if (left.current) return;
    replaceAll(ready.db);
    onDone();
  });
  const rows: [string, (d: Db) => number][] = [['Dự án', d => d.projects.length], ['Người', d => d.people.length], ['Lượt phân công', d => d.assignments.length], ['Chuyến đi', d => d.trips.length], ['Lượt chấm công', d => d.duties.length]];
  return (
    <Modal title="Thay toàn bộ dữ liệu?" onClose={onBack}>
      <div className="body">
        <p><b>{ready.from}</b>{ready.at && <>, tạo lúc {when(ready.at)}</>}</p>
        {other && <div className="warn" role="alert"><p>File này là dữ liệu của một công ty khác (mã <b>{ready.company}</b>), không phải công ty đang dùng (mã <b>{companyOf(CLOUD?.url)}</b>).</p>
          <label className="check"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} />Tôi biết đây là dữ liệu của công ty khác và vẫn muốn thay</label></div>}
        {unknown && <p className="hint">File này không ghi là của công ty nào. Hãy xem kỹ số dòng dưới đây trước khi thay.</p>}
        <table><thead><tr><th /><th>Hiện tại</th><th>Sau khi thay</th></tr></thead>
          <tbody>{rows.map(([label, n]) => <tr key={label}><td>{label}</td><td>{n(db)}</td><td>{n(ready.db)}</td></tr>)}</tbody></table>
        {ready.staff && <div className="row"><button type="button" disabled={zipped.busy} onClick={() => void zipped.submit()}>Tải bản đọc được (.zip)</button></div>}
        {error}{zipped.error}
      </div>
      <footer><button type="button" onClick={onBack}>Huỷ</button><button type="button" className="danger" disabled={busy || (other && !sure)} onClick={() => void submit()}>{busy ? 'Đang thay' : 'Thay toàn bộ dữ liệu'}</button></footer>
    </Modal>
  );
}
