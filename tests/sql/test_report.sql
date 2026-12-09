-- =====================================================================
-- The developer's report schema (supabase/migrations/20261210000000_report.sql) and its login role
-- (supabase/setup/report-role.sql). Runs after test.sql (same users and schema t).
-- Cast (made-up people): R1 owns cR and is active, R2 is a member with almost nothing, R3 is in no circle.
-- R1 and R2 signed up 170 days ago (their sign-up week has nobody else), R3 today.
-- Seeded docs/objects are written as the superuser with triggers off (session_replication_role = replica), so the
-- numbers are exactly what is seeded.
-- =====================================================================

\set R1 '00000000-0000-4000-8000-0000000000f1'
\set R2 '00000000-0000-4000-8000-0000000000f2'
\set R3 '00000000-0000-4000-8000-0000000000f3'
select t.set('R1', :'R1'), t.set('R2', :'R2'), t.set('R3', :'R3');
select t.set('rToday', report.today()::text);
-- noon (Cairo) of a day N days back
create function t.noon(p_back int) returns timestamptz language sql stable as $$
  select ((report.today() - p_back)::timestamp + interval '12 hours') at time zone 'Africa/Cairo'
$$;

insert into auth.users (id, email, created_at, last_sign_in_at, recovery_sent_at, confirmation_sent_at) values
  (:'R1', 'r1@example.com', t.noon(170), now() - interval '2 days', now() - interval '10 minutes', now() - interval '2 hours'),
  (:'R2', 'r2@example.com', t.noon(170), null, null, null),
  (:'R3', 'r3@example.com', now(), null, null, null);

begin;
select t.login('R1');
select t.set('cR', c.id::text) from create_circle('حلقة التقرير') c;
commit;
select t.set('codeR', invite_code) from circles where id = t.id('cR');
begin;
select t.login('R2');
select t.lives($$select join_circle(t.v('codeR'))$$, 'report: (setup) R2 joins cR');
commit;

-- R1 today: two keys through the real RPC
begin;
select t.login('R1');
select usage_add(t.id('cR'), jsonb_build_object(t.v('rToday'), '{"zz.one": 3, "zz.two": 1}'::jsonb));
commit;

set session_replication_role = replica;
-- older counts (usage_add takes only the last 8 days)
insert into public.usage (circle_id, uid, day, key, n) values
  (t.id('cR'), t.id('R1'), report.today() - 160, 'zz.one', 4),
  (t.id('cR'), t.id('R1'), report.today() - 160, 'app.open', 2),
  (t.id('cR'), t.id('R1'), report.today() - 140, 'zz.one', 1),
  (t.id('cR'), t.id('R2'), report.today() - 20, 'zz.one', 5);
-- profiles: R1 read on 4 real days (a bad key and an impossible date are left out)
insert into public.profiles (user_id, data, updated_at) values
  (t.id('R1'), jsonb_build_object('nick', 'رنا', 'days', jsonb_build_object(
      t.v('rToday'), 12, (report.today() - 5)::text, 8, (report.today() - 40)::text, 20, (report.today() - 160)::text, 7,
      'bad', 3, '2026-02-31', 9)), now() - interval '3 days'),
  (t.id('R2'), '{"nick": "سما"}'::jsonb, now() - interval '100 days')
on conflict (user_id) do update set data = excluded.data, updated_at = excluded.updated_at;
-- docs
insert into public.docs (circle_id, col, id, data, deleted, updated_at, updated_by) values
  (t.id('cR'), 'notes', 'rn1', jsonb_build_object('by', t.v('R1'), 'at', t.noon(160), 'kind', 'note', 'text', 'x'), false, t.noon(160), null),
  (t.id('cR'), 'notes', 'rn2', '{}'::jsonb, true, now() - interval '2 days', null),
  (t.id('cR'), 'data/users/' || t.v('R1') || '/my/notes', 'rm1', '{"text": "mine"}'::jsonb, false, now() - interval '2 days', null),
  (t.id('cR'), 'data/users/' || t.v('R1') || '/my/notes', 'rm2', '{"kind": "arch", "of": "rn9"}'::jsonb, false, now() - interval '2 days', null),
  (t.id('cR'), 'msgs', 'rg1', jsonb_build_object('by', t.v('R1'), 'at', t.noon(2), 'text', 'hi'), false, now() - interval '2 days', null),
  (t.id('cR'), 'msgs', 'rg2', jsonb_build_object('by', t.v('R1'), 'at', t.noon(2), 'text', '🎙', 'aud', jsonb_build_object('p', 'x', 'sec', 4)), false, now() - interval '2 days', null),
  (t.id('cR'), 'pics', 'rp1', jsonb_build_object('by', t.v('R1'), 'at', t.noon(2), 'b', 'rb1'), false, now() - interval '2 days', null),
  (t.id('cR'), 'data/users/' || t.v('R1') || '/my/pics', 'rp2', jsonb_build_object('by', t.v('R1'), 'at', t.noon(2)), false, now() - interval '2 days', null),
  (t.id('cR'), 'books', 'rb1', jsonb_build_object('addedBy', t.v('R1'), 'title', 'كتاب'), false, now() - interval '40 days', null),
  (t.id('cR'), 'books', 'rb2', '{}'::jsonb, true, now() - interval '2 days', null),
  (t.id('cR'), 'data/users/' || t.v('R1') || '/my/books', 'my-rb3', '{"title": "خاص"}'::jsonb, false, now() - interval '2 days', null);
-- files: a PDF and a picture of cR count; a cover and another circle's file don't
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('books', t.v('cR') || '/rb1.pdf', t.id('R1'), '{"size": 1000}'),
  ('pics', t.v('cR') || '/rb1/' || t.v('R1') || '/p.webp', t.id('R1'), '{"size": 200}'),
  ('covers', t.v('cR') || '/rb1.jpg', t.id('R1'), '{"size": 50}'),
  ('books', '00000000-0000-4000-8000-0000000000ff/x.pdf', t.id('R1'), '{"size": 70}');
set session_replication_role = origin;

-- ---------------------------------------------------------------------
-- 1. The numbers on seeded data
-- ---------------------------------------------------------------------
-- members
select t.is((select email || '|' || nick || '|' || jsonb_array_length(circles) || '|' || (circles -> 0 ->> 'role') || '|' || (circles -> 0 ->> 'name')
               from report.members where uid = t.id('R1')),
            'r1@example.com|رنا|1|owner|حلقة التقرير', 'report.members: R1''s email, nick and circle');
select t.is((select signed_up = t.noon(170) and last_sign_in > now() - interval '3 days' from report.members where uid = t.id('R1')), true,
            'report.members: signed_up and last_sign_in');
select t.is((select pages_total::text || '/' || pages_30d || '/' || days_read_30d from report.members where uid = t.id('R1')), '47/20/2',
            'report.members: pages total 47, 30 days 20 on 2 days (bad keys left out)');
select t.is((select notes || '/' || msgs || '/' || voice || '/' || pics || '/' || books_added from report.members where uid = t.id('R1')), '2/2/1/2/2',
            'report.members: notes 2 (no deleted, no arch), msgs 2, voice 1, pics 2, books 2');
select t.is((select features_30d from report.members where uid = t.id('R1')), '{"zz.one": 3, "zz.two": 1}'::jsonb,
            'report.members: features_30d');
select t.is((select last_active from report.members where uid = t.id('R1')), report.today()::timestamp at time zone 'Africa/Cairo',
            'report.members: last_active = the start of today (usage today is the latest)');
select t.is((select plan || '|' || purchases::text || '|' || spent from report.members where uid = t.id('R1')), 'free|[]|0',
            'report.members: plan free, no purchases, spent 0');
select t.is((select circles::text || '|' || pages_total || '|' || features_30d::text || '|' || coalesce(last_active::text, 'null') || '|' || coalesce(nick, 'null')
               from report.members where uid = t.id('R3')),
            '[]|0|{}|null|null', 'report.members: a member in no circle, with nothing');
select t.is((select count(*) from report.members), (select count(*) from auth.users), 'report.members: one row per account');

-- circles
select t.is((select owner_email || '|' || members || '|' || active_7d || '|' || books || '|' || docs_30d || '|' || storage_bytes
               from report.circles where id = t.id('cR')),
            'r1@example.com|2|1|1|7|1200', 'report.circles: owner, members, active this week, books, docs in 30 days, storage');

-- daily
select t.is((select count(*) || '|' || min(day) || '|' || max(day) from report.daily),
            '180|' || (report.today() - 179)::text || '|' || t.v('rToday'), 'report.daily: 180 days ending today');
select t.is((select active_users || '|' || new_users || '|' || pages || '|' || notes || '|' || msgs || '|' || app_opens
               from report.daily where day = report.today() - 160),
            '1|0|7|1|0|2', 'report.daily: a past day of R1''s (active, pages, a note, app opens)');
select t.is((select new_users from report.daily where day = report.today() - 170), 2::bigint, 'report.daily: R1 and R2 signed up that day');

-- features
select t.is((select users_30d || '|' || uses_30d || '|' || circles_30d || '|' || users_all || '|' || last_day
               from report.features where key = 'zz.one'),
            '2|8|1|2|' || t.v('rToday'), 'report.features: zz.one over 30 days and all time');
select t.is((select jsonb_array_length(weekly) || '|' || (weekly -> 11 ->> 'week') || '|' || (weekly -> 11 ->> 'uses') || '|' || (weekly -> 11 ->> 'users')
               from report.features where key = 'zz.one'),
            '12|' || report.week_of(report.today())::text || '|3|1', 'report.features: 12 weeks, this week last');
select t.is((select (weekly -> 0 ->> 'week')::date from report.features where key = 'zz.one'), report.week_of(report.today()) - 77,
            'report.features: … the oldest first');
select t.is((select sum((w ->> 'uses')::int) from report.features, jsonb_array_elements(weekly) w where key = 'zz.one'), 8::bigint,
            'report.features: … the weeks hold the 8 uses of the last 12 weeks');

-- member_features
select t.is((select n_30d || '|' || n_all || '|' || last_day from report.member_features where uid = t.id('R1') and key = 'zz.one'),
            '3|8|' || t.v('rToday'), 'report.member_features: R1 zz.one');
select t.is((select n_30d || '|' || n_all from report.member_features where uid = t.id('R1') and key = 'app.open'), '0|2',
            'report.member_features: R1 app.open (all of it old)');

-- limits
select t.is((select emails_1h || '|' || emails_24h from report.limits), '1|2', 'report.limits: emails in the last hour and day');
select t.is((select auth_users from report.limits), (select count(*) from auth.users), 'report.limits: auth users');
select t.is((select (storage ->> 'books')::bigint from report.limits),
            (select sum((metadata ->> 'size')::bigint)::bigint from storage.objects where bucket_id = 'books'), 'report.limits: storage per bucket');
select t.ok((select storage ? 'pics' and storage ? 'covers' and db_bytes > 0 and mau >= 1 from report.limits), 'report.limits: every bucket, db size, mau');
select t.is((select last_write from report.limits), (select max(updated_at) from public.docs), 'report.limits: last_write');

-- retention: R1 and R2's week has nobody else
select t.is((select signed_up || '|' || active_w1 || '|' || active_w2 || '|' || active_w4 from report.retention
              where cohort_week = report.week_of(report.today() - 170)),
            '2|1|0|1', 'report.retention: 2 signed up; R1 active in week 1 and week 4, nobody in week 2');
select t.is((select coalesce(active_w1::text, 'null') from report.retention where cohort_week = report.week_of(report.today())), 'null',
            'report.retention: this week''s cohort has no week 1 yet (null, not 0)');

-- migrations: none here; the rows of naqra_meta.applied once it exists
select t.is((select count(*) from report.migrations), 0::bigint, 'report.migrations: no rows without naqra_meta');
set role postgres;
create schema naqra_meta;
create table naqra_meta.applied (name text primary key, applied_at timestamptz not null default now());
insert into naqra_meta.applied (name) values ('20261210000000_report.sql'), ('20261028000000_init.sql');
reset role;
select t.is((select string_agg(name, ',' order by name) from report.migrations), '20261028000000_init.sql,20261210000000_report.sql',
            'report.migrations: the recorded files');

-- ---------------------------------------------------------------------
-- 2. The role: the setup file, then the migration again (its grants now apply)
-- ---------------------------------------------------------------------
select t.ok(not exists (select 1 from pg_roles where rolname = 'naqra_report'), 'report: (setup) no naqra_report yet');
set role postgres;
\ir ../../supabase/setup/report-role.sql
\ir ../../supabase/migrations/20261210000000_report.sql
reset role;
select t.ok((select rolcanlogin and not rolinherit and not rolsuper and not rolbypassrls from pg_roles where rolname = 'naqra_report'),
            'report: naqra_report logs in, noinherit, no superuser, no bypassrls');
select t.ok((select rolconfig @> array['default_transaction_read_only=on', 'statement_timeout=30s'] from pg_roles where rolname = 'naqra_report'),
            'report: naqra_report is read-only by default with a 30 s timeout');

begin;
set local role naqra_report;
select t.lives($$select count(*) from report.members$$, 'report: naqra_report selects report.members');
select t.lives($$select count(*) from report.circles$$, 'report: … report.circles');
select t.lives($$select count(*) from report.daily$$, 'report: … report.daily');
select t.lives($$select count(*) from report.features$$, 'report: … report.features');
select t.lives($$select count(*) from report.member_features$$, 'report: … report.member_features');
select t.lives($$select count(*) from report.limits$$, 'report: … report.limits');
select t.lives($$select count(*) from report.retention$$, 'report: … report.retention');
select t.lives($$select count(*) from report.migrations$$, 'report: … report.migrations');
select t.is((select email from report.members where uid = t.id('R1')), 'r1@example.com', 'report: … and sees the numbers');
select t.throws($$select * from public.docs limit 1$$, '42501', 'report: naqra_report cannot select public.docs');
select t.throws($$select * from auth.users limit 1$$, '42501', 'report: … nor auth.users');
select t.throws($$select * from public.usage limit 1$$, '42501', 'report: … nor public.usage');
select t.throws($$select * from public.profiles limit 1$$, '42501', 'report: … nor public.profiles');
select t.throws($$select * from storage.objects limit 1$$, '42501', 'report: … nor storage.objects');
select t.throws($$select * from naqra_meta.applied limit 1$$, '42501', 'report: … nor naqra_meta.applied');
select t.throws($$select * from report._activity limit 1$$, '42501', 'report: … nor the internal views');
commit;
-- writes, even in a read-write transaction (the privileges are the guard, not the read-only default)
begin read write;
set local role naqra_report;
select t.throws(format($$insert into public.docs (circle_id, col, id, data) values (%L, 'notes', 'evil', '{}')$$, t.v('cR')), '42501',
                'report: naqra_report cannot insert into public.docs');
select t.throws($$update auth.users set email = 'x@example.com'$$, '42501', 'report: … nor update auth.users');
select t.throws($$delete from public.usage$$, '42501', 'report: … nor delete from public.usage');
select t.throws($$update public.circles set name = 'x'$$, '42501', 'report: … nor update public.circles');
select t.throws($$delete from storage.objects$$, '42501', 'report: … nor delete storage files');
select t.throws($$insert into naqra_meta.applied (name) values ('x')$$, '42501', 'report: … nor record a migration');
select t.throws($$delete from report.members$$, '55000', 'report: … nor write through a report view (none can be written)');
select t.throws(format($$select usage_add(%L::uuid, '{}'::jsonb)$$, t.v('cR')), '42501', 'report: … nor call usage_add');
select t.throws($$create table report.x (a int)$$, '42501', 'report: … nor create anything in report');
commit;
select t.ok(not exists (select 1 from information_schema.role_table_grants
                         where grantee = 'naqra_report' and privilege_type <> 'SELECT'),
            'report: naqra_report holds no privilege but select on any table or view');
select t.ok(not exists (select 1 from information_schema.role_table_grants
                         where grantee = 'naqra_report' and table_schema <> 'report'),
            'report: … and nothing outside report');
select t.is((select count(*) from public.usage where circle_id = t.id('cR')), 6::bigint, 'report: nothing changed');

-- anon and authenticated cannot read report
begin;
select t.login('anon');
select t.throws($$select * from report.members$$, '42501', 'report: anon cannot read report.members');
select t.throws($$select * from report.limits$$, '42501', 'report: … nor report.limits');
commit;
begin;
select t.login('R1');
select t.throws($$select * from report.members$$, '42501', 'report: authenticated cannot read report.members');
select t.throws($$select * from report.circles$$, '42501', 'report: … nor report.circles');
select t.throws($$select report.today()$$, '42501', 'report: … nor call its functions');
commit;

-- clean up what other files could see: the made-up schema, the files, the circle
set role postgres;
drop schema naqra_meta cascade;
reset role;
delete from storage.objects where name like t.v('cR') || '/%' or name = '00000000-0000-4000-8000-0000000000ff/x.pdf';
