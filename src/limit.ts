// Giờ chờ cho lời gọi qua mạng. fetch của trình duyệt và của Supabase không tự bỏ cuộc: kết nối treo mà không báo lỗi thì bên gọi chờ mãi.
// Không dùng AbortSignal.any và AbortSignal.timeout vì iPhone đời cũ chưa có.

/** Quá `ms` mà chưa nhận xong câu trả lời thì coi như mất kết nối. `free` là những địa chỉ được phép lâu hơn. */
export const limited = (send: typeof fetch, ms: number, free?: RegExp): typeof fetch => (to, init) => {
  const url = typeof to === 'string' ? to : to instanceof URL ? to.href : to.url;
  if (free?.test(url)) return send(to, init);
  const stop = new AbortController(), own = init?.signal, pass = () => stop.abort(own?.reason);
  if (own?.aborted) pass(); else own?.addEventListener('abort', pass, { once: true });
  const timer = setTimeout(() => stop.abort(new DOMException('Quá giờ chờ.', 'TimeoutError')), ms);
  // Có câu trả lời rồi vẫn giữ giờ chờ, vì phần thân còn đang tải. Hẹn giờ này nổ sau khi đã xong thì không làm gì.
  return send(to, { ...init, signal: stop.signal }).catch(e => { clearTimeout(timer); throw e; });
};
