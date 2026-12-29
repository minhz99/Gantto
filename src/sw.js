// Service worker của bản web: mở được trang lúc mất mạng, và hiện thông báo đẩy. Gantto Admin đưa file này lên cùng bản web.
// Chỉ giữ file của chính trang, không bao giờ giữ hay chặn dữ liệu đi Supabase. Số phiên bản và danh sách file được điền lúc dựng, xem vite.config.ts.
const CACHE = 'gantto-__VERSION__', FILES = '__FILES__';
const HOME = new URL('./', self.registration.scope).href;

// Giữ đủ file của bản này rồi mới thay bản cũ, nếu không thì lần mở kế tiếp mà mất mạng là trang trắng.
self.addEventListener('install', e => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll([new Request(HOME, { cache: 'reload' }), ...FILES.split(' ').map(f => new URL(f, HOME).href)]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const keep = (key, res) => { if (res.ok && res.type === 'basic') { const copy = res.clone(); void caches.open(CACHE).then(c => c.put(key, copy)); } return res; };
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/sw.js')) return;
  // Trang chính: lấy bản mới nếu có mạng, mất mạng thì dùng bản đã giữ.
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => keep(HOME, res), async () => (await caches.match(HOME)) ?? Response.error()));
    return;
  }
  // File trong assets mang mã nội dung trong tên nên không bao giờ đổi, đã giữ thì không tải lại. File khác dùng bản đã giữ trước, rồi lấy bản mới cho lần sau.
  e.respondWith(caches.match(r).then(hit => {
    if (hit && url.pathname.includes('/assets/')) return hit;
    const fresh = fetch(r).then(res => keep(r, res));
    if (hit) fresh.catch(() => {});
    return hit ?? fresh;
  }));
});

// ---------- Thông báo đẩy, gửi từ hàm push trên Supabase ----------

/** Chỉ mở trang trong bản web này, không bao giờ đi nơi khác. */
const inside = link => { try { const u = new URL(link || './', HOME); return u.href.startsWith(HOME) ? u.href : HOME; } catch { return HOME; } };
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(String(d.title || 'Gantto').slice(0, 120), {
    body: String(d.body || '').slice(0, 500), tag: d.tag ? String(d.tag).slice(0, 60) : undefined, icon: './icon-192.png', badge: './icon-192.png', lang: 'vi', data: { url: inside(d.url) },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = inside(e.notification.data && e.notification.data.url);
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (!c.url.startsWith(HOME)) continue;
      await c.focus();
      if (c.url !== url && 'navigate' in c) await c.navigate(url).catch(() => {});
      return;
    }
    await self.clients.openWindow(url);
  })());
});
