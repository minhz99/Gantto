import { useState } from 'react';
import { today, validate } from '../logic';
import { migrate } from '../migrate';
import { makeSeed } from '../seed';
import { readLocal, REMOTE, replaceAll, useStore } from '../store';
import type { Db } from '../types';
import { Field, Modal } from '../ui';
import { ImportOld } from './ImportOld';

export function Backup({ onClose }: { onClose: () => void }) {
  const { db } = useStore();
  const [text, setText] = useState('');
  const [local] = useState(readLocal);
  const [msg, setMsg] = useState('');
  const [excel, setExcel] = useState(false);
  // Ghi đè hoặc xoá dữ liệu chung thì phải bấm hai lần.
  const [sure, setSure] = useState<'' | 'restore' | 'clear'>('');
  const copy = async () => {
    const json = JSON.stringify(db);
    try {
      await navigator.clipboard.writeText(json);
      setMsg('Đã sao chép. Hãy dán vào một tệp để giữ lại.');
    } catch {
      setText(json);
      setMsg('Trình duyệt chặn sao chép tự động. Hãy chọn và sao chép nội dung trong ô bên dưới.');
    }
  };
  const restore = () => {
    if (REMOTE && sure !== 'restore') { setSure('restore'); return; }
    setSure('');
    let data: unknown;
    try { data = migrate(JSON.parse(text)); } catch { setMsg('Nội dung không phải bản sao lưu hợp lệ.'); return; }
    const error = validate(data);
    if (error) { setMsg(error); return; }
    replaceAll(data as Db);
    setMsg('Đã khôi phục. Bấm Hoàn tác nếu muốn quay lại.');
  };
  if (excel) return <ImportOld onClose={onClose} />;
  return (
    <Modal title="Sao lưu và nhập dữ liệu" onClose={onClose}>
      <div className="body">
        <button type="button" className="primary" onClick={copy}>Sao chép toàn bộ dữ liệu</button>
        <Field label="Dán bản sao lưu để khôi phục" wide>
          <textarea rows={6} value={text} onChange={e => setText(e.target.value)} />
        </Field>
        <p role="status">{msg}</p>
        <div className="row">
          <button type="button" onClick={restore} disabled={!text.trim()}>{sure === 'restore' ? 'Bấm lần nữa để thay toàn bộ dữ liệu' : 'Khôi phục'}</button>
          <button type="button" onClick={() => setExcel(true)}>Nhập từ file Excel cũ</button>
          {REMOTE && local && <button type="button" onClick={() => { setText(JSON.stringify(local)); setMsg(`Đã lấy ${local.projects.length} dự án từ trình duyệt này. Bấm Khôi phục để thay toàn bộ dữ liệu trên máy chủ.`); }}>
            Lấy dữ liệu cũ trong trình duyệt này
          </button>}
          {REMOTE ? <button type="button" className="danger" onClick={() => {
            if (sure !== 'clear') { setSure('clear'); return; }
            setSure('');
            replaceAll({ version: 2, people: [], projects: [], assignments: [], duties: [], groups: [] });
            setMsg('Đã xoá. Bấm Hoàn tác nếu muốn quay lại.');
          }}>{sure === 'clear' ? `Bấm lần nữa để xoá ${db.projects.length} dự án, ${db.people.length} người` : 'Xoá toàn bộ dữ liệu'}</button>
            : <button type="button" className="danger" onClick={() => { replaceAll(makeSeed(today())); setMsg('Đã tạo lại dữ liệu mẫu.'); }}>Tạo lại dữ liệu mẫu</button>}
        </div>
      </div>
    </Modal>
  );
}
