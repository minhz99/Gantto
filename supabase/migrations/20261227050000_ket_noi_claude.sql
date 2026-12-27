-- Kết nối Claude: hàm mcp cần biết địa chỉ bản web của công ty để mở trang đăng nhập. Chỉ thêm một hàm, không đụng tới dòng nào.

/* Chỉ hàm mcp gọi, bằng khoá bí mật của dự án. Rỗng là chưa đưa bản web lên. */
create function public.claude_web() returns text
language sql stable security definer set search_path = '' as $$ select coalesce((select s.url from private.site s), '') $$;
revoke all on function public.claude_web() from public, anon, authenticated;
grant execute on function public.claude_web() to service_role;
