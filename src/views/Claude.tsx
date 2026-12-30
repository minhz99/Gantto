// Trong Gantto: địa chỉ để thêm Gantto vào Claude hoặc ChatGPT, cách thêm, và nút ngắt mọi kết nối của chính mình. Cài lên Supabase là việc của Gantto Admin (ClaudeSetup.tsx).
import { useCallback, useEffect, useState } from 'react';
import '../setup.css';
import '../site.css';
import { CLOUD } from '../backend';
import { backend } from '../store';
import { Copy, DeleteButton, Modal } from '../ui';

export const claudeUrl = () => `${CLOUD?.url ?? ''}/functions/v1/mcp`;
/** Hàm mcp đang nhận ứng dụng nào. Rỗng là chưa cài. Không hỏi được thì báo lỗi, vì khi đó chưa biết đã cài hay chưa. Hàm bản cũ không có danh sách này, chỉ nhận Claude. Bản xem thử thì coi như đã cài. */
async function appsOf(): Promise<string[]> {
  if (__DEMO__) return ['claude', 'chatgpt'];
  const r = await fetch(`${claudeUrl()}/version`).catch(() => null);
  if (!r || r.status >= 500) throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  if (!r.ok) return [];
  const data = await r.json().catch(() => null) as { apps?: string[] } | null;
  return data?.apps ?? ['claude'];
}
const GUIDES = [['claude', 'Claude'], ['chatgpt', 'ChatGPT']] as const;

/** Chỉ mở được khi công ty đã có bản web, vì trang đăng nhập nằm ở đó. */
export function ClaudeHelp({ onClose }: { onClose: () => void }) {
  const [apps, setApps] = useState<string[] | null>(null), [app, setApp] = useState<string>('claude'), [count, setCount] = useState<number | null>(null), [lost, setLost] = useState(''), [error, setError] = useState('');
  const load = useCallback(() => backend.then(b => b.claudeCount()).then(setCount, (e: Error) => setError(e.message)), []);
  useEffect(() => { void appsOf().then(setApps, (e: Error) => setLost(e.message)); void load(); }, [load]);
  const drop = async () => { setError(''); try { await (await backend).dropClaude(); await load(); } catch (e) { setError((e as Error).message); } };
  return (
    <Modal title="Kết nối MCP" onClose={onClose}>
      <div className="body">
        {lost ? <p className="warn" role="alert">{lost}</p> : apps?.length === 0 ? <p className="warn">Công ty chưa cài kết nối MCP. Báo người quản trị mở Gantto Admin, mục <b>Bản web</b>, phần <b>Kết nối MCP</b>.</p> : <>
          <div className="seg" role="group" aria-label="Ứng dụng AI">
            {GUIDES.map(([k, label]) => <button type="button" key={k} aria-pressed={k === app} onClick={() => setApp(k)}>{label}</button>)}
          </div>
          {apps && !apps.includes(app) ? <p className="warn">Kết nối MCP của công ty còn bản cũ, chưa nhận ChatGPT. Báo người quản trị mở Gantto Admin, mục <b>Bản web</b>, phần <b>Kết nối MCP</b>, bấm <b>Cập nhật</b>.</p> : app === 'chatgpt' ? <ol className="how">
            <li><div>Mở ChatGPT trên trình duyệt, vào <b>Plugins</b>, bấm dấu <b>+</b>, chọn <b>Add custom MCP server</b>. Gói Business: chủ hoặc quản trị workspace thêm một lần, người khác chỉ cài và đăng nhập.</div></li>
            <li><div>Tên gõ <b>Gantto</b>. Dán địa chỉ này vào phần Connection, giữ nguyên. Authentication chọn <b>OAuth</b>.<Copy label="Chép địa chỉ" text={claudeUrl()} /></div></li>
            <li><div>Bấm <b>Create as a plugin</b>, cài plugin rồi đăng nhập bằng email và mật khẩu Gantto.</div></li>
            <li><div>Trong cuộc trò chuyện, gõ <b>@</b> rồi chọn <b>Gantto</b>.</div></li>
          </ol> : <ol className="how">
            <li><div>Trong Claude, vào <b>Settings</b>, <b>Connectors</b>, bấm <b>Add custom connector</b>.</div></li>
            <li><div>Tên gõ <b>Gantto</b>. Dán địa chỉ này vào ô URL, giữ nguyên, rồi bấm <b>Add</b>.<Copy label="Chép địa chỉ" text={claudeUrl()} /></div></li>
            <li><div>Bấm <b>Connect</b>, đăng nhập bằng email và mật khẩu Gantto.</div></li>
          </ol>}
          <p className="site-url">{claudeUrl().replace(/^https:\/\//, '')}</p>
        </>}
        <section>
          <h3>Đang kết nối</h3>
          {count ? <div className="row"><span>{count} kết nối MCP đang mở</span><DeleteButton label="Ngắt mọi kết nối MCP" sure="Ngắt hết, phải đăng nhập lại" onDelete={() => void drop()} /></div>
            : count === 0 && <p>Chưa có kết nối MCP nào.</p>}
          {error && <p className="warn" role="alert">{error}</p>}
        </section>
      </div>
    </Modal>
  );
}
