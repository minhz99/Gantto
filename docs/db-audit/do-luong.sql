-- Đo nhanh tình trạng database của một công ty. Chỉ đọc, chỉ dùng bảng thống kê, không quét bảng dữ liệu, không trả về dữ liệu cá nhân.
-- Dán cả file vào SQL Editor trên trang Supabase, không bôi đen dòng nào, bấm Run một lần. Gửi lại nguyên bảng kết quả để điền vào STATE.md.
-- Hai dòng đầu chỉ có tác dụng trong lần chạy này, nên phải chạy cùng câu đo.
set local statement_timeout = '5s';
set local transaction_read_only = on;

select phan, ten, gia_tri, chi_tiet from (
  -- 1. Tổng dung lượng và số kết nối.
  select 1 as so, '1. Tổng' as phan, 1::bigint as thu_tu, 'Dung lượng' as ten, pg_size_pretty(pg_database_size(current_database())) as gia_tri,
    pg_database_size(current_database()) || ' byte' as chi_tiet
  union all
  select 1, '1. Tổng', 2, 'Kết nối', (select count(*) from pg_stat_activity where datname = current_database())::text, 'tối đa ' || current_setting('max_connections')
  union all
  select 1, '1. Tổng', 3, 'Thống kê tính từ', coalesce((select stats_reset::text from pg_stat_database where datname = current_database()), 'chưa đặt lại lần nào'), null
  union all
  -- 2. Mười bảng lớn nhất. Cần để ý auth.audit_log_entries và private.log.
  (select 2, '2. Bảng', row_number() over (order by pg_total_relation_size(c.oid) desc), n.nspname || '.' || c.relname, pg_size_pretty(pg_total_relation_size(c.oid)),
    format('chỉ mục %s, khoảng %s dòng, %s dòng chết, dọn tự động %s', pg_size_pretty(pg_indexes_size(c.oid)), c.reltuples::bigint, coalesce(s.n_dead_tup, 0), coalesce(s.last_autovacuum::text, 'chưa lần nào'))
  from pg_class c join pg_namespace n on n.oid = c.relnamespace left join pg_stat_all_tables s on s.relid = c.oid
  where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema') order by pg_total_relation_size(c.oid) desc limit 10)
  union all
  -- 3. Mười chỉ mục lớn nhất và số lần dùng.
  (select 3, '3. Chỉ mục', row_number() over (order by pg_relation_size(s.indexrelid) desc), s.schemaname || '.' || s.indexrelname, pg_size_pretty(pg_relation_size(s.indexrelid)),
    format('dùng %s lần', s.idx_scan)
  from pg_stat_all_indexes s where s.schemaname in ('public', 'private', 'auth') order by pg_relation_size(s.indexrelid) desc limit 10)
  union all
  -- 4. Truy vấn tốn nhất theo tổng thời gian.
  (select 4, '4. Truy vấn', row_number() over (order by q.total_exec_time desc), left(regexp_replace(q.query, '\s+', ' ', 'g'), 80), round(q.total_exec_time::numeric / 1000) || ' giây',
    format('%s lần, mỗi lần %s ms, lâu nhất %s ms', q.calls, round(q.mean_exec_time::numeric, 1), round(q.max_exec_time::numeric))
  from extensions.pg_stat_statements q order by q.total_exec_time desc limit 10)
) k order by so, thu_tu;
