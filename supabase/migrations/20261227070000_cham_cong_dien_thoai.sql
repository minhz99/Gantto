-- Bản web trên điện thoại được chấm công, chỉ hôm nay và hôm qua. Mỗi người mỗi buổi chỉ một dòng chấm công.
-- Chỉ thêm trigger và thay một hàm bằng bản cho cùng kết quả, không đụng tới dòng nào đang có. Dòng trùng có từ trước vẫn giữ, sửa buổi đó thì phải gộp lại.

/* Hôm nay theo giờ Việt Nam. */
create function private.vn_today() returns date
language sql stable set search_path = '' as $$ select (pg_catalog.timezone('UTC', now()) + interval '7 hours')::date $$;

/* Điện thoại chỉ ghi được bảng chấm công, và chỉ cho hôm nay, hôm qua. Ai được chấm cho ai vẫn do RLS theo vai quyết định. */
drop trigger no_phone on public.duties;
create function private.phone_days() returns trigger
language plpgsql security definer set search_path = '' as $$
declare first date := private.vn_today() - 1; last date := private.vn_today();
begin
  if not private.on_phone() then return coalesce(new, old); end if;
  if (tg_op <> 'INSERT' and old.date::date not between first and last) or (tg_op <> 'DELETE' and new.date::date not between first and last) then
    raise exception 'Trên điện thoại chỉ chấm được hôm nay và hôm qua.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger phone_days before insert or update or delete on public.duties for each row execute function private.phone_days();

/* Hai máy cùng chấm một buổi (máy tính chấm, điện thoại chấm lúc mất mạng rồi gửi sau) thì máy gửi sau bị từ chối như khi người khác vừa sửa.
   Kiểm ở cuối lần lưu, vì đổi loại công là xoá dòng cũ và thêm dòng mới trong cùng một lần. Việc ghi luôn đi lần lượt (private.lock_writes) nên không lọt được. */
create function private.one_per_shift() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.duties d where d.id = new.id and d.person = new.person and d.date = new.date and d.shift = new.shift)
    and exists (select from public.duties d where d.person = new.person and d.date = new.date and d.shift = new.shift and d.id <> new.id) then
    raise sqlstate 'PT409' using message = 'conflict';
  end if;
  return null;
end $$;
create constraint trigger one_per_shift after insert or update of person, date, shift on public.duties
  deferrable initially deferred for each row execute function private.one_per_shift();
create index duties_slot on public.duties (person, date, shift);

/* Như trước, chỉ thêm bước kiểm buổi trùng trước khi trả lời. */
create or replace function public.save(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  first bigint; c record; cur jsonb; nxt jsonb; k text; cols text; n int;
  saved jsonb[] := '{}'; -- mảng Postgres, vì nối dài một jsonb lớn rất chậm khi nhập cả file Excel
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  first := private.lock_writes();
  -- Thêm và sửa theo thứ tự people, projects, assignments, duties, trips, groups, settings, customers; xoá theo thứ tự ngược lại.
  for c in
    select r.tbl, r.id, nullif(r.b, 'null') as b, nullif(r.a, 'null') as a, r.pos from (
      select value ->> 'table' as tbl, value ->> 'id' as id, value -> 'before' as b, value -> 'after' as a,
        array_position(array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'], value ->> 'table') as pos
      from jsonb_array_elements(changes)) r
    order by nullif(r.a, 'null') is null, case when nullif(r.a, 'null') is null then -r.pos else r.pos end
  loop
    if c.pos is null or c.id is null or (c.a is null and c.b is null) or (c.a is not null and c.a ->> 'id' is distinct from c.id) then
      raise exception 'Thay đổi không hợp lệ.' using errcode = '22023';
    end if;
    execute format('select to_jsonb(x) from public.%I x where x.id = $1', c.tbl) into cur using c.id;
    continue when cur is not distinct from c.a;
    if (c.b is null) <> (cur is null) then raise sqlstate 'PT409' using message = 'conflict'; end if;
    if c.a is null then
      if cur || c.b <> cur then raise sqlstate 'PT409' using message = 'conflict'; end if;
      execute format('delete from public.%I x where x.id = $1', c.tbl) using c.id;
      nxt := null;
    elsif c.b is null then
      execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', c.tbl, c.tbl) using c.a;
      nxt := c.a;
    else
      nxt := cur;
      for k in select jsonb_object_keys(c.b || c.a) loop
        continue when c.b -> k is not distinct from c.a -> k or cur -> k is not distinct from c.a -> k;
        if cur -> k is distinct from c.b -> k then raise sqlstate 'PT409' using message = 'conflict'; end if;
        nxt := nxt || jsonb_build_object(k, c.a -> k);
      end loop;
      continue when nxt = cur;
      select string_agg(format('%I', attname), ', ' order by attnum) into cols from pg_catalog.pg_attribute
        where attrelid = format('public.%I', c.tbl)::regclass and attnum > 0 and not attisdropped;
      execute format('update public.%I x set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where x.id = $2', c.tbl, cols, cols, c.tbl)
        using nxt, c.id;
    end if;
    -- RLS không báo lỗi khi sửa hoặc xoá dòng không được phép, chỉ không đụng tới dòng nào.
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Bạn không có quyền sửa mục này.' using errcode = '42501'; end if;
    saved := array_append(saved, jsonb_build_object('table', c.tbl, 'id', c.id, 'before', cur, 'after', nxt));
  end loop;
  set constraints public.one_per_shift immediate; -- buổi bị chấm hai lần thì báo ngay ở đây, như khi người khác vừa sửa
  if cardinality(saved) > 0 then perform private.announce('db'); end if;
  return jsonb_build_object('from', first, 'seq', private.lock_writes(), 'saved', to_jsonb(saved));
end $$;

revoke all on function private.vn_today(), private.phone_days(), private.one_per_shift() from public, anon, authenticated;
