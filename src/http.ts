// Nối với máy chủ trong server/.
import { ApiError, type Account, type Backend } from './backend';

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response, data: { error?: string };
  try {
    res = await fetch(path, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    data = await res.json() as { error?: string };
  } catch { throw new ApiError(0, 'Không kết nối được máy chủ.'); }
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Máy chủ gặp lỗi.');
  return data as T;
}

export const http: Backend = {
  openSignup: async () => false,
  // Máy chủ tại chỗ tự sao lưu ra file mỗi ngày.
  snapshots: async () => [],
  takeSnapshot: async () => {},
  readSnapshot: async () => null,
  // Máy chủ tại chỗ chỉ nhắc hạn, không có phần thay đổi.
  notices: async () => ({ seen: 0, list: [] }),
  seen: async () => {},
  me: () => api('GET', '/api/me'),
  load: () => api('GET', '/api/db'),
  save: changes => api('POST', '/api/changes', { changes }),
  listen(on) {
    const events = new EventSource('/api/events');
    let retry = 0;
    events.addEventListener('db', e => on.version(Number(e.data)));
    events.addEventListener('user', e => on.account(e.data));
    events.onerror = () => {
      on.down();
      // Trình duyệt tự nối lại, trừ khi máy chủ từ chối (phiên hết hạn hoặc tài khoản bị khoá).
      if (events.readyState === EventSource.CLOSED) retry = window.setTimeout(() => on.account(''), 2000);
    };
    return () => { clearTimeout(retry); events.close(); };
  },
  setup: async (name, username, password) => { await api('POST', '/api/setup', { name, username, password }); },
  login: async (username, password) => { await api('POST', '/api/login', { username, password }); },
  logout: async () => { await api('POST', '/api/logout', {}); },
  password: async (current, next) => { await api('POST', '/api/password', { current, next }); },
  users: async () => (await api<{ users: Account[] }>('GET', '/api/users')).users,
  createUser: async u => (await api<{ password: string }>('POST', '/api/users', u)).password,
  updateUser: async u => { await api('PUT', `/api/users/${u.id}`, u); },
  resetPassword: async id => (await api<{ password: string }>('POST', `/api/users/${id}`, { reset: true })).password,
};
