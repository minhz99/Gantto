// Trong Gantto: địa chỉ để thêm Gantto vào Claude, cách thêm, và nút ngắt mọi kết nối Claude của chính mình. Cài lên Supabase là việc của Gantto Admin (ClaudeSetup.tsx).
import { useCallback, useEffect, useState } from 'react';
import '../setup.css';
import '../site.css';
import { CLOUD } from '../backend';
import { backend, useStore } from '../store';
import { Copy, DeleteButton, Modal } from '../ui';

export const claudeUrl = () => `${CLOUD?.url ?? ''}/functions/v1/mcp`;
/** Hàm mcp đã cài chưa. Bản xem thử thì coi như đã cài. */
const installed = async () => __DEMO__ || !!(await fetch(`${claudeUrl()}/version`).then(r => r.ok, () => false));

/** Nút chỉ hiện khi công ty đã có bản web, vì trang đăng nhập cho Claude nằm ở đó. */
export function ClaudeButton() {
  const { user, online } = useStore();
  const [site, setSite] = useState(''), [open, setOpen] = useState(false);
  const may = online && !!user && user.role !== 'admin';
  useEffect(() => {
    if (!may) return;
    let live = true;
    void backend.then(b => b.siteAddress()).then(s => { if (live) setSite(s); }, () => {});
    return () => { live = false; };
  }, [may]);
  if (!site) return null;
  return <><button type="button" onClick={() => setOpen(true)}>Claude</button>{open && <ClaudeHelp onClose={() => setOpen(false)} />}</>;
}

function ClaudeHelp({ onClose }: { onClose: () => void }) {
  const [ready, setReady] = useState<boolean | null>(null), [count, setCount] = useState(0), [error, setError] = useState('');
  const load = useCallback(() => backend.then(b => b.claudeCount()).then(setCount, () => setCount(0)), []);
  useEffect(() => { void installed().then(setReady); void load(); }, [load]);
  const drop = async () => { setError(''); try { await (await backend).dropClaude(); await load(); } catch (e) { setError((e as Error).message); } };
  return (
    <Modal title="Dùng Gantto trong Claude" onClose={onClose}>
      <div className="body">
        <p>Claude xem và sửa dự án, mốc, lịch công tác bằng tài khoản Gantto của bạn, đúng quyền như trong Gantto. Claude hỏi bạn trước khi sửa.</p>
        {ready === false ? <p className="warn">Công ty chưa cài kết nối Claude. Báo người quản trị mở Gantto Admin, mục <b>Bản web</b>, phần <b>Kết nối Claude</b>.</p> : <>
          <ol className="how">
            <li><div>Trong Claude, vào <b>Settings</b>, <b>Connectors</b>, bấm <b>Add custom connector</b>.</div></li>
            <li><div>Tên gõ <b>Gantto</b>. Dán địa chỉ này vào ô URL, giữ nguyên, rồi bấm <b>Add</b>.<Copy label="Chép địa chỉ" text={claudeUrl()} /></div></li>
            <li><div>Bấm <b>Connect</b>, đăng nhập bằng email và mật khẩu Gantto.</div></li>
          </ol>
          <p className="site-url">{claudeUrl().replace(/^https:\/\//, '')}</p>
        </>}
        <section>
          <h3>Đang kết nối</h3>
          {count ? <div className="row"><span>{count} kết nối Claude đang mở</span><DeleteButton label="Ngắt mọi kết nối Claude" sure="Ngắt hết, Claude phải đăng nhập lại" onDelete={() => void drop()} /></div>
            : <p>Chưa có kết nối Claude nào.</p>}
          {error && <p className="warn" role="alert">{error}</p>}
        </section>
      </div>
    </Modal>
  );
}
