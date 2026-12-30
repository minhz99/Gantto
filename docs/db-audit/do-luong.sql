-- Đo nhanh tình trạng database của một công ty. Chỉ đọc, chỉ dùng bảng thống kê, không quét bảng dữ liệu, không trả về dữ liệu cá nhân.
-- Dán vào SQL Editor trên trang Supabase, chạy từng câu. Gửi lại kết quả để điền vào STATE.md.
begin transaction read only;
set local statement_timeout = '5s';

-- 1. Tổng dung lượng và số kết nối.
select pg_size_pretty(pg_database_size(current_database())) as tong, pg_database_size(current_database()) as byte,
  (select count(*) from pg_stat_activity where datname = current_database()) as ket_noi, current_setting('max_connections') as toi_da;

-- 2. Mười bảng lớn nhất. Cần để ý auth.audit_log_entries và private.log.
select n.nspname || '.' || c.relname as bang, pg_size_pretty(pg_total_relation_size(c.oid)) as tong, pg_size_pretty(pg_indexes_size(c.oid)) as chi_muc,
  c.reltuples::bigint as so_dong_uoc_tinh, s.n_dead_tup as dong_chet, s.last_autovacuum
from pg_class c join pg_namespace n on n.oid = c.relnamespace left join pg_stat_all_tables s on s.relid = c.oid
where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema') order by pg_total_relation_size(c.oid) desc limit 10;

-- 3. Mười chỉ mục lớn nhất và số lần dùng kể từ lần đặt lại thống kê.
select s.schemaname || '.' || s.indexrelname as chi_muc, pg_size_pretty(pg_relation_size(s.indexrelid)) as co, s.idx_scan as so_lan_dung,
  (select stats_reset from pg_stat_database where datname = current_database()) as thong_ke_tu
from pg_stat_all_indexes s where s.schemaname in ('public', 'private', 'auth') order by pg_relation_size(s.indexrelid) desc limit 10;

-- 4. Truy vấn tốn nhất theo tổng thời gian.
select calls as so_lan, round(total_exec_time::numeric / 1000) as tong_giay, round(mean_exec_time::numeric, 1) as ms_moi_lan, round(max_exec_time::numeric) as ms_lau_nhat, left(query, 80) as cau_lenh
from extensions.pg_stat_statements order by total_exec_time desc limit 10;

rollback;
