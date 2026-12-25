import { useCallback, useEffect, useState } from 'react';
import { CLOUD, type Snapshot } from '../backend';
import { today, validate } from '../logic';
import { migrate } from '../migrate';
import { makeSeed } from '../seed';
import { backend, readLocal, REMOTE, replaceAll, useStore } from '../store';
import type { Db } from '../types';
import { dmy, Field, Modal } from '../ui';
import { MIN_PASSWORD, seal, unseal } from '../vault';
import { useSubmit } from './Gate';
import { ImportOld } from './ImportOld';

const KINDS: Record<Snapshot['kind'], string> = { auto: 'Tự động', manual: 'Tự bấm', before: 'Trước khi khôi phục' };
const EMPTY: Db = { version: 2, people: [], projects: [], assignments: [], duties: [], groups: [], settings: [] };
/** Dữ liệu đang chờ xác nhận để thay cho dữ liệu hiện tại. */
interface Ready { db: Db; from: string }

/** Bản sao lưu cũ chưa có phần cài đặt thì giữ cài đặt đang dùng. */
function check(raw: unknown, settings: Db['settings']): Db {
  const old = !!raw && typeof raw === 'object' && !('settings' in raw);
  const data = migrate(old ? { ...raw, settings } : raw), error = validate(data);
  if (error) throw new Error(error);
  return data as Db;
}
function save(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Backup({ onClose }: { onClose: () => void }) {
  const { db, unsaved, notice } = useStore();
  const [excel, setExcel] = useState(false);
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [msg, setMsg] = useState('');
  const [local] = useState(readLocal);
  const load = useCallback(async () => { if (CLOUD) setList(await (await backend).snapshots()); }, []);
  const first = useSubmit(load);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void first.submit(); }, []);
  const take = useSubmit(async () => { await (await backend).takeSnapshot(false); await load(); setMsg('Đã sao lưu.'); });
  const [picked, setPicked] = useState(0);
  const open = useSubmit(async () => {
    const s = list?.find(x => x.id === picked);
    if (s) setReady({ db: check(await (await backend).readSnapshot(s.id), db.settings), from: `Bản sao lưu ${when(s.at)}` });
  });

  if (excel) return <ImportOld onClose={onClose} />;
  if (ready) return <Confirm ready={ready} onBack={() => setReady(null)} onDone={() => { setReady(null); setMsg('Đã khôi phục.'); void load().catch(() => {}); }} />;
  return (
    <Modal title="Sao lưu và khôi phục" onClose={onClose}>
      <div className="body backup">
        {msg && !notice && <p role="status" className="good">{unsaved ? 'Đang lưu' : msg}</p>}
        {CLOUD && <section>
          <h3>Bản sao lưu trên Supabase</h3>
          {list && !list.length && <p>Chưa có bản nào.</p>}
          {!!list?.length && <div className="row">
            <Field label="Bản sao lưu"><select value={picked} onChange={e => setPicked(Number(e.target.value))}>
              <option value={0}>Chọn bản sao lưu</option>
              {list.map(s => <option key={s.id} value={s.id}>{when(s.at)}, {KINDS[s.kind].toLowerCase()}, {s.projects} dự án</option>)}
            </select></Field>
            <button type="button" disabled={!picked || open.busy} onClick={() => void open.submit()}>Khôi phục</button>
          </div>}
          <div><button type="button" className="primary" disabled={take.busy || unsaved > 0} onClick={() => void take.submit()}>Sao lưu ngay</button></div>
          {first.error}{take.error}{open.error}
        </section>}
        <SaveFile db={db} onDone={setMsg} />
        <OpenFile onReady={setReady} />
        <section>
          <h3>Dữ liệu khác</h3>
          <div className="row">
            <button type="button" onClick={() => setExcel(true)}>Nhập từ file Excel cũ</button>
            {REMOTE && local && <button type="button" onClick={() => setReady({ db: { ...local, settings: db.settings }, from: 'Dữ liệu cũ trong máy này' })}>Lấy dữ liệu cũ trong máy này</button>}
            {REMOTE ? <button type="button" className="danger" onClick={() => setReady({ db: { ...EMPTY, settings: db.settings }, from: 'Xoá toàn bộ dữ liệu' })}>Xoá toàn bộ dữ liệu</button>
              : <button type="button" className="danger" onClick={() => { replaceAll(makeSeed(today())); setMsg('Đã tạo lại dữ liệu mẫu.'); }}>Tạo lại dữ liệu mẫu</button>}
          </div>
        </section>
      </div>
    </Modal>
  );
}
const when = (at: string) => {
  const d = new Date(at);
  return `${dmy(today(d))} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
};

function SaveFile({ db, onDone }: { db: Db; onDone: (msg: string) => void }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    if (password !== again) throw new Error('Hai lần nhập mật khẩu không giống nhau.');
    const name = `sao-luu-${today()}.qlda`;
    save(await seal(db, password), name);
    setPassword(''); setAgain('');
    onDone(`Đã lưu ${name}.`);
  });
  return (
    <section>
      <h3>Lưu ra file</h3>
      <form className="row" onSubmit={submit}>
        <Field label="Mật khẩu của file"><input required type="password" minLength={MIN_PASSWORD} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <Field label="Nhập lại mật khẩu"><input required type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
        <button disabled={busy}>Lưu file</button>
        {error}
      </form>
    </section>
  );
}

function OpenFile({ onReady }: { onReady: (r: Ready) => void }) {
  const { settings } = useStore().db;
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const { submit, busy, error } = useSubmit(async () => {
    if (!file) return;
    const bytes = await file.arrayBuffer();
    // Bản sao cũ là chữ JSON, không có mật khẩu.
    const plain = new Uint8Array(bytes)[0] === 0x7b;
    onReady({ db: check(plain ? JSON.parse(new TextDecoder().decode(bytes)) : await unseal(bytes, password), settings), from: file.name });
  });
  return (
    <section>
      <h3>Khôi phục từ file</h3>
      <form className="row" onSubmit={submit}>
        <Field label="File sao lưu"><input required type="file" accept=".qlda,.json" onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>
        <Field label="Mật khẩu của file"><input type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <button disabled={busy || !file}>Mở file</button>
        {error}
      </form>
    </section>
  );
}

function Confirm({ ready, onBack, onDone }: { ready: Ready; onBack: () => void; onDone: () => void }) {
  const { db } = useStore();
  const { submit, busy, error } = useSubmit(async () => {
    if (CLOUD) await (await backend).takeSnapshot(true);
    replaceAll(ready.db);
    onDone();
  });
  const rows: [string, (d: Db) => number][] = [['Dự án', d => d.projects.length], ['Người', d => d.people.length], ['Lượt phân công', d => d.assignments.length], ['Lượt chấm công', d => d.duties.length]];
  return (
    <Modal title="Thay toàn bộ dữ liệu?" onClose={onBack}>
      <div className="body">
        <p><b>{ready.from}</b></p>
        <table><thead><tr><th /><th>Hiện tại</th><th>Sau khi thay</th></tr></thead>
          <tbody>{rows.map(([label, n]) => <tr key={label}><td>{label}</td><td>{n(db)}</td><td>{n(ready.db)}</td></tr>)}</tbody></table>
        {error}
      </div>
      <footer><button type="button" onClick={onBack}>Huỷ</button><button type="button" className="danger" disabled={busy} onClick={() => void submit()}>Thay toàn bộ dữ liệu</button></footer>
    </Modal>
  );
}
