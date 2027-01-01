// Chạy ngầm khi phần mềm đang mở: tự lưu file sao lưu vào thư mục đã chọn, và nhắc quản trị khi chưa có khoá khôi phục.
import { useEffect, useRef, useState } from 'react';
import { CLOUD } from '../backend';
import { folder, isDue, saveToFolder } from '../folder';
import { backend, useAccess, useStore } from '../store';

export function AutoBackup({ open = false, onOpen }: { open?: boolean; onOpen?: () => void }) {
  const { db, online, unsaved } = useStore();
  const access = useAccess();
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const may = !!CLOUD && (access.admin || access.edit);
  const asks = !!onOpen;
  // Đóng màn hình sao lưu thì xem lại, vì có thể vừa tạo khoá.
  useEffect(() => {
    if (!CLOUD || !access.admin || open || !asks) return;
    let live = true;
    void backend.then(b => b.backupKey()).then(k => { if (live) setMissing(!k); }, () => {});
    return () => { live = false; };
  }, [access.admin, open, asks]);

  const busy = useRef(false), tick = useRef(async () => {});
  tick.current = async () => {
    if (!may || busy.current || !online || unsaved || !isDue(folder())) return;
    busy.current = true;
    setError((await saveToFolder(await backend, db))?.error ?? '');
    busy.current = false;
  };
  useEffect(() => {
    const first = setTimeout(() => void tick.current(), 20_000), t = setInterval(() => void tick.current(), 15 * 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);

  const why = error && folder()?.error; // đã ngừng hoặc đổi thư mục thì lỗi cũ không còn đúng
  if (!missing && !why) return null;
  return (
    <div className="warn no-manager" role="alert">
      <span>{missing ? 'Chưa có khoá khôi phục nên chưa lưu được dữ liệu ra ngoài Supabase.' : `Không tự lưu được bản sao vào thư mục trên máy: ${why}`}</span>
      {access.admin && onOpen && <button type="button" className="primary" onClick={onOpen}>{missing ? 'Tạo khoá khôi phục' : 'Mở phần sao lưu'}</button>}
    </div>
  );
}
