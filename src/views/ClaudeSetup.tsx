// Phần Kết nối MCP trong trang Bản web của Gantto Admin: địa chỉ để thêm vào Claude và ChatGPT. Cài và cập nhật hàm mcp ở phần Hàm trên Supabase. Xem docs/mcp.md.
import { isOld, type Row } from '../functions';
import { Copy } from '../ui';
import { claudeUrl } from './Claude';

/** `lost` là không hỏi được hàm đang chạy bản nào, phần Hàm trên Supabase đã báo lỗi. */
export function ClaudeSetup({ site, row, lost }: { site: boolean; row?: Row; lost: boolean }) {
  const fresh = !!row && !isOld(row);
  return (
    <section className="panel site">
      <div className="panel-head"><h2>Kết nối MCP</h2>{(row || !lost) && <span className={fresh ? 'tag on' : 'tag near'}>{!row ? 'Đang kiểm tra' : fresh ? `Đang chạy, bản ${row.have}` : row.have ? `Chờ lên bản ${row.want}` : 'Chưa cài'}</span>}</div>
      <p>Claude: vào <b>Settings</b>, <b>Connectors</b>, bấm <b>Add custom connector</b> rồi dán địa chỉ này.</p>
      <p>ChatGPT: vào <b>Plugins</b>, bấm dấu <b>+</b>, chọn <b>Add custom MCP server</b> rồi dán địa chỉ này, Authentication chọn <b>OAuth</b>.</p>
      {!site && <p className="warn">Đưa bản web lên trước, vì trang đăng nhập cho MCP nằm ở bản web.</p>}
      <div className="site-facts">
        <p className="site-url">{claudeUrl().replace(/^https:\/\//, '')}</p>
        <div className="row"><Copy label="Chép địa chỉ" text={claudeUrl()} /></div>
      </div>
    </section>
  );
}
