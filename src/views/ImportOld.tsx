import { useMemo, useState } from 'react';
import { today, validate } from '../logic';
import { importOld, names, NEW, readOldFiles, SKIP, type OldData } from '../oldfiles';
import { replaceAll, useStore } from '../store';
import { Field, Modal } from '../ui';
import { ExcelError } from '../xlsx';

/** Nhập hai file Excel cũ. Tệp được đọc ngay trong trình duyệt, chỉ phần đã xem trước mới được lưu. */
export function ImportOld({ onClose, onDone }: { onClose: () => void; onDone?: () => void }) {
  const { db } = useStore();
  const [old, setOld] = useState<OldData | null>(null);
  const [from, setFrom] = useState(0);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState('');
  const open = async (list: FileList | null) => {
    if (!list?.length) return;
    setOld(null); setChoice({}); setMsg('Đang đọc...');
    try {
      const data = await readOldFiles(await Promise.all([...list].map(f => f.arrayBuffer())));
      const newest = Math.max(0, ...data.projects.map(p => p.year), ...data.duties.map(d => +d.date.slice(0, 4)));
      setFrom(newest - 1); setOld(data); setMsg('');
    } catch (e) { setMsg(e instanceof ExcelError ? e.message : 'Không đọc được tệp này. Hãy thử mở bằng Excel rồi lưu lại.'); }
  };
  const uses = useMemo(() => (old ? names(old, from) : []), [old, from]);
  const result = useMemo(() => (old ? importOld(db, old, from, choice, today()) : null), [db, old, from, choice]);
  if (done) return (
    <Modal title="Đã nhập" onClose={onClose}><div className="body"><p role="status">{done}</p>
      <p className="hint">Nếu thấy sai, bấm Hoàn tác ở góc trên trước khi sửa việc khác.</p></div></Modal>
  );
  const save = () => {
    if (!result) return;
    const error = validate(result.db);
    if (error) { setMsg(error); return; }
    const a = result.added;
    setDone(`Đã thêm ${a.projects} dự án, ${a.people} người, ${a.assignments} lượt đi và ${a.duties} ca trực.`);
    replaceAll(result.db);
    onDone?.();
  };
  const years = old ? [...new Set(old.projects.map(p => p.year).filter(Boolean))].sort((a, b) => b - a) : [];
  if (old && !years.includes(from)) years.unshift(from);
  const nothing = !result || !Object.values(result.added).some(Boolean);
  return (
    <Modal title="Nhập từ hai file Excel cũ" onClose={onClose}>
      <div className="body">
        <Field label="Chọn file quản lý dự án và file trực thứ 7, chọn cùng lúc cả hai" wide>
          <input type="file" multiple accept=".xlsx,.xlsm" onChange={e => void open(e.target.files)} />
        </Field>
        <p className="hint">Tệp được đọc ngay trên máy này. Số giấy tờ, ngày sinh và điện thoại nhân viên không được lấy. Địa chỉ và liên hệ khách hàng được lấy cùng dự án.</p>
        {msg && <p role="status">{msg}</p>}
        {old && result && <>
          <Field label="Lấy từ năm" wide><select value={from} onChange={e => { setFrom(+e.target.value); setChoice({}); }}>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select></Field>
          <p><b>Sẽ thêm:</b> {result.added.projects} dự án ({result.added.open} chưa xong), {result.added.people} người, {result.added.assignments} lượt đi, {result.added.duties} ca trực thứ 7.
            {result.skipped > 0 && ` Bỏ qua ${result.skipped} dự án đã có.`} Dữ liệu đang có được giữ nguyên.</p>
          {uses.some(u => !u.sure) && <>
            <p><b>Kiểm tra tên viết tắt.</b> Phần mềm đoán theo người còn làm gần đây, hãy sửa chỗ sai.</p>
            <div className="scroll names" tabIndex={0} role="region" aria-label="Tên viết tắt">
              <table><thead><tr><th>Trong file</th><th>Là ai</th></tr></thead><tbody>
                {uses.filter(u => !u.sure).map(u => (
                  <tr key={u.name}><td><b>{u.name}</b><small>{u.count} lần, gần nhất {u.last.split('-').reverse().join('/') || 'không rõ'}</small></td>
                    <td><select aria-label={`${u.name} là ai`} value={choice[u.name] ?? u.guess} onChange={e => setChoice({ ...choice, [u.name]: e.target.value })}>
                      <option value={NEW}>Người khác, thêm mới</option><option value={SKIP}>Không nhập</option>
                      {old.people.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
                    </select></td></tr>
                ))}
              </tbody></table>
            </div>
          </>}
          {old.warnings.length > 0 && <details><summary>{old.warnings.length} chỗ không đọc được</summary><ul>{old.warnings.map(w => <li key={w}>{w}</li>)}</ul></details>}
          <div className="row"><button type="button" className="primary" disabled={nothing} onClick={save}>{nothing ? 'Không có gì mới để nhập' : 'Nhập vào phần mềm'}</button></div>
        </>}
      </div>
    </Modal>
  );
}
