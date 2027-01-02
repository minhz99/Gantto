-- Do `npm run schema` tạo ra từ supabase/migrations, không sửa tay và không chạy lên Supabase.

-- ---------- Bảng ----------

-- private.admin_machine
--   one boolean not null default true
--   session uuid not null
--   aside uuid
--   device text not null
--   name text not null
--   at timestamp with time zone not null default now()
--   admin_machine_one_check: CHECK (one)
--   admin_machine_pkey: PRIMARY KEY (one)

-- private.backup_key
--   one boolean not null default true
--   pub text not null
--   wrapped text not null
--   at timestamp with time zone not null default now()
--   backup_key_one_check: CHECK (one)
--   backup_key_pkey: PRIMARY KEY (one)
--   backup_key_pub_check: CHECK (((length(pub) >= 80) AND (length(pub) <= 100)))
--   backup_key_wrapped_check: CHECK (((length(wrapped) >= 100) AND (length(wrapped) <= 400)))

-- private.backup_key_log
--   id bigint not null
--   at timestamp with time zone not null default now()
--   who uuid
--   pub text not null
--   backup_key_log_pkey: PRIMARY KEY (id)

-- private.beats
--   name text not null
--   since timestamp with time zone not null default now()
--   ok_at timestamp with time zone
--   fail_at timestamp with time zone
--   note text not null default ''::text
--   beats_name_check: CHECK ((name = ANY (ARRAY['sao-luu'::text, 'thong-bao'::text, 'don-dep'::text])))
--   beats_pkey: PRIMARY KEY (name)

-- private.calls
--   id uuid not null default gen_random_uuid()
--   who uuid not null
--   file uuid not null
--   op text not null
--   offer text not null
--   answer text
--   at timestamp with time zone not null default now()
--   calls_answer_check: CHECK (((length(answer) >= 1) AND (length(answer) <= 20000)))
--   calls_file_fkey: FOREIGN KEY (file) REFERENCES private.files(id) ON DELETE CASCADE
--   calls_offer_check: CHECK (((length(offer) >= 1) AND (length(offer) <= 20000)))
--   calls_op_check: CHECK ((op = ANY (ARRAY['gui'::text, 'tai'::text])))
--   calls_pkey: PRIMARY KEY (id)

-- private.claude_sessions
--   session uuid not null
--   account uuid not null
--   at timestamp with time zone not null default now()
--   claude_sessions_account_fkey: FOREIGN KEY (account) REFERENCES accounts(id) ON DELETE CASCADE
--   claude_sessions_pkey: PRIMARY KEY (session)

-- private.files
--   id uuid not null default gen_random_uuid()
--   project text not null
--   kind text not null
--   name text not null
--   size bigint not null
--   path text not null default ''::text
--   device text not null default ''::text
--   ready boolean not null default false
--   sender uuid
--   who text not null
--   at timestamp with time zone not null default now()
--   files_kind_check: CHECK ((kind = ANY (ARRAY['nop'::text, 'cu'::text])))
--   files_name_check: CHECK (((length(name) >= 1) AND (length(name) <= 200)))
--   files_pkey: PRIMARY KEY (id)
--   files_size_check: CHECK (((size >= 0) AND (size <= '1099511627776'::bigint)))

-- private.hub
--   one boolean not null default true
--   device text not null
--   name text not null
--   seen timestamp with time zone not null default now()
--   hub_device_check: CHECK (((length(device) >= 16) AND (length(device) <= 64)))
--   hub_name_check: CHECK (((length(name) >= 1) AND (length(name) <= 100)))
--   hub_one_check: CHECK (one)
--   hub_pkey: PRIMARY KEY (one)

-- private.log
--   seq bigint not null
--   at timestamp with time zone not null default now()
--   who uuid
--   tbl text not null
--   id text not null
--   before jsonb
--   after jsonb
--   log_pkey: PRIMARY KEY (seq)

-- private.migrations
--   name text not null
--   at timestamp with time zone not null default now()
--   migrations_pkey: PRIMARY KEY (name)

-- private.packs
--   first bigint not null
--   last bigint not null
--   since timestamp with time zone not null
--   until timestamp with time zone not null
--   rows integer not null
--   sha text not null
--   size bigint not null
--   device text not null
--   path text not null
--   at timestamp with time zone not null default now()
--   packs_check: CHECK ((last >= first))
--   packs_pkey: PRIMARY KEY (first)

-- private.pairings
--   id uuid not null default gen_random_uuid()
--   account uuid not null
--   code text not null
--   phone text
--   device text not null default ''::text
--   number text not null default ''::text
--   allowed boolean not null default false
--   at timestamp with time zone not null default now()
--   pairings_account_fkey: FOREIGN KEY (account) REFERENCES accounts(id) ON DELETE CASCADE
--   pairings_account_key: UNIQUE (account)
--   pairings_code_key: UNIQUE (code)
--   pairings_pkey: PRIMARY KEY (id)

-- private.parted
--   account uuid not null
--   person text not null
--   parted_account_fkey: FOREIGN KEY (account) REFERENCES accounts(id) ON DELETE CASCADE
--   parted_pkey: PRIMARY KEY (account)

-- private.phones
--   id uuid not null default gen_random_uuid()
--   account uuid not null
--   device text not null
--   phone text not null
--   session uuid
--   at timestamp with time zone not null default now()
--   phones_account_fkey: FOREIGN KEY (account) REFERENCES accounts(id) ON DELETE CASCADE
--   phones_pkey: PRIMARY KEY (id)
--   phones_session_key: UNIQUE (session)

-- private.push_key
--   one boolean not null default true
--   public text not null
--   at timestamp with time zone not null default now()
--   push_key_one_check: CHECK (one)
--   push_key_pkey: PRIMARY KEY (one)
--   push_key_public_check: CHECK ((public ~ '^[A-Za-z0-9_-]{87}$'::text))

-- private.push_subs
--   id uuid not null default gen_random_uuid()
--   phone uuid not null
--   endpoint text not null
--   p256dh text not null
--   auth text not null
--   morning smallint not null default 7
--   remind boolean not null default false
--   seq bigint not null default 0
--   day date
--   count smallint not null default 0
--   morning_on date
--   evening_on date
--   remind_on date
--   last_at timestamp with time zone
--   tried_at timestamp with time zone
--   at timestamp with time zone not null default now()
--   push_subs_auth_check: CHECK ((auth ~ '^[A-Za-z0-9_-]{22}$'::text))
--   push_subs_count_check: CHECK (((count >= 0) AND (count <= 50)))
--   push_subs_endpoint_check: CHECK (((endpoint ~ '^https://[a-z0-9.-]+/'::text) AND (length(endpoint) <= 1000)))
--   push_subs_endpoint_key: UNIQUE (endpoint)
--   push_subs_morning_check: CHECK (((morning >= 5) AND (morning <= 10)))
--   push_subs_p256dh_check: CHECK ((p256dh ~ '^[A-Za-z0-9_-]{87}$'::text))
--   push_subs_phone_fkey: FOREIGN KEY (phone) REFERENCES private.phones(id) ON DELETE CASCADE
--   push_subs_phone_key: UNIQUE (phone)
--   push_subs_pkey: PRIMARY KEY (id)

-- private.quota
--   one boolean not null default true
--   bytes bigint not null
--   quota_bytes_check: CHECK (((bytes >= 100000000) AND (bytes <= '100000000000000'::bigint)))
--   quota_one_check: CHECK (one)
--   quota_pkey: PRIMARY KEY (one)

-- private.seen
--   id uuid not null
--   seq bigint not null
--   seen_id_fkey: FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE
--   seen_pkey: PRIMARY KEY (id)

-- private.site
--   one boolean not null default true
--   url text not null
--   site_one_check: CHECK (one)
--   site_pkey: PRIMARY KEY (one)
--   site_url_check: CHECK ((url ~ '^https://[a-z0-9][a-z0-9.-]{1,250}/$'::text))

-- private.snapshots
--   id bigint not null
--   at timestamp with time zone not null default now()
--   kind text not null
--   seq bigint not null
--   data jsonb not null
--   snapshots_kind_check: CHECK ((kind = ANY (ARRAY['auto'::text, 'manual'::text, 'before'::text])))
--   snapshots_pkey: PRIMARY KEY (id)

-- private.temporary
--   id uuid not null
--   hash text not null
--   temporary_id_fkey: FOREIGN KEY (id) REFERENCES accounts(id) ON DELETE CASCADE
--   temporary_pkey: PRIMARY KEY (id)

-- private.trimmed
--   one boolean not null default true
--   seq bigint not null
--   trimmed_one_check: CHECK (one)
--   trimmed_pkey: PRIMARY KEY (one)

-- private.viewer_changed
--   id uuid not null
--   seq bigint not null
--   viewer_changed_id_fkey: FOREIGN KEY (id) REFERENCES accounts(id) ON DELETE CASCADE
--   viewer_changed_pkey: PRIMARY KEY (id)

-- public.accounts
--   id uuid not null
--   username text not null
--   name text not null
--   role text not null
--   person text not null default ''::text
--   active boolean not null default true
--   must_change boolean not null default true
--   temp_until timestamp with time zone
--   heir boolean not null default false
--   accounts_id_fkey: FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE
--   accounts_name_check: CHECK ((name <> ''::text))
--   accounts_pkey: PRIMARY KEY (id)
--   accounts_role_check: CHECK ((role = ANY (ARRAY['admin'::text, 'dieuphoi'::text, 'nhanvien'::text])))
--   accounts_username_key: UNIQUE (username)
--   quyền authenticated: SELECT
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.assignments
--   id text not null
--   person text not null
--   date text not null
--   kind text not null
--   project text not null
--   work text not null default ''::text
--   assignments_date_check: CHECK ((date ~ '^\d{4}-\d{2}-\d{2}$'::text))
--   assignments_id_check: CHECK ((id <> ''::text))
--   assignments_kind_check: CHECK ((kind = ANY (ARRAY['khaosat'::text, 'hientruong'::text, 'nghi'::text, 'trong'::text, 'dichuyen'::text, 'baocao'::text, 'dihoc'::text])))
--   assignments_person_fkey: FOREIGN KEY (person) REFERENCES people(id)
--   assignments_pkey: PRIMARY KEY (id)
--   assignments_work_check: CHECK ((length(work) <= 60))
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.customers
--   id text not null
--   name text not null
--   short text not null default ''::text
--   customers_id_check: CHECK (((length(id) >= 1) AND (length(id) <= 60)))
--   customers_name_check: CHECK (((length(btrim(name)) >= 1) AND (length(btrim(name)) <= 300)))
--   customers_pkey: PRIMARY KEY (id)
--   customers_short_check: CHECK ((length(short) <= 300))
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.duties
--   id text not null
--   person text not null
--   date text not null
--   place text not null
--   shift text not null
--   duties_date_check: CHECK ((date ~ '^\d{4}-\d{2}-\d{2}$'::text))
--   duties_id_check: CHECK ((id <> ''::text))
--   duties_person_fkey: FOREIGN KEY (person) REFERENCES people(id)
--   duties_pkey: PRIMARY KEY (id)
--   duties_place_check: CHECK (((length(place) >= 1) AND (length(place) <= 60)))
--   duties_shift_check: CHECK ((shift = ANY (ARRAY['S'::text, 'C'::text])))
--   one_per_shift: TRIGGER DEFERRABLE INITIALLY DEFERRED
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.groups
--   id text not null
--   name text not null
--   members jsonb not null
--   groups_id_check: CHECK ((id <> ''::text))
--   groups_members_check: CHECK (private.viewers_ok(members))
--   groups_name_check: CHECK ((name <> ''::text))
--   groups_pkey: PRIMARY KEY (id)
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.people
--   id text not null
--   name text not null
--   short text not null
--   dept text not null
--   active boolean not null
--   team text not null default ''::text
--   people_dept_check: CHECK ((dept = ANY (ARRAY['KT'::text, 'KD'::text])))
--   people_id_check: CHECK ((id <> ''::text))
--   people_pkey: PRIMARY KEY (id)
--   people_team_check: CHECK ((length(team) <= 60))
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.projects
--   id text not null
--   code text not null
--   company text not null
--   type text not null
--   status text not null
--   tech text not null
--   sales text not null
--   signed text not null
--   deadline text not null
--   milestones jsonb not null
--   industry text not null
--   toe numeric not null
--   address text not null
--   contact text not null
--   proposed text not null
--   applied text not null
--   note text not null
--   shared boolean not null default false
--   viewers jsonb not null default '[]'::jsonb
--   helpers jsonb not null default '[]'::jsonb
--   phone text not null default ''::text
--   "auditYear" text not null default ''::text
--   "auditBy" text not null default ''::text
--   "firstAudit" boolean not null default false
--   copies integer not null default 0
--   products jsonb not null default '[]'::jsonb
--   waiting text not null default ''::text
--   "waitingSince" text not null default ''::text
--   data jsonb not null default '[]'::jsonb
--   extra jsonb not null default '{}'::jsonb
--   units jsonb not null default '[]'::jsonb
--   phase text not null default ''::text
--   rights jsonb not null default '{}'::jsonb
--   projects_auditYear_check: CHECK (("auditYear" ~ '^(\d{4})?$'::text))
--   projects_copies_check: CHECK ((copies >= 0))
--   projects_data_check: CHECK (private.data_ok(data))
--   projects_deadline_check: CHECK ((deadline ~ '^(\d{4}-\d{2}-\d{2})?$'::text))
--   projects_extra_check: CHECK (private.extra_ok(extra))
--   projects_helpers_check: CHECK (private.viewers_ok(helpers))
--   projects_id_check: CHECK ((id <> ''::text))
--   projects_milestones_check: CHECK (private.milestones_ok(milestones))
--   projects_phase_check: CHECK ((length(phase) <= 60))
--   projects_pkey: PRIMARY KEY (id)
--   projects_products_check: CHECK (private.products_ok(products))
--   projects_rights_check: CHECK (private.rights_ok(rights))
--   projects_signed_check: CHECK ((signed ~ '^(\d{4}-\d{2}-\d{2})?$'::text))
--   projects_status_check: CHECK ((status = ANY (ARRAY['auto'::text, 'sap'::text, 'lam'::text, 'viet'::text, 'duyet'::text, 'tamdung'::text, 'xong'::text])))
--   projects_units_check: CHECK (private.units_ok(units))
--   projects_viewers_check: CHECK (private.viewers_ok(viewers))
--   projects_waitingSince_check: CHECK (("waitingSince" ~ '^(\d{4}-\d{2}-\d{2})?$'::text))
--   projects_waiting_check: CHECK ((length(waiting) <= 60))
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.settings
--   id text not null
--   tech text not null
--   sales text not null
--   max integer not null
--   steps jsonb not null
--   office numeric not null
--   trip numeric not null
--   "satOffice" numeric not null
--   "satTrip" numeric not null
--   copies boolean not null
--   audit text not null
--   fields jsonb not null default '[]'::jsonb
--   works jsonb not null default '[]'::jsonb
--   marks jsonb not null default '[]'::jsonb
--   jobs jsonb not null default '[]'::jsonb
--   types jsonb not null default '[]'::jsonb
--   rules jsonb not null default '{}'::jsonb
--   settings_audit_check: CHECK ((length(audit) <= 60))
--   settings_fields_check: CHECK (private.fields_ok(fields))
--   settings_id_check: CHECK ((id = 'company'::text))
--   settings_jobs_check: CHECK (private.jobs_ok(jobs))
--   settings_marks_check: CHECK (private.marks_ok(marks))
--   settings_max_check: CHECK (((max >= 0) AND (max <= 999)))
--   settings_office_check: CHECK (((office >= (0)::numeric) AND (office <= (10)::numeric)))
--   settings_pkey: PRIMARY KEY (id)
--   settings_rules_check: CHECK (private.rules_ok(rules))
--   settings_sales_check: CHECK (((length(btrim(sales)) >= 1) AND (length(btrim(sales)) <= 40)))
--   settings_satOffice_check: CHECK ((("satOffice" >= (0)::numeric) AND ("satOffice" <= (10)::numeric)))
--   settings_satTrip_check: CHECK ((("satTrip" >= (0)::numeric) AND ("satTrip" <= (10)::numeric)))
--   settings_steps_check: CHECK (private.steps_ok(steps))
--   settings_tech_check: CHECK (((length(btrim(tech)) >= 1) AND (length(btrim(tech)) <= 40)))
--   settings_trip_check: CHECK (((trip >= (0)::numeric) AND (trip <= (10)::numeric)))
--   settings_types_check: CHECK (private.types_ok(types))
--   settings_works_check: CHECK (private.works_ok(works))
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- public.trips
--   id text not null
--   project text not null
--   survey boolean not null
--   title text not null
--   place text not null
--   "from" text not null
--   "to" text not null
--   month text not null
--   firm boolean not null
--   people jsonb not null
--   works jsonb not null
--   step text not null default ''::text
--   gear jsonb not null default '[]'::jsonb
--   trips_check: CHECK (((("from" ~ '^\d{4}-\d{2}-\d{2}$'::text) AND ("to" ~ '^\d{4}-\d{2}-\d{2}$'::text) AND ("from" <= "to") AND (month = ''::text)) OR (("from" = ''::text) AND ("to" = ''::text) AND (month ~ '^\d{4}-\d{2}$'::text))))
--   trips_gear_check: CHECK (private.gear_ok(gear))
--   trips_id_check: CHECK ((id <> ''::text))
--   trips_people_check: CHECK (private.crew_ok(people))
--   trips_pkey: PRIMARY KEY (id)
--   trips_place_check: CHECK ((length(place) <= 300))
--   trips_step_check: CHECK ((length(step) <= 200))
--   trips_title_check: CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 300)))
--   trips_works_check: CHECK (private.viewers_ok(works))
--   quyền authenticated: DELETE, INSERT, SELECT, UPDATE
--   quyền service_role: DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE

-- ---------- Chỉ mục ----------

CREATE UNIQUE INDEX admin_machine_pkey ON private.admin_machine USING btree (one);
CREATE UNIQUE INDEX backup_key_log_pkey ON private.backup_key_log USING btree (id);
CREATE UNIQUE INDEX backup_key_pkey ON private.backup_key USING btree (one);
CREATE UNIQUE INDEX beats_pkey ON private.beats USING btree (name);
CREATE UNIQUE INDEX calls_pkey ON private.calls USING btree (id);
CREATE INDEX calls_who ON private.calls USING btree (who);
CREATE INDEX claude_sessions_account ON private.claude_sessions USING btree (account);
CREATE UNIQUE INDEX claude_sessions_pkey ON private.claude_sessions USING btree (session);
CREATE UNIQUE INDEX files_pkey ON private.files USING btree (id);
CREATE INDEX files_project ON private.files USING btree (project);
CREATE UNIQUE INDEX hub_pkey ON private.hub USING btree (one);
CREATE UNIQUE INDEX log_pkey ON private.log USING btree (seq);
CREATE INDEX log_projects ON private.log USING btree (at) WHERE (tbl = 'projects'::text);
CREATE UNIQUE INDEX migrations_pkey ON private.migrations USING btree (name);
CREATE UNIQUE INDEX packs_pkey ON private.packs USING btree (first);
CREATE UNIQUE INDEX pairings_account_key ON private.pairings USING btree (account);
CREATE UNIQUE INDEX pairings_code_key ON private.pairings USING btree (code);
CREATE UNIQUE INDEX pairings_pkey ON private.pairings USING btree (id);
CREATE UNIQUE INDEX parted_pkey ON private.parted USING btree (account);
CREATE INDEX phones_account ON private.phones USING btree (account);
CREATE UNIQUE INDEX phones_pkey ON private.phones USING btree (id);
CREATE UNIQUE INDEX phones_session_key ON private.phones USING btree (session);
CREATE UNIQUE INDEX push_key_pkey ON private.push_key USING btree (one);
CREATE UNIQUE INDEX push_subs_endpoint_key ON private.push_subs USING btree (endpoint);
CREATE UNIQUE INDEX push_subs_phone_key ON private.push_subs USING btree (phone);
CREATE UNIQUE INDEX push_subs_pkey ON private.push_subs USING btree (id);
CREATE UNIQUE INDEX quota_pkey ON private.quota USING btree (one);
CREATE UNIQUE INDEX seen_pkey ON private.seen USING btree (id);
CREATE UNIQUE INDEX site_pkey ON private.site USING btree (one);
CREATE UNIQUE INDEX snapshots_pkey ON private.snapshots USING btree (id);
CREATE UNIQUE INDEX temporary_pkey ON private.temporary USING btree (id);
CREATE UNIQUE INDEX trimmed_pkey ON private.trimmed USING btree (one);
CREATE UNIQUE INDEX viewer_changed_pkey ON private.viewer_changed USING btree (id);
CREATE UNIQUE INDEX accounts_one_heir ON public.accounts USING btree (heir) WHERE heir;
CREATE UNIQUE INDEX accounts_pkey ON public.accounts USING btree (id);
CREATE UNIQUE INDEX accounts_username_key ON public.accounts USING btree (username);
CREATE INDEX assignments_person_idx ON public.assignments USING btree (person);
CREATE UNIQUE INDEX assignments_pkey ON public.assignments USING btree (id);
CREATE INDEX assignments_project_idx ON public.assignments USING btree (project);
CREATE UNIQUE INDEX customers_pkey ON public.customers USING btree (id);
CREATE INDEX duties_person_idx ON public.duties USING btree (person);
CREATE UNIQUE INDEX duties_pkey ON public.duties USING btree (id);
CREATE INDEX duties_slot ON public.duties USING btree (person, date, shift);
CREATE UNIQUE INDEX groups_pkey ON public.groups USING btree (id);
CREATE UNIQUE INDEX people_pkey ON public.people USING btree (id);
CREATE UNIQUE INDEX projects_pkey ON public.projects USING btree (id);
CREATE INDEX projects_sales_idx ON public.projects USING btree (sales);
CREATE INDEX projects_tech_idx ON public.projects USING btree (tech);
CREATE UNIQUE INDEX settings_pkey ON public.settings USING btree (id);
CREATE UNIQUE INDEX trips_pkey ON public.trips USING btree (id);
CREATE INDEX trips_project ON public.trips USING btree (project);

-- ---------- Trigger ----------

CREATE CONSTRAINT TRIGGER one_per_shift AFTER INSERT OR UPDATE OF person, date, shift ON public.duties DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.one_per_shift();
CREATE TRIGGER account_locked AFTER UPDATE OF active ON public.accounts FOR EACH ROW WHEN ((old.active AND (NOT new.active))) EXECUTE FUNCTION private.account_locked();
CREATE TRIGGER announce AFTER UPDATE ON public.accounts FOR EACH STATEMENT EXECUTE FUNCTION private.accounts_changed();
CREATE TRIGGER check_refs BEFORE INSERT OR UPDATE OF project ON public.assignments FOR EACH ROW EXECUTE FUNCTION private.check_refs();
CREATE TRIGGER check_refs BEFORE INSERT OR UPDATE OF tech, sales ON public.projects FOR EACH ROW EXECUTE FUNCTION private.check_refs();
CREATE TRIGGER check_units BEFORE INSERT OR UPDATE OF units ON public.projects FOR EACH ROW EXECUTE FUNCTION private.check_refs();
CREATE TRIGGER check_unused BEFORE DELETE ON public.people FOR EACH ROW EXECUTE FUNCTION private.check_refs();
CREATE TRIGGER check_unused BEFORE DELETE ON public.projects FOR EACH ROW EXECUTE FUNCTION private.check_refs();
CREATE TRIGGER fill_new_columns BEFORE INSERT ON public.assignments FOR EACH ROW EXECUTE FUNCTION private.fill_new_columns();
CREATE TRIGGER fill_new_columns BEFORE INSERT ON public.people FOR EACH ROW EXECUTE FUNCTION private.fill_new_columns();
CREATE TRIGGER fill_new_columns BEFORE INSERT ON public.projects FOR EACH ROW EXECUTE FUNCTION private.fill_new_columns();
CREATE TRIGGER fill_new_columns BEFORE INSERT ON public.settings FOR EACH ROW EXECUTE FUNCTION private.fill_new_columns();
CREATE TRIGGER fill_new_columns BEFORE INSERT ON public.trips FOR EACH ROW EXECUTE FUNCTION private.fill_new_columns();
CREATE TRIGGER keep_admin AFTER UPDATE ON public.accounts REFERENCING OLD TABLE AS before_rows NEW TABLE AS after_rows FOR EACH STATEMENT EXECUTE FUNCTION private.keep_admin();
CREATE TRIGGER keep_admin_new AFTER INSERT ON public.accounts REFERENCING NEW TABLE AS after_rows FOR EACH STATEMENT EXECUTE FUNCTION private.keep_admin();
CREATE TRIGGER keep_leads BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION private.keep_leads();
CREATE TRIGGER keep_login BEFORE UPDATE ON auth.users FOR EACH ROW EXECUTE FUNCTION private.keep_login();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON private.backup_key FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON private.calls FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON private.files FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON private.hub FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON private.push_key FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON private.site FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.accounts FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.assignments FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.customers FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.groups FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.people FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.projects FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.settings FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER no_phone BEFORE INSERT OR DELETE OR UPDATE ON public.trips FOR EACH STATEMENT EXECUTE FUNCTION private.no_phone();
CREATE TRIGGER part_person AFTER INSERT OR DELETE ON public.people FOR EACH ROW EXECUTE FUNCTION private.part_person();
CREATE TRIGGER phone_days BEFORE INSERT OR DELETE OR UPDATE ON public.duties FOR EACH ROW EXECUTE FUNCTION private.phone_days();
CREATE TRIGGER staff_duties BEFORE INSERT OR DELETE OR UPDATE ON public.duties FOR EACH ROW EXECUTE FUNCTION private.staff_duties();
CREATE TRIGGER temporary_issued AFTER INSERT OR UPDATE OF must_change ON public.accounts FOR EACH ROW WHEN (new.must_change) EXECUTE FUNCTION private.temporary_issued();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.duties FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.groups FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.people FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER track AFTER INSERT OR DELETE OR UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION private.track();
CREATE TRIGGER viewer_changed AFTER UPDATE OF role, person, active ON public.accounts FOR EACH ROW WHEN ((((old.role IS DISTINCT FROM new.role) OR (old.person IS DISTINCT FROM new.person)) OR (old.active IS DISTINCT FROM new.active))) EXECUTE FUNCTION private.viewer_changed();

-- ---------- Phân quyền theo dòng ----------

create policy "sửa" on public.accounts for update to authenticated
  using ((( SELECT private.role() AS role) = 'admin'::text))
  with check ((( SELECT private.role() AS role) = 'admin'::text));
create policy "đọc" on public.accounts for select to authenticated
  using (((id = ( SELECT auth.uid() AS uid)) OR (( SELECT private.role() AS role) = 'admin'::text)));
create policy "sửa" on public.assignments for update to authenticated
  using (( SELECT private.manages() AS manages))
  with check (( SELECT private.manages() AS manages));
create policy "thêm" on public.assignments for insert to authenticated
  with check (( SELECT private.manages() AS manages));
create policy "xoá" on public.assignments for delete to authenticated
  using (( SELECT private.manages() AS manages));
create policy "đọc" on public.assignments for select to authenticated
  using ((( SELECT private.manages() AS manages) OR ((( SELECT private.role() AS role) = 'nhanvien'::text) AND ((person = ( SELECT private.person() AS person)) OR (project IN ( SELECT private.my_projects() AS my_projects))))));
create policy "sửa" on public.customers for update to authenticated
  using (( SELECT private.manages() AS manages))
  with check (( SELECT private.manages() AS manages));
create policy "thêm" on public.customers for insert to authenticated
  with check (( SELECT private.manages() AS manages));
create policy "xoá" on public.customers for delete to authenticated
  using (( SELECT private.manages() AS manages));
create policy "đọc" on public.customers for select to authenticated
  using ((( SELECT private.manages() AS manages) OR (name IN ( SELECT p.company
   FROM projects p
  WHERE (p.id IN ( SELECT private.my_projects() AS my_projects)))) OR ((short <> ''::text) AND (short IN ( SELECT p.company
   FROM projects p
  WHERE (p.id IN ( SELECT private.my_projects() AS my_projects)))))));
create policy "sửa" on public.duties for update to authenticated
  using (( SELECT private.manages() AS manages))
  with check (( SELECT private.manages() AS manages));
create policy "sửa của mình" on public.duties for update to authenticated
  using (((( SELECT private.role() AS role) = 'nhanvien'::text) AND (person = ( SELECT private.person() AS person))))
  with check (((( SELECT private.role() AS role) = 'nhanvien'::text) AND (person = ( SELECT private.person() AS person))));
create policy "thêm" on public.duties for insert to authenticated
  with check (( SELECT private.manages() AS manages));
create policy "thêm của mình" on public.duties for insert to authenticated
  with check (((( SELECT private.role() AS role) = 'nhanvien'::text) AND (person = ( SELECT private.person() AS person))));
create policy "xoá" on public.duties for delete to authenticated
  using (( SELECT private.manages() AS manages));
create policy "xoá của mình" on public.duties for delete to authenticated
  using (((( SELECT private.role() AS role) = 'nhanvien'::text) AND (person = ( SELECT private.person() AS person))));
create policy "đọc" on public.duties for select to authenticated
  using ((( SELECT private.manages() AS manages) OR ((( SELECT private.role() AS role) = 'nhanvien'::text) AND (person = ( SELECT private.person() AS person)))));
create policy "đọc của nhau" on public.duties for select to authenticated
  using (( SELECT private.sees_duties() AS sees_duties));
create policy "sửa" on public.groups for update to authenticated
  using (( SELECT private.manages() AS manages))
  with check (( SELECT private.manages() AS manages));
create policy "thêm" on public.groups for insert to authenticated
  with check (( SELECT private.manages() AS manages));
create policy "xoá" on public.groups for delete to authenticated
  using (( SELECT private.manages() AS manages));
create policy "đọc" on public.groups for select to authenticated
  using (( SELECT private.manages() AS manages));
create policy "sửa" on public.people for update to authenticated
  using (( SELECT private.manages() AS manages))
  with check (( SELECT private.manages() AS manages));
create policy "thêm" on public.people for insert to authenticated
  with check (( SELECT private.manages() AS manages));
create policy "xoá" on public.people for delete to authenticated
  using (( SELECT private.manages() AS manages));
create policy "đọc" on public.people for select to authenticated
  using ((( SELECT private.role() AS role) = ANY (ARRAY['admin'::text, 'dieuphoi'::text, 'nhanvien'::text])));
create policy "sửa" on public.projects for update to authenticated
  using ((( SELECT private.manages() AS manages) OR ((( SELECT private.role() AS role) = 'nhanvien'::text) AND private.edits(tech, sales, units, helpers, rights, ( SELECT private.person() AS person)))))
  with check ((( SELECT private.manages() AS manages) OR ((( SELECT private.role() AS role) = 'nhanvien'::text) AND private.edits(tech, sales, units, helpers, rights, ( SELECT private.person() AS person)))));
create policy "thêm" on public.projects for insert to authenticated
  with check (( SELECT private.manages() AS manages));
create policy "xoá" on public.projects for delete to authenticated
  using (( SELECT private.manages() AS manages));
create policy "đọc" on public.projects for select to authenticated
  using ((( SELECT private.manages() AS manages) OR ((( SELECT private.role() AS role) = 'nhanvien'::text) AND (id IN ( SELECT private.my_projects() AS my_projects)))));
create policy "sửa" on public.settings for update to authenticated
  using ((( SELECT private.role() AS role) = 'admin'::text))
  with check ((( SELECT private.role() AS role) = 'admin'::text));
create policy "thêm" on public.settings for insert to authenticated
  with check ((( SELECT private.role() AS role) = 'admin'::text));
create policy "xoá" on public.settings for delete to authenticated
  using ((( SELECT private.role() AS role) = 'admin'::text));
create policy "đọc" on public.settings for select to authenticated
  using ((( SELECT private.role() AS role) IS NOT NULL));
create policy "sửa" on public.trips for update to authenticated
  using (( SELECT private.manages() AS manages))
  with check (( SELECT private.manages() AS manages));
create policy "thêm" on public.trips for insert to authenticated
  with check (( SELECT private.manages() AS manages));
create policy "xoá" on public.trips for delete to authenticated
  using (( SELECT private.manages() AS manages));
create policy "đọc" on public.trips for select to authenticated
  using ((( SELECT private.manages() AS manages) OR ((( SELECT private.role() AS role) = 'nhanvien'::text) AND ((project = ''::text) OR (project IN ( SELECT private.my_projects() AS my_projects))))));
create policy "nghe báo thay đổi" on realtime.messages for select to authenticated
  using (((( SELECT private.role() AS role) IS NOT NULL) AND (( SELECT realtime.topic() AS topic) = 'qlda'::text) AND (extension = 'broadcast'::text)));
create policy "thay bản cài" on storage.objects for update to authenticated
  using (((bucket_id = 'ban-cai'::text) AND (( SELECT private.role() AS role) = 'admin'::text)))
  with check (((bucket_id = 'ban-cai'::text) AND (( SELECT private.role() AS role) = 'admin'::text)));
create policy "tải bản cài" on storage.objects for select to authenticated
  using (((bucket_id = 'ban-cai'::text) AND (( SELECT private.role() AS role) IS NOT NULL)));
create policy "xoá bản cài" on storage.objects for delete to authenticated
  using (((bucket_id = 'ban-cai'::text) AND (( SELECT private.role() AS role) = 'admin'::text)));
create policy "đăng bản cài" on storage.objects for insert to authenticated
  with check (((bucket_id = 'ban-cai'::text) AND (( SELECT private.role() AS role) = 'admin'::text)));

-- ---------- Hàm ----------

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.account_locked()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from auth.sessions s where s.user_id = new.id;
  return null;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.accounts_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.announce('accounts');
  return null;
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.announce(event text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform realtime.send('{}'::jsonb, event, 'qlda', true);
exception when others then raise warning 'Không báo được thay đổi: %', sqlerrm;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.base_of(rules jsonb, role text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  with u as (select coalesce((select x ->> 'unit' from jsonb_array_elements(coalesce(rules -> 'roles', '[]')) x where x ->> 'key' = role limit 1), role) as unit)
  select case when u.unit in ('', 'KD') then u.unit else coalesce((select t ->> 'base' from jsonb_array_elements(coalesce(rules -> 'teams', '[]')) t where t ->> 'key' = u.unit limit 1), 'KT') end from u
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.beat(job text, problem text DEFAULT ''::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into private.beats as b (name, ok_at, fail_at, note)
    values (job, case when problem = '' then now() end, case when problem <> '' then now() end, left(problem, 300))
    on conflict (name) do update set ok_at = coalesce(excluded.ok_at, b.ok_at), fail_at = coalesce(excluded.fail_at, b.fail_at), note = excluded.note
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.called(c jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select array_remove(array[c ->> 'name', nullif(c ->> 'short', '')], null) $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.changed(since bigint)
 RETURNS TABLE(tbl text, id text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select distinct l.tbl, l.id from private.log l where l.seq > since $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.changed_for_me(since bigint)
 RETURNS TABLE(tbl text, id text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me text := private.person(); mine text[]; named text[]; renamed text[]; every_duty boolean := private.sees_duties();
begin
  mine := array(select private.my_projects() union
    select l.id from private.log l where l.seq > since and l.tbl = 'projects' and (private.shows(l.before, me) or private.shows(l.after, me)));
  -- Tên khách hàng của những dự án đó, và riêng những tên vừa đổi: khách hàng ấy có thể vừa hiện ra hoặc không còn được xem.
  renamed := array(select n.name from private.log l cross join lateral (values (l.before ->> 'company'), (l.after ->> 'company')) n (name)
    where l.seq > since and l.tbl = 'projects' and l.id = any (mine) and n.name is not null and l.before -> 'company' is distinct from l.after -> 'company');
  named := renamed || array(select p.company from public.projects p where p.id = any (mine));
  return query select 'customers', c.id from public.customers c where private.called(to_jsonb(c)) && renamed
    union select distinct l.tbl, l.id from private.log l where l.seq > since and case l.tbl
    when 'people' then true when 'settings' then true when 'trips' then true
    when 'projects' then l.id = any (mine)
    when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
      or coalesce(l.before ->> 'project' = any (mine), false) or coalesce(l.after ->> 'project' = any (mine), false)
    when 'duties' then every_duty or coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
    when 'customers' then private.called(l.before) && named or private.called(l.after) && named
    else false end;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.check_refs()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ok boolean;
begin
  if tg_op = 'DELETE' then
    ok := case tg_table_name
      when 'people' then not exists (select from public.projects p where private.leads(p.tech, p.sales, p.units, old.id))
      else not exists (select from public.assignments where project = old.id) end;
  elsif tg_table_name = 'projects' then
    ok := (new.tech = '' or exists (select from public.people where id = new.tech))
      and (new.sales = '' or exists (select from public.people where id = new.sales))
      and not exists (select from jsonb_array_elements(coalesce(new.units, '[]')) u, jsonb_array_elements_text(u -> 'people') x where not exists (select from public.people p where p.id = x));
  else
    ok := new.project = '' or exists (select from public.projects where id = new.project);
  end if;
  if not ok then raise exception 'Bản ghi trỏ tới mục không tồn tại.' using errcode = '23503'; end if;
  return coalesce(new, old);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.crew_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 200
    and (select coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'person', '')) between 1 and 200
      and coalesce(jsonb_typeof(x -> 'role') = 'string', false) and length(x ->> 'role') <= 60), true) from jsonb_array_elements(v) x) end
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.data_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'name') is not distinct from 'string'
        and coalesce(x ->> 'state' in ('thieu', 'co', 'khong'), false))
      from jsonb_array_elements(v) x), true) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.dates_of(p jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object('deadline', coalesce(p ->> 'deadline', ''), 'milestones', coalesce(p -> 'milestones', '[]'), 'products', coalesce(p -> 'products', '[]'))
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.due_dates(products jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_object_agg(x ->> 'id', x ->> 'deadline'), '{}') from jsonb_array_elements(products) x
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.duty_open()
 RETURNS date
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k jsonb := (select s.rules -> 'lock' from public.settings s limit 1); d date := private.vn_today(); n int; first date;
begin
  if jsonb_typeof(k) is distinct from 'object' or k ->> 'n' is null or k ->> 'n' !~ '^\d{1,3}$' then return null; end if;
  n := (k ->> 'n')::int;
  if k ->> 'by' = 'ngay' then return d - n; end if;
  if k ->> 'by' is distinct from 'thang' then return null; end if;
  first := d - (extract(day from d)::int - 1);
  return case when extract(day from d)::int >= n then first else (first - interval '1 month')::date end;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.ed25519_ok(message bytea, signature bytea, key bytea)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  p constant numeric := 57896044618658097711785492504343953926634992332820282019728792003956564819949; -- 2^255 - 19
  n constant numeric := 7237005577332262213973186563042994240857116359379907606001950938285454250989; -- số điểm của nhóm
  d constant numeric := 37095705934669439343138083508754565189542113879843219016388785533085940283555;
  root constant numeric := 19681161376707505956807079304988542015446066515923890162744021073123829784752; -- căn bậc hai của -1
  gx constant numeric := 15112221349535400772501151409588531511454012693041857206046113283949847762202;
  gy constant numeric := 46316835694926478169428394003475163141307993866256225615783033603165251855960;
  half constant numeric := 57896044618658097711785492504343953926634992332820282019728792003956564819968; -- 2^255
  s numeric; k numeric; x numeric; y numeric; u numeric; v numeric; z numeric; i int;
  base numeric[]; minus numeric[]; pair numeric[]; q numeric[] := array[0, 1, 1, 0]; a int[]; b int[];
begin
  if message is null or coalesce(length(signature), 0) <> 64 or coalesce(length(key), 0) <> 32 then return false; end if;
  s := private.le(substr(signature, 33));
  if s >= n then return false; end if;
  -- Điểm của khoá công khai, từ y và dấu của x.
  y := private.le(key) % half;
  u := (y * y - 1 + p) % p; v := (d * (y * y % p) + 1) % p;
  x := u * private.pow_mod(v, 3, p) % p * private.pow_mod(u * private.pow_mod(v, 7, p), div(p - 5, 8), p) % p;
  if v * (x * x % p) % p <> u then x := x * root % p; end if;
  if y >= p or v * (x * x % p) % p <> u or x = 0 then return false; end if;
  if x % 2 <> get_bit(key, 255) then x := p - x; end if;
  -- s·B - k·A phải ra đúng nửa đầu của chữ ký.
  k := private.le(sha512(substr(signature, 1, 32) || key || message)) % n;
  base := array[gx, gy, 1, gx * gy % p]; minus := array[p - x, y, 1, (p - x) * y % p]; pair := private.ed_add(base, minus, p, 2 * d % p);
  for i in 0 .. 252 loop a[i] := s % 2; s := div(s, 2); b[i] := k % 2; k := div(k, 2); end loop;
  for i in reverse 252 .. 0 loop
    q := private.ed_add(q, q, p, 2 * d % p);
    if a[i] + b[i] > 0 then q := private.ed_add(q, case when a[i] = 0 then minus when b[i] = 0 then base else pair end, p, 2 * d % p); end if;
  end loop;
  z := private.pow_mod(q[3], p - 2, p);
  return q[2] * z % p + half * (q[1] * z % p % 2) = private.le(substr(signature, 1, 32));
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.ed_add(a numeric[], b numeric[], p numeric, d2 numeric)
 RETURNS numeric[]
 LANGUAGE plpgsql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$
declare
  k numeric := (a[2] - a[1] + p) * (b[2] - b[1] + p) % p; l numeric := (a[2] + a[1]) * (b[2] + b[1]) % p;
  c numeric := a[4] * d2 % p * b[4] % p; d numeric := 2 * a[3] * b[3] % p;
  e numeric := l - k + p; f numeric := d - c + p; g numeric := d + c; h numeric := l + k;
begin
  return array[e * f % p, g * h % p, f * g % p, e * h % p];
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.edits(tech text, sales text, units jsonb, helpers jsonb, own jsonb, me text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.rights(tech, sales, units, helpers, own, me) && '{thongtin,moc,xong,han,khach,hotro}'
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.extra_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'object' then false else
    (select count(*) <= 200 and coalesce(bool_and(jsonb_typeof(x.value) = 'string' and length(x.key) between 1 and 60 and length(x.value #>> '{}') <= 2000), true) from jsonb_each(v) x) end
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.fields_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 100 and coalesce(x ->> 'kind' in ('chu', 'so', 'ngay', 'co'), false)), true)
      from jsonb_array_elements(v) x) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.fill_new_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_table_name = 'projects' then new.extra := coalesce(new.extra, '{}'); new.units := coalesce(new.units, '[]'); new.phase := coalesce(new.phase, ''); new.rights := coalesce(new.rights, '{}');
  elsif tg_table_name = 'trips' then new.step := coalesce(new.step, ''); new.gear := coalesce(new.gear, '[]');
  elsif tg_table_name = 'people' then new.team := coalesce(new.team, '');
  elsif tg_table_name = 'assignments' then new.work := coalesce(new.work, '');
  else new.fields := coalesce(new.fields, '[]'); new.works := coalesce(new.works, '[]'); new.marks := coalesce(new.marks, '[]'); new.jobs := coalesce(new.jobs, '[]'); new.types := coalesce(new.types, '[]'); new.rules := coalesce(new.rules, '{}'); end if;
  return new;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.gear_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 100
    and (select coalesce(bool_and(jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'name') = 'string' and length(btrim(x ->> 'name')) between 1 and 100
      and jsonb_typeof(x -> 'count') = 'number' and (x ->> 'count')::numeric between 1 and 999 and (x ->> 'count')::numeric = trunc((x ->> 'count')::numeric)), true)
      from jsonb_array_elements(v) x) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.hash(secret text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select encode(sha256(convert_to(secret, 'UTF8')), 'hex') $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.held_machine()
 RETURNS private.admin_machine
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m from private.admin_machine m join auth.sessions s on s.id = m.session
  where s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now())
$function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.hidden_trips()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('title', p.company, 'place', '', 'works', '[]'::jsonb, 'gear', '[]'::jsonb,
      'people', (select coalesce(jsonb_agg(jsonb_build_object('person', x.v ->> 'person', 'role', '') order by x.n), '[]') from jsonb_array_elements(t.people) with ordinality x(v, n))) order by t.id), '[]')
  from public.trips t join public.projects p on p.id = t.project
  where private.role() = 'nhanvien' and t.project not in (select private.my_projects())
$function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.hidden_trips(ids text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('title', p.company, 'place', '', 'works', '[]'::jsonb, 'gear', '[]'::jsonb,
      'people', (select coalesce(jsonb_agg(jsonb_build_object('person', x.v ->> 'person', 'role', '') order by x.n), '[]') from jsonb_array_elements(t.people) with ordinality x(v, n))) order by t.id), '[]')
  from public.trips t join public.projects p on p.id = t.project
  where private.role() = 'nhanvien' and t.id = any (ids) and t.project not in (select private.my_projects())
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.history_cut()
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select least(private.latest(), (select min(l.seq) from private.log l where l.at > now() - interval '35 days'))
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.history_text(upto bigint)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('seq', l.seq, 'at', extract(epoch from l.at), 'who', l.who, 'tbl', l.tbl, 'id', l.id, 'before', l.before, 'after', l.after) order by l.seq), '[]')::text
  from private.log l where l.seq <= upto
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.jobs_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else
    (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object'
      and coalesce(x ->> 'key' in ('khaosat', 'hientruong', 'nghi', 'trong', 'dichuyen', 'baocao', 'dihoc'), false)
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60), true) from jsonb_array_elements(v) x) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.just_signed_in()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]')) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 300)
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.keep_admin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n int := (select count(*) from public.accounts where role = 'admin' and active); more boolean;
begin
  if tg_op = 'UPDATE' then
    if n = 0 then raise exception 'Phải còn một tài khoản quản trị đang hoạt động.' using errcode = '23514'; end if;
    more := exists (select from after_rows a join before_rows b on b.id = a.id where a.role = 'admin' and a.active and not (b.role = 'admin' and b.active));
  else
    more := exists (select from after_rows a where a.role = 'admin' and a.active);
  end if;
  if n > 1 and more then raise exception 'Mỗi công ty chỉ có một quản trị. Dùng nút Chuyển quyền quản trị.' using errcode = '23514'; end if;
  return null;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.keep_leads()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare can text[]; other text[] := '{id,company,tech,sales,units,shared,viewers,rights,signed,deadline,milestones,products,industry,address,contact,phone,helpers}';
begin
  if private.role() is distinct from 'nhanvien' then return new; end if;
  can := private.rights(old.tech, old.sales, old.units, old.helpers, old.rights, private.person());
  if (new.id, new.company, new.tech, new.sales, new.units, new.shared, new.viewers, new.rights)
    is distinct from (old.id, old.company, old.tech, old.sales, old.units, old.shared, old.viewers, old.rights) then
    raise exception 'Chỉ người quản lý dự án mới đổi được tên, người phụ trách và quyền của dự án.' using errcode = '42501';
  end if;
  if not 'han' = any (can) and (new.signed is distinct from old.signed or not private.same_due(old.deadline, old.products, new.deadline, new.products)) then
    raise exception 'Bạn không được đổi ngày ký và thời hạn của dự án này.' using errcode = '42501';
  end if;
  if not 'moc' = any (can) and (private.undone(new.milestones) is distinct from private.undone(old.milestones)
    or case when 'han' = any (can) then private.undated(new.products) is distinct from private.undated(old.products) else new.products is distinct from old.products end) then
    raise exception 'Bạn không được đổi mốc và sản phẩm của dự án này.' using errcode = '42501';
  end if;
  if not 'xong' = any (can) and not private.same_done(old.milestones, new.milestones) then
    raise exception 'Bạn không được đánh dấu xong mốc của dự án này.' using errcode = '42501';
  end if;
  if not 'khach' = any (can) and (new.industry, new.address, new.contact, new.phone) is distinct from (old.industry, old.address, old.contact, old.phone) then
    raise exception 'Bạn không được đổi thông tin liên hệ khách hàng của dự án này.' using errcode = '42501';
  end if;
  if not 'hotro' = any (can) and new.helpers is distinct from old.helpers then
    raise exception 'Bạn không được đổi người hỗ trợ của dự án này.' using errcode = '42501';
  end if;
  if not 'thongtin' = any (can) and (to_jsonb(new) - other) is distinct from (to_jsonb(old) - other) then
    raise exception 'Bạn không được đổi thông tin chung của dự án này.' using errcode = '42501';
  end if;
  return new;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.keep_login()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (to_jsonb(new) -> 'encrypted_password', to_jsonb(new) -> 'email', to_jsonb(new) -> 'email_change', to_jsonb(new) -> 'phone', to_jsonb(new) -> 'phone_change')
      is distinct from (to_jsonb(old) -> 'encrypted_password', to_jsonb(old) -> 'email', to_jsonb(old) -> 'email_change', to_jsonb(old) -> 'phone', to_jsonb(old) -> 'phone_change')
    and exists (select from private.phone_sessions(new.id)) then raise exception 'Gỡ các điện thoại đã nối rồi mới đổi được mật khẩu.' using errcode = '42501'; end if;
  return new;
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.latest()
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select coalesce(max(seq), 0) from private.log $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.le(b bytea)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$
declare v numeric := 0;
begin
  for i in reverse length(b) - 1 .. 0 loop v := v * 256 + get_byte(b, i); end loop;
  return v;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.leads(tech text, sales text, units jsonb, me text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(me, '') <> '' and (coalesce(me in (tech, sales), false)
    or coalesce(units @> jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me))), false))
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.let_in(role text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return private.signed_in() and case when private.on_phone() then let_in.role <> 'admin'
      and exists (select from private.phones p where p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id')
    else let_in.role <> 'admin' or private.right_machine() end;
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.lock_writes()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform pg_advisory_xact_lock(7131);
  return coalesce((select max(seq) from private.log), 0);
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.make_admin(email text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare u uuid := (select id from auth.users where auth.users.email = lower(make_admin.email));
begin
  if u is null then raise exception 'Chưa có người dùng % trong Authentication, Users.', email; end if;
  insert into public.accounts (id, username, name, role, must_change) values (u, lower(email), 'Quản trị', 'admin', false)
    on conflict (id) do update set role = 'admin', active = true;
  return 'Đã đặt làm quản trị.';
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.manages()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return coalesce(private.role() in ('admin', 'dieuphoi'), false);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.marks_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 30
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 40 and length(btrim(coalesce(x ->> 'short', ''))) between 1 and 4 and coalesce(x ->> 'base' in ('lam', 'di', 'nghi'), false)
      and case when jsonb_typeof(x -> 'day') = 'number' and jsonb_typeof(x -> 'sat') = 'number' then (x ->> 'day')::numeric between 0 and 10 and (x ->> 'sat')::numeric between 0 and 10 else false end), true)
      from jsonb_array_elements(v) x) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.may_pair()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if coalesce(private.role(), 'admin') = 'admin' or private.on_phone() then raise exception 'Tài khoản này không nối được điện thoại.' using errcode = '42501'; end if;
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.me_moved(since bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select from private.viewer_changed v where v.id = (select auth.uid()) and since <= v.seq)
$function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.milestones_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(m) = 'object'
        and jsonb_typeof(m -> 'key') is not distinct from 'string' and jsonb_typeof(m -> 'name') is not distinct from 'string'
        and coalesce(m ->> 'plan' ~ '^(\d{4}-\d{2}-\d{2})?$', false) and coalesce(m ->> 'done' ~ '^(\d{4}-\d{2}-\d{2})?$', false)
        and (not m ? 'from' or coalesce(m ->> 'from' ~ '^\d{4}-\d{2}-\d{2}$' and m ->> 'from' <= m ->> 'plan', false)))
        and count(distinct m ->> 'key') = count(*)
      from jsonb_array_elements(v) m), true) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.my_claude_sessions()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.session from private.claude_sessions c join auth.sessions s on s.id = c.session where c.account = (select auth.uid())
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.my_phone()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id from private.phones p
  where private.on_phone() and private.person() is not null and p.account = (select auth.uid()) and p.session::text = (select auth.jwt()) ->> 'session_id'
$function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.my_projects()
 RETURNS SETOF text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me text := private.person(); trip jsonb := jsonb_build_array(jsonb_build_object('person', me)); lead jsonb := jsonb_build_array(jsonb_build_object('people', jsonb_build_array(me)));
begin
  if private.role() = 'nhanvien' then
    return query select p.id from public.projects p where p.shared or p.tech = me or p.sales = me or p.viewers ? me or p.helpers ? me or p.units @> lead;
  end if;
  if me is not null then
    return query select distinct a.project from public.assignments a where a.person = me and a.project <> '';
    return query select t.project from public.trips t where t.project <> '' and t.people @> trip;
  end if;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.need_account()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.need_claude_admin()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.claude_me() ->> 'role' is distinct from 'admin' then raise exception 'Chỉ quản trị xem và sửa được cài đặt theo cách này.' using errcode = '42501'; end if;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.need_hub(device text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới làm được việc này.' using errcode = '42501'; end if;
  if not exists (select from private.hub h where h.device = need_hub.device) then
    raise exception 'Máy này không còn là máy lưu hồ sơ.' using errcode = '42501';
  end if;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.need_phone()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mine uuid := private.my_phone();
begin
  if mine is null then raise exception 'Chỉ điện thoại đã nối bằng mã QR, của tài khoản gắn với một người trong Nhân sự, mới nhận được thông báo.' using errcode = '42501'; end if;
  return mine;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.nightly()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  begin
    perform private.snapshot('auto');
    perform private.beat('sao-luu');
  exception when others then
    perform private.beat('sao-luu', sqlerrm);
    raise warning 'Sao lưu đêm hỏng: %', sqlerrm;
  end;
  perform private.tidy();
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.no_phone()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.on_phone() then raise exception 'Bản web trên điện thoại chỉ để xem.' using errcode = '42501'; end if;
  return null;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.on_phone()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  return (select jsonb_typeof(m.amr) = 'array' and jsonb_array_length(m.amr) > 0
    and not exists (select from jsonb_array_elements(m.amr) x where coalesce(x ->> 'method', x #>> '{}') = 'password')
    from (select coalesce((select auth.jwt()) -> 'amr', '[]') as amr) m);
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.on_trip(t jsonb, me text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(me is not null and t -> 'people' @> jsonb_build_array(jsonb_build_object('person', me)), false)
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.one_per_shift()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select from public.duties d where d.id = new.id and d.person = new.person and d.date = new.date and d.shift = new.shift)
    and exists (select from public.duties d where d.person = new.person and d.date = new.date and d.shift = new.shift and d.id <> new.id) then
    raise sqlstate 'PT409' using message = 'conflict';
  end if;
  return null;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.only_admin()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới sao lưu và khôi phục được.' using errcode = '42501'; end if;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.part_person()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Xét trước, vì lệnh update không trúng dòng nào vẫn báo cho mọi máy là tài khoản vừa đổi.
  if tg_op = 'DELETE' then
    if exists (select from public.accounts a where a.person = old.id) then
      insert into private.parted (account, person) select a.id, a.person from public.accounts a where a.person = old.id on conflict (account) do update set person = excluded.person;
      update public.accounts set person = '' where person = old.id;
    end if;
  elsif exists (select from private.parted x where x.person = new.id) then
    -- Quản trị đã gắn tài khoản với người khác trong lúc đó thì giữ theo quản trị.
    update public.accounts a set person = new.id from private.parted x where x.account = a.id and x.person = new.id and a.person = '';
    delete from private.parted where person = new.id;
  end if;
  return null;
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.person()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return (select nullif(a.person, '') from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role));
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.phone_days()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare first date := private.vn_today() - 1; last date := private.vn_today();
begin
  if not private.on_phone() then return coalesce(new, old); end if;
  if (tg_op <> 'INSERT' and old.date::date not between first and last) or (tg_op <> 'DELETE' and new.date::date not between first and last) then
    raise exception 'Trên điện thoại chỉ chấm được hôm nay và hôm qua.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.phone_sessions(account uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id from auth.sessions s join auth.mfa_amr_claims c on c.session_id = s.id where s.user_id = account
  group by s.id having not bool_or(c.authentication_method = 'password')
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.pow_mod(base numeric, exp numeric, m numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE STRICT
 SET search_path TO ''
AS $function$
declare r numeric := 1; b numeric := base % m; e numeric := exp;
begin
  while e > 0 loop
    if e % 2 = 1 then r := r * b % m; end if;
    b := b * b % m; e := div(e, 2);
  end loop;
  return r;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.products_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(p) = 'object'
        and jsonb_typeof(p -> 'id') is not distinct from 'string' and p ->> 'id' <> '' and jsonb_typeof(p -> 'name') is not distinct from 'string'
        and coalesce(p ->> 'deadline' ~ '^(\d{4}-\d{2}-\d{2})?$', false)
        and jsonb_typeof(p -> 'copies') is not distinct from 'number' and coalesce(p ->> 'copies' ~ '^\d{1,6}$', false))
        and count(distinct p ->> 'id') = count(*)
      from jsonb_array_elements(v) p), true) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.push_host_ok(endpoint text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(endpoint ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.microsoft\.com)/', false)
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.push_notices(account uuid, me text, since bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.seq), '[]') from (
    select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
      case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
    from (
      select l.*, not (private.leads(l.before ->> 'tech', l.before ->> 'sales', l.before -> 'units', me) or coalesce(l.before -> 'helpers' ? me, false)) as added
      from private.log l join public.projects p on p.id = l.id
      where l.tbl = 'projects' and l.seq > since and l.at > now() - interval '3 days' and l.who is distinct from account and l.after is not null
        and (private.leads(p.tech, p.sales, p.units, me) or p.helpers ? me)
        and (private.leads(l.after ->> 'tech', l.after ->> 'sales', l.after -> 'units', me) or coalesce(l.after -> 'helpers' ? me, false))
    ) x left join public.accounts a on a.id = x.who
    where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
    order by x.seq desc limit 50) n
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.push_trips(account uuid, me text, since bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('seq', l.seq, 'id', l.id) order by l.seq), '[]') from private.log l
  where l.tbl = 'trips' and l.seq > since and l.at > now() - interval '3 days' and l.who is distinct from account
    and l.after -> 'people' @> jsonb_build_array(jsonb_build_object('person', me))
    and not coalesce(l.before -> 'people' @> jsonb_build_array(jsonb_build_object('person', me)), false)
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.release_key()
 RETURNS bytea
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select '\x58d96c841dec261082c2d18b316459c67dac07d8614f775a8b82b192cd038840'::bytea $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.right_machine()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.session is null or coalesce((select auth.jwt()) ->> 'session_id' in (m.session::text, m.aside::text), false) from private.held_machine() m
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.rights(tech text, sales text, units jsonb, helpers jsonb, own jsonb, me text)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb := (select s.rules from public.settings s limit 1); keys text[];
begin
  if private.leads(tech, sales, units, me) then
    keys := array(select u ->> 'key' from jsonb_array_elements(units) u where u -> 'people' ? me);
    if me = tech then keys := keys || coalesce((select u.x ->> 'key' from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KT' order by u.i limit 1), 'KT'); end if;
    if me = sales then keys := keys || coalesce((select u.x ->> 'key' from jsonb_array_elements(units) with ordinality u (x, i) where private.base_of(r, u.x ->> 'key') = 'KD' order by u.i limit 1), 'KD'); end if;
  elsif coalesce(helpers ? me, false) then keys := '{helpers}';
  else return '{}'; end if;
  return array(select distinct c.job from unnest(keys) k (key)
    cross join lateral (select coalesce(own -> k.key, (select x -> 'can' from jsonb_array_elements(coalesce(r -> 'roles', '[]')) x where x ->> 'key' = k.key limit 1),
      case when k.key = 'helpers' then '[]'::jsonb else '["thongtin", "moc", "xong", "khach", "hotro", "hoso"]'::jsonb end) as list) l
    cross join lateral jsonb_array_elements_text(l.list) c (job));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.rights_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'object' then false else (select count(*) <= 60 and coalesce(bool_and(length(k) between 1 and 60
    and case when jsonb_typeof(x) = 'array' then jsonb_array_length(x) <= 20 and private.viewers_ok(x) else false end), true) from jsonb_each(v) e (k, x)) end
$function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.role()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return (select a.role from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change and private.let_in(a.role));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.rules_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select jsonb_typeof(v) = 'object' and length(v::text) <= 200000 $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.same_done(old jsonb, new jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select not exists (select from jsonb_array_elements(new) n left join jsonb_array_elements(old) o on o ->> 'key' = n ->> 'key' where coalesce(n ->> 'done', '') <> coalesce(o ->> 'done', ''))
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.same_due(old_due text, old_products jsonb, new_due text, new_products jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare a jsonb := private.due_dates(old_products); b jsonb := private.due_dates(new_products);
  had boolean := old_due <> '' or exists (select from jsonb_each_text(a) x where x.value <> '');
begin
  -- Chưa từng có hạn nào thì không tự đặt hạn.
  if not had then return new_due = '' and not exists (select from jsonb_each_text(b) x where x.value <> ''); end if;
  if a = '{}' and b = '{}' then return new_due = old_due; end if;
  -- Thêm sản phẩm đầu tiên: hạn chung ở lại, hoặc chuyển vào một sản phẩm.
  if a = '{}' then return new_due = old_due or (new_due = '' and exists (select from jsonb_each_text(b) x where x.value = old_due)); end if;
  -- Bỏ tới sản phẩm cuối: hạn của sản phẩm trở lại thành hạn chung.
  if b = '{}' then
    return case when exists (select from jsonb_each_text(a) x where x.value <> '')
      then not exists (select from jsonb_each_text(a) x where x.value <> '' and x.value <> new_due) else new_due = old_due end;
  end if;
  return new_due = old_due and not exists (select from jsonb_each_text(a) x where case when b ? x.key then b ->> x.key is distinct from x.value else x.value <> '' end);
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.sees_duties()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return coalesce(private.role() = 'nhanvien', false) and not coalesce(private.on_phone(), false)
    and exists (select from public.settings s where s.rules -> 'openDuties' = 'true');
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.sees_project(p text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(exists (select from public.projects x where x.id = p) and (private.manages() or p in (select private.my_projects())), false)
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.sha(v text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select encode(sha256(convert_to(v, 'UTF8')), 'hex') $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.shows(p jsonb, me text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce((p ->> 'shared')::boolean, false) or private.leads(p ->> 'tech', p ->> 'sales', p -> 'units', me)
    or coalesce(p -> 'viewers' ? me, false) or coalesce(p -> 'helpers' ? me, false)
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.signed_in()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return exists (select from auth.sessions s where s.id::text = (select auth.jwt()) ->> 'session_id'
    and s.user_id = (select auth.uid()) and (s.not_after is null or s.not_after > now()));
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.site_units(units jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(units) with ordinality u (x, i)
  where private.base_of((select s.rules from public.settings s limit 1), x ->> 'key') <> 'KD'
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.snapshot(wanted text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v bigint := private.lock_writes(); made bigint;
begin
  if wanted = 'auto' and v = (select s.seq from private.snapshots s order by s.id desc limit 1) then return null; end if;
  insert into private.snapshots (kind, seq, data) values (wanted, v, jsonb_build_object('version', 2,
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x),
    'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x),
    'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'groups', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.groups x),
    'customers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.customers x))) returning id into made;
  delete from private.snapshots s where (wanted = 'auto') = (s.kind = 'auto') and s.id not in (
    select k.id from private.snapshots k where (wanted = 'auto') = (k.kind = 'auto') order by k.id desc limit case when wanted = 'auto' then 30 else 20 end);
  return made;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.staff_duties()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare open date;
begin
  if private.role() is distinct from 'nhanvien' then return coalesce(new, old); end if;
  if not private.staff_may('cong') then
    raise exception 'Công do người quản lý dự án chấm.' using errcode = '42501';
  end if;
  if tg_op <> 'DELETE' and new.date not between (private.vn_today() - 3650)::text and (private.vn_today() + 400)::text then
    raise exception 'Chỉ chấm công trước được tối đa một năm. Xem lại ngày.' using errcode = '42501';
  end if;
  open := private.duty_open();
  if open is not null and ((tg_op <> 'INSERT' and old.date::date < open) or (tg_op <> 'DELETE' and new.date::date < open)) then
    raise exception 'Công ngày này đã khoá. Báo người quản lý dự án sửa.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.staff_may(job text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select not exists (select from public.settings s where s.rules -> 'deny' @> to_jsonb(job))
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.steps_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 30
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and coalesce(x ->> 'key', '') ~ '^[^@]{1,60}$'
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 100 and coalesce(jsonb_typeof(x -> 'range') = 'boolean', false)), true)
      from jsonb_array_elements(v) x) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.temporary_issued()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.accounts set temp_until = now() + interval '7 days' where id = new.id;
  insert into private.temporary select new.id, coalesce((select u.encrypted_password from auth.users u where u.id = new.id), '')
    on conflict (id) do update set hash = excluded.hash;
  if tg_op = 'UPDATE' then delete from auth.sessions s where s.user_id = new.id; end if;
  return null;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.tidy()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare wrong text := ''; had boolean; moved boolean;
begin
  begin
    delete from private.calls c where c.at < now() - interval '1 day';
  exception when others then wrong := wrong || 'cuộc gọi: ' || sqlerrm || '. '; end;
  begin
    delete from private.pairings p where p.at < now() - interval '1 day';
  exception when others then wrong := wrong || 'mã nối điện thoại: ' || sqlerrm || '. '; end;
  begin
    if to_regclass('cron.job_run_details') is not null then
      execute 'delete from cron.job_run_details d where coalesce(d.end_time, d.start_time) < now() - interval ''7 days''';
    end if;
  exception when others then wrong := wrong || 'sổ chạy nền: ' || sqlerrm || '. '; end;
  -- Ghi lại cả bảng lịch sử chỉ để trả chỗ của những dòng đã chuyển đi, nên không chuyển gì thì không đặt lịch. Hai tuần: lỡ một lần vẫn còn lần sau.
  begin
    if to_regclass('cron.job') is not null then
      execute 'select exists (select from cron.job j where j.jobname = ''qlda-don-lich-su'')' into had;
      moved := exists (select from private.packs p where p.at > now() - interval '15 days');
      if moved and not had then execute 'select cron.schedule(''qlda-don-lich-su'', ''30 19 * * 6'', ''vacuum full private.log'')';
      elsif had and not moved then execute 'select cron.unschedule(''qlda-don-lich-su'')'; end if;
    end if;
  exception when others then wrong := wrong || 'lịch dọn lịch sử: ' || sqlerrm || '. '; end;
  perform private.beat('don-dep', wrong);
  if wrong <> '' then raise warning 'Dọn hằng đêm hỏng: %', wrong; end if;
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.track()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare was jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; made jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  most int := case tg_table_name when 'settings' then 1000000 when 'projects' then 200000 when 'trips' then 50000 when 'groups' then 50000 else 5000 end;
begin
  if made is not null and octet_length(made::text) > greatest(most, coalesce(octet_length(was::text), 0)) then
    raise exception 'Nội dung quá dài nên chưa lưu được. Hãy rút ngắn lại, phần dài thì để trong file hồ sơ.' using errcode = '22023';
  end if;
  perform private.lock_writes();
  insert into private.log (who, tbl, id, before, after) values ((select auth.uid()), tg_table_name, coalesce(new.id, old.id), was, made);
  return null;
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.trimmed_to()
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select coalesce(max(t.seq), 0) from private.trimmed t $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.types_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and count(*) = count(distinct lower(btrim(x ->> 'name')))
      and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
        and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60 and x ->> 'name' not like '%+%'), true) from jsonb_array_elements(v) x) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.undated(products jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(x - 'deadline' order by i), '[]') from jsonb_array_elements(products) with ordinality p (x, i)
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.undone(milestones jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(case when coalesce(m ->> 'from', '') in ('', m ->> 'plan') then m - 'done' - 'from' else m - 'done' end order by i), '[]')
  from jsonb_array_elements(milestones) with ordinality x (m, i)
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.units_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 50
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and jsonb_typeof(x -> 'n') is not distinct from 'number' and (x ->> 'n')::numeric between 1 and 20 and (x ->> 'n')::numeric = trunc((x ->> 'n')::numeric)
      and jsonb_typeof(x -> 'people') is not distinct from 'array' and private.viewers_ok(x -> 'people')), true)
      from jsonb_array_elements(v) x) end
$function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.view_moved(since bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me text := private.person();
begin
  return exists (select from private.viewer_changed v where v.id = (select auth.uid()) and since <= v.seq)
    or exists (select from private.log l where l.seq > since and case l.tbl
      -- Dự án mới thêm hay vừa xoá thì chưa có, hoặc không còn, dòng nào khác đi kèm mà không nằm trong log.
      when 'projects' then case when l.before is null or l.after is null
        -- Trừ chuyến đi: xoá dự án vẫn giữ chuyến, nên chuyến cũ hiện ra hoặc ẩn đi theo dự án. Chuyến cũng vừa đổi thì changed_for_me() đã nhắc.
        then exists (select from public.trips t where t.project = l.id and not exists (select from private.log x where x.seq > since and x.tbl = 'trips' and x.id = t.id))
        else private.shows(l.before, me) <> private.shows(l.after, me)
        -- Chuyến đi của dự án không được xem vẫn hiện tên dự án, xem hidden_trips().
        or (l.before -> 'company' is distinct from l.after -> 'company' and l.id not in (select private.my_projects())) end
      when 'assignments' then coalesce(me in (l.before ->> 'person', l.after ->> 'person'), false)
        and (l.before ->> 'person', l.before ->> 'project') is distinct from (l.after ->> 'person', l.after ->> 'project')
      when 'trips' then (private.on_trip(l.before, me) or private.on_trip(l.after, me))
        and (private.on_trip(l.before, me), l.before ->> 'project') is distinct from (private.on_trip(l.after, me), l.after ->> 'project')
      -- Quản trị vừa bật hoặc tắt việc xem chấm công của nhau.
      when 'settings' then coalesce(l.before -> 'rules' -> 'openDuties', 'false') is distinct from coalesce(l.after -> 'rules' -> 'openDuties', 'false')
      else false end);
end $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.viewer_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into private.viewer_changed (id, seq) values (new.id, private.lock_writes()) on conflict (id) do update set seq = excluded.seq;
  return null;
end $function$;

-- gọi được: authenticated
CREATE OR REPLACE FUNCTION private.viewers_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else
    coalesce((select bool_and(jsonb_typeof(x) = 'string') from jsonb_array_elements(v) x), true) end
$function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.vn_now()
 RETURNS timestamp without time zone
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select pg_catalog.timezone('UTC', now()) + interval '7 hours' $function$;

-- gọi được: chỉ database
CREATE OR REPLACE FUNCTION private.vn_today()
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select (pg_catalog.timezone('UTC', now()) + interval '7 hours')::date $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION private.works_ok(v jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when jsonb_typeof(v) <> 'array' then false else jsonb_array_length(v) <= 20
    and (select count(*) = count(distinct x ->> 'key') and coalesce(bool_and(jsonb_typeof(x) = 'object' and length(coalesce(x ->> 'key', '')) between 1 and 60
      and length(btrim(coalesce(x ->> 'name', ''))) between 1 and 60 and coalesce(x ->> 'color' ~ '^[1-6]$', false)), true) from jsonb_array_elements(v) x) end
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.admin_seat(device text, name text, op text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare held private.admin_machine; me uuid := (select auth.uid()); mine uuid := ((select auth.jwt()) ->> 'session_id')::uuid;
begin
  if private.on_phone() or not exists (select from public.accounts a where a.id = me and a.role = 'admin' and a.active and not a.must_change) then
    raise exception 'Chỉ dành cho tài khoản quản trị.' using errcode = '42501';
  end if;
  if admin_seat.op is null or admin_seat.op not in ('look', 'claim', 'take', 'join') or coalesce(length(admin_seat.device), 0) not between 20 and 100 or admin_seat.name is null then
    raise exception 'Yêu cầu không hợp lệ.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(7132); -- hai máy cùng đăng nhập thì chỉ một máy nhận được chỗ
  held := private.held_machine();
  if not private.signed_in() then return jsonb_build_object('state', 'gone', 'name', coalesce(held.name, '')); end if;
  if held.session = mine or (held.session is null and admin_seat.op in ('look', 'join')) then return jsonb_build_object('state', 'in', 'name', ''); end if;
  if admin_seat.op = 'join' and held.device = admin_seat.device then
    update private.admin_machine m set aside = mine where m.one;
    return jsonb_build_object('state', 'in', 'name', '');
  end if;
  if held.session is not null and (admin_seat.op in ('look', 'join') or (admin_seat.op = 'claim' and held.device <> admin_seat.device)) then
    return jsonb_build_object('state', 'busy', 'name', held.name);
  end if;
  insert into private.admin_machine (session, device, name) values (mine, admin_seat.device, left(admin_seat.name, 60))
    on conflict (one) do update set session = excluded.session, aside = null, device = excluded.device, name = excluded.name, at = now();
  delete from auth.sessions s where s.user_id = me and s.id <> mine;
  if held.session is not null then perform private.announce('db'); end if; -- máy vừa mất chỗ hỏi lại và về màn hình đăng nhập ngay
  return jsonb_build_object('state', 'in', 'name', '');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.answer_call(device text, call uuid, answer text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.need_hub(answer_call.device);
  update private.calls c set answer = answer_call.answer where c.id = answer_call.call and c.answer is null;
  perform private.announce('goi');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.backup_accounts()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.manages() then raise exception 'Bạn không có quyền sao lưu.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('username', a.username, 'name', a.name, 'role', a.role, 'person', coalesce(a.person, '')) order by a.name), '[]')
    from public.accounts a where a.active);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.backup_key()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.manages() then raise exception 'Bạn không có quyền sao lưu.' using errcode = '42501'; end if;
  return (select jsonb_build_object('pub', k.pub, 'wrapped', k.wrapped) from private.backup_key k);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare everything boolean := private.manages();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object('seq', private.latest(),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'type', p.type, 'status', p.status, 'tech', p.tech,
        'sales', p.sales, 'signed', p.signed, 'deadline', p.deadline, 'milestones', p.milestones, 'products', p.products) order by p.id), '[]')
      from public.projects p where everything or p.id in (select private.my_projects())),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.assignments a
      where everything or a.person = (select private.person()) or a.project in (select private.my_projects())),
    'trips', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.trips t
      where everything or t.project = '' or t.project in (select private.my_projects())) || private.hidden_trips());
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.call_answer(call uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.need_account();
  return (select c.answer from private.calls c where c.id = call_answer.call and c.who = (select auth.uid()));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.call_hub(file uuid, op text, offer text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f private.files; made uuid;
begin
  perform private.need_account();
  select * into f from private.files x where x.id = call_hub.file;
  if f.id is null then raise exception 'File không còn trong danh sách.' using errcode = '22023'; end if;
  if not private.sees_project(f.project) or (not f.ready and f.sender is distinct from (select auth.uid())) then
    raise exception 'Bạn không được xem hồ sơ của dự án này.' using errcode = '42501';
  end if;
  if call_hub.op is distinct from (case when f.ready then 'tai' else 'gui' end) then raise exception 'File này đã gửi xong hoặc chưa gửi xong.' using errcode = '22023'; end if;
  delete from private.calls c where c.at < now() - interval '10 minutes' or (c.who = (select auth.uid()) and c.file = f.id);
  insert into private.calls (who, file, op, offer) values ((select auth.uid()), f.id, call_hub.op, call_hub.offer) returning id into made;
  perform private.announce('goi');
  return made;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.cancel_hand_over()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.only_admin();
  update public.accounts set heir = false, active = false, role = 'admin' where heir;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.claude_begin()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mine text := (select auth.jwt()) ->> 'session_id';
begin
  if private.on_phone() or not private.signed_in() or not exists (select from public.accounts a where a.id = (select auth.uid()) and a.active and not a.must_change) then
    raise exception 'Tài khoản này không kết nối được MCP.' using errcode = '42501';
  end if;
  delete from private.claude_sessions c where c.account = (select auth.uid()) and not exists (select from auth.sessions s where s.id = c.session);
  insert into private.claude_sessions (session, account) values (mine::uuid, (select auth.uid())) on conflict (session) do nothing;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.claude_company()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.need_claude_admin();
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from public.settings s limit 1),
    'projects', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'type', p.type, 'status', p.status, 'phase', p.phase, 'tech', p.tech, 'sales', p.sales, 'units', p.units,
      'helpers', p.helpers, 'milestones', p.milestones, 'waiting', p.waiting, 'extra', p.extra)), '[]') from public.projects p),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'dept', p.dept, 'team', p.team)), '[]') from public.people p),
    'places', (select coalesce(jsonb_agg(distinct d.place), '[]') from public.duties d),
    'works', (select coalesce(jsonb_agg(distinct w.key), '[]') from (select a.work as key from public.assignments a where a.work <> ''
      union select x from public.trips t, jsonb_array_elements_text(to_jsonb(t.works)) x) w));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.claude_me()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('role', a.role, 'name', a.name, 'person', a.person) from public.accounts a
  where a.id = (select auth.uid()) and a.active and not a.must_change and a.role in ('admin', 'dieuphoi', 'nhanvien')
    and private.signed_in() and not private.on_phone()
    and ((select auth.jwt()) ->> 'session_id')::uuid in (select private.my_claude_sessions())
$function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.claude_pull()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare t text; list jsonb; out jsonb := '{"duties": []}';
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'trips', 'groups', 'settings', 'customers'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t) into list;
    if t = 'trips' then list := list || private.hidden_trips(); end if;
    out := out || jsonb_build_object(t, list);
  end loop;
  return jsonb_build_object('seq', private.latest(), 'whole', true, 'rows', out, 'touched', '[]'::jsonb);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.claude_settings(before jsonb, after jsonb, types jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cur jsonb; t record; n int; cols text;
begin
  perform private.need_claude_admin();
  if after is null or jsonb_typeof(after) <> 'object' or after ->> 'id' is distinct from 'company' or jsonb_typeof(coalesce(types, '[]')) <> 'array' then
    raise exception 'Thay đổi không hợp lệ.' using errcode = '22023';
  end if;
  perform private.lock_writes();
  select to_jsonb(s) into cur from public.settings s where s.id = 'company';
  if cur is distinct from nullif(before, 'null') then raise sqlstate 'PT409' using message = 'conflict'; end if;
  if cur is null then insert into public.settings select * from jsonb_populate_record(null::public.settings, after);
  else
    select string_agg(format('%I', attname), ', ' order by attnum) into cols from pg_catalog.pg_attribute
      where attrelid = 'public.settings'::regclass and attnum > 0 and not attisdropped;
    execute format('update public.settings x set (%s) = (select %s from jsonb_populate_record(null::public.settings, $1)) where x.id = ''company''', cols, cols) using cur || after;
  end if;
  for t in select x ->> 'id' as id, x ->> 'before' as b, x ->> 'after' as a from jsonb_array_elements(coalesce(types, '[]')) x loop
    update public.projects p set type = t.a where p.id = t.id and p.type = t.b;
    get diagnostics n = row_count;
    if n = 0 then raise sqlstate 'PT409' using message = 'conflict'; end if;
  end loop;
  perform private.announce('db');
end $function$;

-- gọi được: service_role
CREATE OR REPLACE FUNCTION public.claude_web()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select coalesce((select s.url from private.site s), '') $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.drop_claude()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null or private.on_phone() then raise exception 'Chỉ ngắt được từ Gantto trên máy tính.' using errcode = '42501'; end if;
  delete from auth.sessions s where s.id in (select c.session from private.claude_sessions c where c.account = (select auth.uid()));
  delete from private.claude_sessions c where c.account = (select auth.uid());
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.drop_file(file uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.need_account();
  delete from private.files f where f.id = drop_file.file and (private.manages() or (f.sender = (select auth.uid()) and not f.ready));
  if not found then raise exception 'Bạn không gỡ được file này.' using errcode = '42501'; end if;
  perform private.announce('ho-so');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.drop_phone(phone uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare gone uuid;
begin
  perform private.may_pair();
  delete from private.phones p where p.id = drop_phone.phone and p.account = (select auth.uid()) returning p.session into gone;
  delete from auth.sessions s where s.id = gone and s.user_id = (select auth.uid());
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.drop_phones()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null or private.on_phone() then raise exception 'Chỉ gỡ được từ Gantto trên máy tính.' using errcode = '42501'; end if;
  delete from private.pairings p where p.account = (select auth.uid());
  delete from private.phones p where p.account = (select auth.uid());
  delete from auth.sessions s where s.id in (select private.phone_sessions((select auth.uid())));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.file_done(device text, file uuid, path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.need_hub(file_done.device);
  if length(file_done.path) not between 1 and 4000 then raise exception 'Đường dẫn không hợp lệ.' using errcode = '22023'; end if;
  update private.files f set ready = true, path = file_done.path, device = file_done.device, at = now() where f.id = file_done.file and not f.ready;
  if not found then raise exception 'File không còn trong danh sách.' using errcode = '22023'; end if;
  perform private.announce('ho-so');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.files()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare boss boolean; admin boolean; me uuid := (select auth.uid());
begin
  perform private.need_account();
  boss := private.manages(); admin := private.role() = 'admin';
  return jsonb_build_object(
    'hub', (select jsonb_build_object('name', h.name, 'on', h.seen > now() - interval '3 minutes', 'device', case when admin then h.device else '' end) from private.hub h),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'project', f.project, 'kind', f.kind, 'name', f.name, 'size', f.size, 'ready', f.ready,
        'who', f.who, 'mine', f.sender is not distinct from me, 'at', f.at, 'path', case when admin then f.path else '' end) order by f.at desc), '[]')
      from private.files f
      where (boss or f.project in (select private.my_projects())) and (f.ready or boss or f.sender = me)));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.fresh(what text, known text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare list jsonb; mark text;
begin
  case what when 'files' then list := public.files(); when 'notices' then list := public.notices(); when 'surveys' then list := public.surveys();
    else raise exception 'Yêu cầu không hợp lệ.' using errcode = '22023'; end case;
  mark := md5(list::text);
  return case when mark = known then jsonb_build_object('mark', mark) else jsonb_build_object('mark', mark, 'list', list) end;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.hand_over(heir uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.accounts;
begin
  perform private.only_admin();
  if not exists (select from jsonb_array_elements(coalesce((select auth.jwt()) -> 'amr', '[]')) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 300) then
    raise exception 'Nhập lại mật khẩu rồi chuyển quyền.' using errcode = '42501';
  end if;
  if exists (select from public.accounts x where x.heir) then raise exception 'Đang chờ một người khác nhận quyền. Hãy huỷ lời mời đó trước.' using errcode = '23514'; end if;
  select * into a from public.accounts x where x.id = hand_over.heir;
  if a.id is null or a.role = 'admin' or a.person <> '' or not a.active or not a.must_change then
    raise exception 'Quyền quản trị chỉ chuyển được sang tài khoản mới. Hãy cập nhật Gantto Admin.' using errcode = '23514';
  end if;
  update public.accounts x set heir = true where x.id = a.id;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.health()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare backup jsonb; push jsonb; tidy jsonb; bytes bigint := 0; n bigint; t text;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới xem được tình trạng hệ thống.' using errcode = '42501'; end if;
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', coalesce(b.ok_at, b.since) < now() - interval '48 hours') into backup
    from private.beats b where b.name = 'sao-luu';
  -- Vừa bật thông báo đẩy thì tính giờ từ lúc bật.
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', greatest(b.ok_at, b.since, k.at) < now() - interval '1 hour') into push
    from private.push_key k join private.beats b on b.name = 'thong-bao';
  select jsonb_build_object('ok', b.ok_at, 'fail', b.fail_at, 'note', b.note, 'late', coalesce(b.ok_at, b.since) < now() - interval '48 hours') into tidy
    from private.beats b where b.name = 'don-dep';
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
    execute format('select coalesce(sum(octet_length(to_jsonb(x)::text) + 1), 0) from public.%I x', t) into n;
    bytes := bytes + n;
  end loop;
  return jsonb_build_object('backup', backup, 'push', push, 'tidy', tidy, 'pull', bytes, 'size', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'waiting', (select count(*) from private.log l where l.seq < private.history_cut()));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.history_next(device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cut bigint := private.history_cut(); top bigint; body text;
begin
  perform private.need_hub(history_next.device);
  select max(x.seq) into top from (
    select l.seq, row_number() over (order by l.seq) as n, sum(pg_catalog.pg_column_size(l.*)) over (order by l.seq) as size
    from (select * from private.log k where k.seq < cut order by k.seq limit 5000) l) x where x.n = 1 or x.size <= 2000000;
  if top is null then return null; end if;
  body := private.history_text(top);
  return (select jsonb_build_object('first', min(l.seq), 'last', top, 'since', min(l.at), 'until', max(l.at), 'rows', count(*)) from private.log l where l.seq <= top)
    || jsonb_build_object('text', body, 'sha', private.sha(body));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.history_state()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cut bigint := private.history_cut();
begin
  perform private.only_admin();
  return (select jsonb_build_object('live', coalesce(sum(pg_catalog.pg_column_size(l.*)), 0)::bigint,
      'ready', coalesce(sum(pg_catalog.pg_column_size(l.*)) filter (where l.seq < cut), 0)::bigint, 'waiting', count(*) filter (where l.seq < cut)) from private.log l)
    || (select jsonb_build_object('moved', coalesce(sum(p.rows), 0)::bigint, 'size', coalesce(sum(p.size), 0)::bigint, 'since', min(p.since), 'until', max(p.until), 'at', max(p.at)) from private.packs p);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.history_trim(device text, last bigint, sha text, size bigint, path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.need_hub(history_trim.device);
  perform private.lock_writes();
  if exists (select from private.packs p where p.last = history_trim.last and p.sha = history_trim.sha) then return; end if;
  if history_trim.last is null or history_trim.last >= private.history_cut() then raise exception 'Đoạn lịch sử này còn mới, chưa chuyển được.' using errcode = '22023'; end if;
  if length(history_trim.path) not between 1 and 4000 or history_trim.size <= 0 then raise exception 'Đường dẫn không hợp lệ.' using errcode = '22023'; end if;
  if not exists (select from private.log l where l.seq = history_trim.last) or private.sha(private.history_text(history_trim.last)) is distinct from history_trim.sha then
    raise exception 'Gói lịch sử không khớp với dữ liệu. Hãy thử lại.' using errcode = '22023';
  end if;
  insert into private.packs (first, last, since, until, rows, sha, size, device, path)
    select min(l.seq), max(l.seq), min(l.at), max(l.at), count(*), history_trim.sha, history_trim.size, history_trim.device, history_trim.path from private.log l where l.seq <= history_trim.last;
  delete from private.log l where l.seq <= history_trim.last;
  insert into private.trimmed (seq) values (history_trim.last) on conflict (one) do update set seq = greatest(trimmed.seq, excluded.seq);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.hub_calls(device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới làm được việc này.' using errcode = '42501'; end if;
  if not exists (select from private.hub h where h.device = hub_calls.device) then return null; end if;
  -- Vừa bật lại thì báo để các máy đang chờ gửi ngay.
  if exists (select from private.hub h where h.seen < now() - interval '3 minutes') then perform private.announce('ho-so'); end if;
  update private.hub h set seen = now() where h.seen < now() - interval '30 seconds';
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'op', c.op, 'offer', c.offer, 'file', f.id, 'name', f.name, 'size', f.size, 'path', f.path, 'here', f.device = hub_calls.device,
      'project', f.project, 'company', coalesce((select p.company from public.projects p where p.id = f.project), '')) order by c.at), '[]')
    from private.calls c join private.files f on f.id = c.file
    where c.answer is null and c.at > now() - interval '2 minutes' and f.ready = (c.op = 'tai'));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.link_file(device text, project text, name text, size bigint, path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare made uuid;
begin
  perform private.need_hub(link_file.device);
  if not exists (select from public.projects p where p.id = link_file.project) or link_file.path = '' then
    raise exception 'Dự án không còn.' using errcode = '22023';
  end if;
  insert into private.files (project, kind, name, size, path, device, ready, sender, who) values (link_file.project, 'cu', link_file.name, link_file.size, link_file.path, link_file.device, true, (select auth.uid()),
    (select a.name from public.accounts a where a.id = (select auth.uid()))) returning id into made;
  perform private.announce('ho-so');
  return made;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.my_claude()
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (select count(*)::int from private.my_claude_sessions());
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.my_phones()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.may_pair();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'device', p.device, 'at', p.at) order by p.at desc), '[]')
    from private.phones p join auth.sessions s on s.id = p.session where p.account = (select auth.uid()));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.my_role()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select private.role() $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.notices()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me text := private.person();
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'seen', coalesce((select s.seq from private.seen s where s.id = (select auth.uid())), 0),
    'list', (select coalesce(jsonb_agg(to_jsonb(n) order by n.seq desc), '[]') from (
      select x.seq, x.at, coalesce(a.name, '') as who, x.id as project, x.added,
        case when not x.added then private.dates_of(x.before) end as before, case when not x.added then private.dates_of(x.after) end as after
      from (
        select l.*, not (private.leads(l.before ->> 'tech', l.before ->> 'sales', l.before -> 'units', me) or coalesce(l.before -> 'helpers' ? me, false)) as added
        from private.log l join public.projects p on p.id = l.id
        where l.tbl = 'projects' and l.at > now() - interval '30 days' and l.who is distinct from (select auth.uid()) and l.after is not null
          and (private.leads(p.tech, p.sales, p.units, me) or p.helpers ? me)
          and (private.leads(l.after ->> 'tech', l.after ->> 'sales', l.after -> 'units', me) or coalesce(l.after -> 'helpers' ? me, false))
      ) x left join public.accounts a on a.id = x.who
      where x.added or private.dates_of(x.before) is distinct from private.dates_of(x.after)
      order by x.seq desc limit 300) n));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.offer_file(project text, name text, size bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare made uuid;
begin
  if not exists (select from public.projects p where p.id = offer_file.project
    and (private.manages() or (private.role() = 'nhanvien' and 'hoso' = any (private.rights(p.tech, p.sales, p.units, p.helpers, p.rights, private.person()))))) then
    raise exception 'Bạn không được nộp hồ sơ cho dự án này.' using errcode = '42501';
  end if;
  -- Ứng dụng đã làm sạch tên bằng safeName trong src/disk.ts, ở đây chỉ chặn lời gọi không qua ứng dụng.
  if offer_file.name ~ '[\\/:*?"<>|[:cntrl:]]' or btrim(offer_file.name, '. ') = '' then
    raise exception 'Tên file không hợp lệ.' using errcode = '22023';
  end if;
  if (select count(*) from private.files f where f.sender = (select auth.uid()) and not f.ready) >= 200 then
    raise exception 'Đang có 200 file chờ gửi. Đợi gửi bớt rồi nộp tiếp.' using errcode = '22023';
  end if;
  insert into private.files (project, kind, name, size, sender, who) values (offer_file.project, 'nop', offer_file.name, offer_file.size, (select auth.uid()),
    (select a.name from public.accounts a where a.id = (select auth.uid()))) returning id into made;
  perform private.announce('ho-so');
  return made;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.pair_answer(pair uuid, number text, allow boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.may_pair();
  if not allow then delete from private.pairings p where p.id = pair and p.account = (select auth.uid()); return; end if;
  update private.pairings p set allowed = true where p.id = pair and p.account = (select auth.uid()) and p.phone is not null and p.number = pair_answer.number and p.at > now() - interval '3 minutes';
  if not found then raise exception 'Mã đã hết hạn. Tạo mã mới rồi quét lại.' using errcode = '23514'; end if;
end $function$;

-- gọi được: service_role
CREATE OR REPLACE FUNCTION public.pair_claim(code text, phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p private.pairings; email text;
begin
  select * into p from private.pairings x where x.code = private.hash(pair_claim.code) and x.phone = private.hash(pair_claim.phone) and x.at > now() - interval '3 minutes' for update;
  if p.id is null then return jsonb_build_object('state', 'gone'); end if;
  if not p.allowed then return jsonb_build_object('state', 'wait'); end if;
  delete from private.pairings x where x.id = p.id;
  select a.username into email from public.accounts a where a.id = p.account and a.active and not a.must_change and a.role <> 'admin';
  if email is null then return jsonb_build_object('state', 'gone'); end if;
  -- Dòng cũ của điện thoại đã thoát hoặc chưa từng vào thì dọn luôn.
  delete from private.phones x where x.account = p.account and x.at < now() - interval '5 minutes' and not exists (select from auth.sessions s where s.id = x.session);
  insert into private.phones (account, device, phone) values (p.account, p.device, p.phone);
  return jsonb_build_object('state', 'in', 'email', email);
end $function$;

-- gọi được: service_role
CREATE OR REPLACE FUNCTION public.pair_scan(code text, phone text, device text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare shown text;
begin
  update private.pairings p set phone = private.hash(pair_scan.phone), device = left(pair_scan.device, 60),
      number = case when p.number = '' then (100 + floor(random() * 900))::int::text else p.number end
    where p.code = private.hash(pair_scan.code) and p.at > now() - interval '3 minutes' and (p.phone is null or p.phone = private.hash(pair_scan.phone))
    returning p.number into shown;
  return shown;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.pair_start(code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare made uuid;
begin
  perform private.may_pair();
  if length(pair_start.code) < 40 or length(pair_start.code) > 100 then raise exception 'Mã không hợp lệ.' using errcode = '22023'; end if;
  delete from private.pairings p where p.account = (select auth.uid()) or p.at < now() - interval '3 minutes';
  insert into private.pairings (account, code) values ((select auth.uid()), private.hash(pair_start.code)) returning id into made;
  return made;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.pair_state(pair uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.may_pair();
  return (select jsonb_build_object('device', p.device, 'number', p.number, 'allowed', p.allowed) from private.pairings p
    where p.id = pair and p.account = (select auth.uid()) and p.at > now() - interval '3 minutes');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.password_changed()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := (select auth.uid()); a public.accounts;
begin
  select * into a from public.accounts where id = me for update;
  if a.id is null or not a.must_change then return; end if;
  if a.temp_until is null or a.temp_until < now() then
    raise exception 'Mật khẩu tạm đã hết hạn. Nhờ người quản trị cấp lại.' using errcode = '42501';
  end if;
  if exists (select from private.temporary t join auth.users u on u.id = t.id where t.id = me and u.encrypted_password is not distinct from t.hash) then
    raise exception 'Bạn chưa đổi mật khẩu tạm.' using errcode = '42501';
  end if;
  update public.accounts set must_change = false, temp_until = null where id = me;
  delete from private.temporary where id = me;
  if a.heir and a.active then
    update public.accounts set heir = false, active = (id = me), role = 'admin' where id = me or (role = 'admin' and active);
  end if;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.phone_ready(phone text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mine text := (select auth.jwt()) ->> 'session_id';
begin
  update private.phones p set session = mine::uuid where p.account = (select auth.uid()) and p.phone = private.hash(phone_ready.phone)
    and (p.session is null or p.session::text = mine) and p.at > now() - interval '5 minutes';
  if not found then raise exception 'Điện thoại này chưa được xác nhận.' using errcode = '42501'; end if;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.pull(since bigint DEFAULT NULL::bigint)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v bigint := private.latest(); boss boolean := private.manages();
  t text; list json; ids text[]; touched jsonb := '[]'; out text := '';
  whole boolean := since is null or since > v or v - since > 2000 or since < private.trimmed_to();
begin
  if private.role() is null then
    raise exception 'Tài khoản này không đọc được dữ liệu.' using errcode = '42501';
  end if;
  if not whole then whole := case when boss then private.me_moved(since) else private.view_moved(since) end; end if;
  if not whole then
    if boss then select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed(since) c;
    else select coalesce(jsonb_agg(jsonb_build_array(c.tbl, c.id)), '[]') into touched from private.changed_for_me(since) c; end if;
  end if;
  foreach t in array array['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] loop
    ids := case when whole then null else array(select e ->> 1 from jsonb_array_elements(touched) e where e ->> 0 = t) end;
    list := '[]';
    if whole or cardinality(ids) > 0 then
      -- Chuyến đi của dự án không được xem đứng sau, xem hidden_trips().
      execute format('select coalesce(json_agg(r.row order by r.part, r.id), ''[]'') from (select to_jsonb(x) as row, 0 as part, x.id from public.%I x where $2 or x.id = any ($1)%s) r', t,
        case when t = 'trips' then ' union all select h.value, 1, h.value ->> ''id'' from jsonb_array_elements(case when $2 then private.hidden_trips() else private.hidden_trips($1) end) h' else '' end)
        into list using ids, whole;
    end if;
    out := out || case when out = '' then '' else ', ' end || to_json(t)::text || ': ' || list::text;
  end loop;
  return json_build_object('seq', v, 'whole', whole, 'rows', ('{' || out || '}')::json, 'touched', touched);
end $function$;

-- gọi được: service_role
CREATE OR REPLACE FUNCTION public.push_done(results jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb;
begin
  for r in select value from jsonb_array_elements(results) loop
    if (r ->> 'gone')::boolean then delete from private.push_subs s where s.id = (r ->> 'id')::uuid; continue; end if;
    update private.push_subs s set seq = greatest(s.seq, (r ->> 'seq')::bigint), day = (r ->> 'day')::date, count = (r ->> 'count')::smallint,
      morning_on = (r ->> 'morning_on')::date, evening_on = (r ->> 'evening_on')::date, remind_on = (r ->> 'remind_on')::date, last_at = (r ->> 'last_at')::timestamptz
      where s.id = (r ->> 'id')::uuid;
  end loop;
  perform private.beat('thong-bao');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.push_join(endpoint text, p256dh text, auth text, morning integer, remind boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mine uuid := private.need_phone();
begin
  if not exists (select from private.push_key) then raise exception 'Người quản trị chưa bật thông báo đẩy.' using errcode = '55000'; end if;
  if not private.push_host_ok(push_join.endpoint) then raise exception 'Trình duyệt này chưa nhận được thông báo của Gantto. Hãy dùng Chrome, Safari, Firefox hoặc Edge.' using errcode = '22023'; end if;
  delete from private.push_subs s where s.endpoint = push_join.endpoint and s.phone <> mine;
  insert into private.push_subs (phone, endpoint, p256dh, auth, morning, remind, seq)
    values (mine, push_join.endpoint, push_join.p256dh, push_join.auth, push_join.morning, push_join.remind, private.latest())
    on conflict (phone) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, morning = excluded.morning, remind = excluded.remind;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.push_key()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return coalesce((select k.public from private.push_key k), '');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.push_leave()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from private.push_subs s where s.phone = private.need_phone();
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.push_mine()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return (select jsonb_build_object('endpoint', s.endpoint, 'morning', s.morning, 'remind', s.remind) from private.push_subs s where s.phone = private.need_phone());
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.push_test()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mine uuid := private.need_phone(); t jsonb;
begin
  update private.push_subs s set tried_at = now() where s.phone = mine and (s.tried_at is null or s.tried_at < now() - interval '20 seconds')
    returning jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth) into t;
  if t is null then raise exception 'Chưa bật thông báo, hoặc vừa gửi thử. Đợi một lát rồi thử lại.' using errcode = '55000'; end if;
  return t;
end $function$;

-- gọi được: service_role
CREATE OR REPLACE FUNCTION public.push_work()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare head jsonb; t timestamp := private.vn_now(); d date := t::date; h numeric := extract(hour from t) + extract(minute from t) / 60;
begin
  delete from private.push_subs s where not exists (select from private.phones p join auth.sessions x on x.id = p.session where p.id = s.phone);
  select jsonb_build_object('key', coalesce((select k.public from private.push_key k), ''), 'site', coalesce((select x.url from private.site x), ''), 'seq', private.latest(),
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'morning', s.morning, 'remind', s.remind,
        'seq', s.seq, 'day', s.day, 'count', s.count, 'morning_on', s.morning_on, 'evening_on', s.evening_on, 'remind_on', s.remind_on, 'last_at', s.last_at, 'person', a.person,
        'notices', w.notices, 'trips', w.trips)), '[]')
      from private.push_subs s join private.phones p on p.id = s.phone join public.accounts a on a.id = p.account
      cross join lateral (select private.push_notices(a.id, a.person, s.seq) as notices, private.push_trips(a.id, a.person, s.seq) as trips) w
      where a.active and not a.must_change and a.role in ('nhanvien', 'dieuphoi') and a.person <> ''
        and (s.day is distinct from d or s.count < 3) -- MAX_A_DAY trong src/push/plan.ts: hôm nay đã nhận đủ thì chắc chắn không gửi nữa
        and ((h >= s.morning and h < 12 and s.morning_on is distinct from d)
          or (h >= 18 and h < 21.5 and s.evening_on is distinct from d)
          or (s.remind and h >= 17.5 and h < 21.5 and s.remind_on is distinct from d)
          or (h >= 7 and h < 21 and (w.notices <> '[]' or w.trips <> '[]') and (s.last_at is null or s.last_at <= now() - interval '3 hours'))))) into head;
  if head -> 'subs' = '[]' then
    perform private.beat('thong-bao'); -- không có gì để gửi thì lượt này đã xong
    return head || '{"db": {"version": 2, "people": [], "projects": [], "assignments": [], "duties": [], "trips": [], "settings": [], "groups": [], "customers": []}}';
  end if;
  return head || jsonb_build_object('db', jsonb_build_object('version', 2,
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.people x),
    'projects', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.projects x),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.assignments x where x.date >= (private.vn_today() - 60)::text),
    'duties', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.duties x where x.date = private.vn_today()::text),
    'trips', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from public.trips x),
    'settings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.settings x),
    'groups', '[]'::jsonb, 'customers', '[]'::jsonb));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.read_snapshot(wanted bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.only_admin();
  return (select s.data from private.snapshots s where s.id = wanted);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.save(changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.schema_version()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select max(name) from private.migrations $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.seen(upto bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  insert into private.seen (id, seq) values ((select auth.uid()), least(upto, private.latest()))
    on conflict (id) do update set seq = greatest(seen.seq, excluded.seq);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.set_backup_key(pub text, wrapped text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare old private.backup_key;
begin
  perform private.only_admin();
  select * into old from private.backup_key;
  if old.pub = set_backup_key.pub and old.wrapped = set_backup_key.wrapped then return; end if;
  if old.pub is not null and not private.just_signed_in() then
    raise exception 'Nhập lại mật khẩu rồi đổi khoá khôi phục.' using errcode = '42501';
  end if;
  insert into private.backup_key (pub, wrapped) values (set_backup_key.pub, set_backup_key.wrapped)
    on conflict (one) do update set pub = excluded.pub, wrapped = excluded.wrapped, at = now();
  insert into private.backup_key_log (who, pub) values ((select auth.uid()), set_backup_key.pub);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.set_hub(device text, name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới chọn được máy lưu hồ sơ.' using errcode = '42501'; end if;
  insert into private.hub (device, name) values (set_hub.device, set_hub.name)
    on conflict (one) do update set device = excluded.device, name = excluded.name, seen = now();
  perform private.announce('ho-so');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.set_quota(bytes bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới đổi được mức dung lượng.' using errcode = '42501'; end if;
  insert into private.quota (bytes) values (set_quota.bytes) on conflict (one) do update set bytes = excluded.bytes;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.set_site_address(url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới đổi được địa chỉ bản web.' using errcode = '42501'; end if;
  if set_site_address.url = '' then delete from private.site where one;
  else insert into private.site (url) values (set_site_address.url) on conflict (one) do update set url = excluded.url; end if;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.site_address()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return coalesce((select s.url from private.site s), '');
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.snapshots()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.only_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'at', s.at, 'kind', s.kind,
    'projects', jsonb_array_length(s.data -> 'projects'), 'people', jsonb_array_length(s.data -> 'people')) order by s.id desc), '[]') from private.snapshots s);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.storage_use()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare total bigint := pg_catalog.pg_database_size(pg_catalog.current_database()); parts jsonb; used bigint;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới xem được dung lượng.' using errcode = '42501'; end if;
  select jsonb_object_agg(g.part, g.size), sum(g.size) into parts, used from (
    select t.part, sum(pg_catalog.pg_total_relation_size(t.tbl::regclass))::bigint as size
    from (values ('projects', 'public.projects'), ('projects', 'public.assignments'), ('projects', 'public.trips'), ('projects', 'public.customers'),
      ('duties', 'public.duties'), ('history', 'private.log'), ('snapshots', 'private.snapshots')) t (part, tbl)
    group by t.part) g;
  return jsonb_build_object('total', total, 'quota', (select q.bytes from private.quota q), 'parts', parts || jsonb_build_object('other', greatest(total - used, 0)));
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.surveys()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return (with types as (select x ->> 'key' as key, x ->> 'mark' as mark from public.settings s, jsonb_array_elements(s.steps) x)
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'company', p.company, 'tech', p.tech, 'helpers', p.helpers, 'units', private.site_units(p.units), 'milestones', l.list) order by p.id), '[]')
    from public.projects p
    cross join lateral (
      select jsonb_agg(jsonb_build_object('key', case when k.kind = 'khaosat' then k.kind else m ->> 'key' end, 'from', coalesce(m ->> 'from', ''), 'plan', m ->> 'plan', 'done', m ->> 'done') order by m ->> 'plan', m ->> 'done', m ->> 'key') as list
      from jsonb_array_elements(p.milestones) m
      cross join lateral (select split_part(m ->> 'key', '@', 1) as kind) k
      where coalesce((select t.mark from types t where t.key = k.kind), case when k.kind = 'khaosat' then 'CT' else '' end) <> ''
        and (m ->> 'done' <> '' or (m ->> 'plan' <> '' and p.status <> 'tamdung'))
    ) l
    where l.list is not null);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.take_snapshot(before boolean DEFAULT false)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.only_admin();
  return private.snapshot(case when before then 'before' else 'manual' end);
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.upgrade(steps jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '120s'
 SET lock_timeout TO '20s'
AS $function$
declare step record; last text; done int := 0; t text; n int; bad int := 0;
begin
  if private.role() is distinct from 'admin' then raise exception 'Chỉ quản trị mới nâng cấp được cơ sở dữ liệu.' using errcode = '42501'; end if;
  perform private.lock_writes();
  for step in select x ->> 'name' as name, x ->> 'sql' as sql, x ->> 'sig' as sig from jsonb_array_elements(steps) with ordinality e (x, i) order by i loop
    continue when exists (select from private.migrations m where m.name = step.name); -- máy khác vừa nâng cấp xong
    select max(m.name) into last from private.migrations m;
    if step.name is null or step.name <= last or step.sig !~ '^[0-9a-f]{128}$' or not private.ed25519_ok(
        convert_to(concat_ws(E'\n', 'gantto-nang-cap', last, step.name, encode(sha256(convert_to(step.sql, 'UTF8')), 'hex')), 'UTF8'), decode(step.sig, 'hex'), private.release_key()) is true then
      raise exception 'File nâng cấp không đúng chữ ký hoặc không đúng thứ tự.' using errcode = '22023';
    end if;
    if done = 0 then
      perform private.snapshot('before');
      create temp table qlda_truoc (tbl text, id text, row jsonb) on commit drop;
      for t in select c.table_name from information_schema.columns c join pg_catalog.pg_tables b on b.schemaname = c.table_schema and b.tablename = c.table_name
        where c.table_schema = 'public' and c.column_name = 'id' loop
        execute format('insert into pg_temp.qlda_truoc select %L, x.id::text, to_jsonb(x) from public.%I x', t, t);
      end loop;
    end if;
    perform set_config('search_path', 'public, extensions, pg_temp', true); -- như lúc chạy bằng mã truy cập
    execute step.sql;
    perform set_config('search_path', '', true);
    insert into private.migrations (name) values (step.name);
    done := done + 1;
  end loop;
  if done > 0 then
    for t in select distinct o.tbl from pg_temp.qlda_truoc o loop
      if to_regclass(format('public.%I', t)) is null then bad := bad + 1; continue; end if;
      execute format('select count(*) from pg_temp.qlda_truoc o left join public.%I x on x.id::text = o.id
        where o.tbl = %L and (x.id is null or exists (select from jsonb_each(o.row) e where to_jsonb(x) -> e.key is distinct from e.value))', t, t) into n;
      bad := bad + n;
    end loop;
    if bad > 0 then raise exception 'Đã dừng nâng cấp vì sẽ làm đổi % dòng dữ liệu đang có. Dữ liệu vẫn nguyên như trước.', bad using errcode = '23514'; end if;
    notify pgrst, 'reload schema';
  end if;
  return done;
end $function$;

-- gọi được: authenticated, service_role
CREATE OR REPLACE FUNCTION public.version()
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if private.role() is null then raise exception 'Tài khoản không hoạt động.' using errcode = '42501'; end if;
  return private.latest();
end $function$;
