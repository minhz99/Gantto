// Tạo tài khoản, cấp lại mật khẩu tạm và cho điện thoại vào bằng mã QR. Cần khoá bí mật nên phải chạy trên Supabase, không nằm trong ứng dụng.
// Khoá do Supabase tự đưa vào biến môi trường, không ghi ở đâu trong mã nguồn.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'; // đúng một phiên bản, để mọi công ty chạy cùng một mã

/** Sửa file này thì tăng số, để Gantto Admin biết hàm đang chạy là bản cũ. */
const VERSION = '2';
const url = Deno.env.get('SUPABASE_URL')!;
const key = (name: string) => JSON.parse(Deno.env.get(name)!).default as string;
const headers = {
  'Access-Control-Allow-Origin': '*', // quyền nằm ở token đăng nhập, không ở cookie
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const ROLES = ['dieuphoi', 'nhanvien']; // quản trị chỉ có một, đổi người bằng lời mời nhận quyền ở cuối file
const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
/** Chỉ ghi bước và mã lỗi. Câu lỗi có thể chứa email nên không ghi. */
const log = (step: string, error: unknown) => {
  const e = error as { code?: string; status?: number } | null | undefined;
  console.error(`accounts: ${step}`, e?.code ?? e?.status ?? 'không rõ');
};

/** Bỏ các ký tự dễ nhầm như 0/O, 1/l. */
function temporary() {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 55 ký tự
  const out: string[] = [];
  while (out.length < 14) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 220 && out.length < 14) out.push(letters[b % 55]);
  return out.join('');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method === 'GET') return reply(200, { version: VERSION });
  if (req.method !== 'POST') return reply(405, { error: 'Yêu cầu không hợp lệ.' });

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const text = (k: string) => (typeof body?.[k] === 'string' ? (body[k] as string).trim() : '');
  const admin = createClient(url, key('SUPABASE_SECRET_KEYS'), { auth: { persistSession: false } });

  // Điện thoại chưa đăng nhập nên không có token. Quyền nằm ở mã trong QR và khoá riêng của điện thoại, xem 20261226160000_dien_thoai.sql.
  if (text('pair')) {
    const code = text('pair'), phone = text('phone');
    if (code.length > 100 || phone.length < 40 || phone.length > 100) return reply(422, { error: 'Mã không hợp lệ.' });
    if (body?.device !== undefined) {
      const { data: number, error } = await admin.rpc('pair_scan', { code, phone, device: text('device') || 'Điện thoại' });
      if (error) log('pair_scan', error);
      return error ? reply(500, { error: 'Chưa nối được. Hãy thử lại.' }) : number ? reply(200, { number }) : reply(410, { error: 'Mã đã hết hạn hoặc đã dùng. Tạo mã mới trong Gantto rồi quét lại.' });
    }
    const { data, error } = await admin.rpc('pair_claim', { code, phone });
    if (error) { log('pair_claim', error); return reply(500, { error: 'Chưa nối được. Hãy thử lại.' }); }
    if (data.state !== 'in') return reply(200, { state: data.state });
    const { data: made, error: failed } = await admin.auth.admin.generateLink({ type: 'magiclink', email: data.email }); // chỉ lấy mã, không gửi email
    if (failed || !made.properties?.hashed_token) log('tạo vé cho điện thoại', failed);
    if (failed || !made.properties?.hashed_token) return reply(500, { error: 'Không mở được phiên cho điện thoại. Tạo mã mới rồi quét lại.' });
    return reply(200, { state: 'in', ticket: made.properties.hashed_token });
  }

  // Đọc bằng token của người gọi. API kiểm tra token, RLS chỉ cho thấy dòng của chính họ (quản trị thấy tất cả).
  const token = req.headers.get('Authorization') ?? '';
  const caller = createClient(url, key('SUPABASE_PUBLISHABLE_KEYS'), {
    global: { headers: { Authorization: token } },
    auth: { persistSession: false },
  });
  const { data: role } = await caller.rpc('my_role');
  if (role !== 'admin') return reply(403, { error: 'Chỉ quản trị mới quản lý được tài khoản.' });
  const password = temporary();

  if (text('reset')) {
    const id = text('reset');
    const { data: known } = await admin.from('accounts').select('id, heir').eq('id', id).maybeSingle();
    if (!known) return reply(404, { error: 'Không tìm thấy tài khoản.' });
    if (known.heir) return reply(422, { error: 'Tài khoản này đang chờ nhận quyền quản trị. Huỷ lời mời rồi mời lại.' }); // mời lại phải nhập mật khẩu của quản trị
    const { data: me } = await caller.auth.getUser(token.replace(/^Bearer\s+/i, ''));
    if (!me.user || me.user.id === id) return reply(422, { error: 'Không tự cấp mật khẩu tạm cho chính mình. Hãy dùng phần đổi mật khẩu.' });
    // Khoá trước rồi mới đổi mật khẩu, để hỏng giữa chừng thì tài khoản đang khoá chứ không để ngỏ.
    // Khoá thêm lần nữa ở cuối vì database phải nhớ dấu của đúng mật khẩu tạm mới. Mỗi lần khoá cũng đóng các phiên cũ và đặt hạn mới.
    const lock = async () => {
      const { error } = await admin.from('accounts').update({ must_change: true }).eq('id', id);
      if (error) log('khoá tài khoản', error);
      return !error;
    };
    if (!(await lock())) return reply(500, { error: 'Không khoá được phiên đăng nhập cũ. Hãy cấp lại lần nữa.' });
    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) { log('đổi mật khẩu', error); return reply(422, { error: 'Không đổi được mật khẩu. Tài khoản đang tạm khoá, hãy cấp lại lần nữa.' }); }
    if (!(await lock())) return reply(500, { error: 'Chưa cấp xong mật khẩu tạm. Hãy cấp lại lần nữa.' });
    return reply(200, { password });
  }

  const email = text('username').toLowerCase(), name = text('name'), person = text('person');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(422, { error: 'Email không hợp lệ.' });
  const heir = body?.heir === true;
  if (!name || (!heir && !ROLES.includes(text('role')))) return reply(422, { error: 'Thiếu họ tên hoặc quyền.' });
  if (name.length > 200) return reply(422, { error: 'Họ tên quá dài.' });

  // Người sẽ nhận quyền quản trị. Tới lúc họ đặt xong mật khẩu thì database mới chuyển quyền, xem password_changed().
  if (heir) {
    const { data: old } = await admin.from('accounts').select('id, role, active').eq('username', email).maybeSingle();
    if (old && (old.role !== 'admin' || old.active)) return reply(422, { error: 'Email này đang dùng cho một tài khoản khác. Quản trị mới cần email chưa dùng trong Gantto.' });
    let id = old?.id as string | undefined;
    // Quản trị cũ đã bị khoá thì dùng lại đúng tài khoản đó. Hỏng ở bước nào cũng khoá lại như trước.
    const undo = async () => { if (old) await admin.from('accounts').update({ role: 'admin', active: false }).eq('id', id); else if (id) await admin.auth.admin.deleteUser(id); };
    if (old) {
      const { error } = await admin.auth.admin.updateUserById(old.id, { password });
      if (error) { log('đổi mật khẩu người nhận quyền', error); return reply(422, { error: 'Không tạo được lời mời. Hãy thử lại.' }); }
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !data.user) log('tạo người nhận quyền', error);
      if (error || !data.user) return reply(422, { error: error?.code === 'email_exists' ? 'Email này đã có tài khoản.' : 'Không tạo được tài khoản.' });
      id = data.user.id;
    }
    const row = { name, role: 'nhanvien', person: '', active: true, must_change: true };
    const { error: failed } = old ? await admin.from('accounts').update(row).eq('id', id) : await admin.from('accounts').insert({ ...row, id, username: email });
    if (failed) { log('ghi người nhận quyền', failed); await undo(); return reply(422, { error: 'Không tạo được tài khoản.' }); }
    const { error: refused } = await caller.rpc('hand_over', { heir: id }); // database hỏi lại quyền và mật khẩu vừa nhập
    if (refused) { log('hand_over', refused); await undo(); return reply(422, { error: /[à-ỹ]/i.test(refused.message) ? refused.message : 'Không tạo được lời mời. Hãy thử lại.' }); }
    return reply(200, { password });
  }
  if (person) {
    const { data: known } = await caller.from('people').select('id').eq('id', person).maybeSingle();
    if (!known) return reply(422, { error: 'Người được chọn không còn trong Nhân sự.' });
  }
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) log('tạo tài khoản', error);
  if (error || !data.user) return reply(422, { error: error?.code === 'email_exists' ? 'Email này đã có tài khoản.' : 'Không tạo được tài khoản.' });
  const { error: failed } = await admin.from('accounts').insert({ id: data.user.id, username: email, name, role: text('role'), person });
  if (failed) {
    log('ghi tài khoản', failed);
    await admin.auth.admin.deleteUser(data.user.id); // không để lại tài khoản dở dang
    return reply(422, { error: 'Không tạo được tài khoản.' });
  }
  return reply(200, { password });
});
