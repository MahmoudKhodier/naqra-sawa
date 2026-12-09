-- =====================================================================
-- The usage counter, per person (supabase/migrations/20261209000000_usage.sql): table public.usage(circle_id, uid,
-- day, key, n), RPC usage_add. usage_read and usage_totals are gone (the report schema replaces them).
-- Runs after test.sql (same users and schema t).
-- Cast: A owns cU, B is a member, D an admin, C an outsider who owns cV, UX a member whose account is deleted.
-- =====================================================================

\set UX '00000000-0000-4000-8000-0000000000e1'
insert into auth.users (id, email) values (:'UX', 'ux@test');
select t.set('UX', :'UX');

begin;
select t.login('A');
select t.set('cU', c.id::text) from create_circle('usage') c;
commit;
select t.set('codeU', invite_code) from circles where id = t.id('cU');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeU'))$$, 'usage: (setup) B joins cU');
commit;
begin;
select t.login('D');
select t.lives($$select join_circle(t.v('codeU'))$$, 'usage: (setup) D joins cU');
commit;
begin;
select t.login('UX');
select t.lives($$select join_circle(t.v('codeU'))$$, 'usage: (setup) UX joins cU');
commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cU'), t.id('D'), 'admin')$$, 'usage: (setup) D becomes admin');
commit;
begin;
select t.login('C');
select t.set('cV', c.id::text) from create_circle('usage other') c;
commit;
select t.set('uToday', ((now() at time zone 'Africa/Cairo')::date)::text);

-- 1. a member adds counts: the rows carry their uid
begin;
select t.login('B');
select t.is(usage_add(t.id('cU'), jsonb_build_object(t.v('uToday'), '{"throw": 3, "rd.open": 5}'::jsonb)),
            '{"ok": true}'::jsonb, 'usage: a member adds counts');
commit;
select t.is((select uid::text || '/' || n from public.usage where circle_id = t.id('cU') and key = 'throw'), t.v('B') || '/3',
            'usage: the row is B''s, with n = 3');
select t.is((select n from public.usage where circle_id = t.id('cU') and uid = t.id('B') and key = 'rd.open'), 5,
            'usage: … and rd.open = 5');

-- 2. a second call adds up
begin;
select t.login('B');
select usage_add(t.id('cU'), jsonb_build_object(t.v('uToday'), '{"throw": 2}'::jsonb));
commit;
select t.is((select n from public.usage where circle_id = t.id('cU') and uid = t.id('B') and key = 'throw'), 5,
            'usage: a second call adds up');

-- 3. a caller writes only their own uid: D's counts are D's row, B's stays; members come from distinct uids
begin;
select t.login('D');
select usage_add(t.id('cU'), jsonb_build_object(t.v('uToday'), '{"throw": 1}'::jsonb));
-- a uid smuggled in the batch is just a key that is not a word: skipped
select t.lives(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'),
                 jsonb_build_object(t.v('uToday'), jsonb_build_object('uid', t.v('B'), t.v('B'), 7))),
               'usage: a batch naming another uid does not fail');
commit;
select t.is((select string_agg(uid::text || '=' || n, ',' order by uid) from public.usage where circle_id = t.id('cU') and key = 'throw'),
            t.v('B') || '=5,' || t.v('D') || '=1', 'usage: D''s call wrote D''s row only; B''s stays 5');
select t.is((select count(*) from public.usage where circle_id = t.id('cU') and (key = 'uid' or key = t.v('B'))), 0::bigint,
            'usage: … and the smuggled uid wrote nothing');
select t.is((select count(distinct uid) from public.usage where circle_id = t.id('cU') and key = 'throw'), 2::bigint,
            'usage: members who threw = distinct uids (2)');

-- 4. a non-member and anon are refused, and no row appears
begin;
select t.login('C');
select t.throws(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'), jsonb_build_object(t.v('uToday'), '{"poke": 1}'::jsonb)), '42501',
                'usage: a non-member is refused');
commit;
begin;
select t.login('anon');
select t.throws(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'), jsonb_build_object(t.v('uToday'), '{"poke": 1}'::jsonb)), '42501',
                'usage: anon is refused');
commit;
select t.is((select count(*) from public.usage where key = 'poke'), 0::bigint, 'usage: … and no row appears');

-- 5. a day 9 days back and one 2 days ahead are skipped; the rest of the batch is saved
begin;
select t.login('B');
select t.lives(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'),
                 jsonb_build_object(((t.v('uToday'))::date - 9)::text, '{"rx": 1}'::jsonb,
                                    ((t.v('uToday'))::date + 2)::text, '{"rx": 1}'::jsonb,
                                    ((t.v('uToday'))::date - 8)::text, '{"rx": 1}'::jsonb,
                                    'today', '{"rx": 1}'::jsonb,
                                    '2026-02-31', '{"rx": 1}'::jsonb,
                                    t.v('uToday'), '{"rx": 2}'::jsonb)),
               'usage: a batch with days out of range does not fail');
commit;
select t.is((select string_agg(day::text || '=' || n, ',' order by day) from public.usage where circle_id = t.id('cU') and key = 'rx'),
            ((t.v('uToday'))::date - 8)::text || '=1,' || t.v('uToday') || '=2',
            'usage: days 9 back, 2 ahead and not real dates are skipped; 8 back and today are saved');

-- 6. keys that are not short ASCII words are skipped
begin;
select t.login('B');
select t.lives(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'),
                 jsonb_build_object(t.v('uToday'), jsonb_build_object('كتاب', 1, 'Throw', 1, 'a b', 1, repeat('a', 30), 1, 'note.new', 1))),
               'usage: a batch with bad keys does not fail');
commit;
select t.is((select array_agg(key order by key) from public.usage where circle_id = t.id('cU') and day = t.v('uToday')::date
               and key not in ('throw', 'rd.open', 'rx')),
            array['note.new'], 'usage: «كتاب», «Throw», «a b» and a 30-letter key are skipped');

-- 7. n is clamped to 500; a negative, text, array or object value is skipped without an error
begin;
select t.login('B');
select t.lives(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'),
                 jsonb_build_object(t.v('uToday'), '{"ink.on": 100000, "poke": -3, "chest.open": "x", "toc.open": [2, 1], "hd.add": {"n": 4}}'::jsonb)),
               'usage: odd values do not fail the batch');
commit;
select t.is((select n from public.usage where circle_id = t.id('cU') and key = 'ink.on'), 500, 'usage: n of 100000 is clamped to 500');
select t.is((select count(*) from public.usage where circle_id = t.id('cU') and key in ('poke', 'chest.open', 'toc.open', 'hd.add')), 0::bigint,
            'usage: a negative, text, array or object value is skipped');

-- 8. the 121st key of a day for one member is skipped; another member still has their own 120
begin;
select t.login('B');
select t.lives(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'),
                 jsonb_build_object(((t.v('uToday'))::date - 1)::text,
                                    (select jsonb_object_agg('k' || i, 1) from generate_series(1, 120) i))),
               'usage: 120 keys on one day');
select t.lives(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'),
                 jsonb_build_object(((t.v('uToday'))::date - 1)::text, '{"k121": 1, "k5": 1}'::jsonb)),
               'usage: one more key on that day');
commit;
begin;
select t.login('D');
select usage_add(t.id('cU'), jsonb_build_object(((t.v('uToday'))::date - 1)::text, '{"k121": 1}'::jsonb));
commit;
select t.is((select count(*) from public.usage where circle_id = t.id('cU') and uid = t.id('B') and day = t.v('uToday')::date - 1), 120::bigint,
            'usage: B''s 121st key of a day is skipped');
select t.is((select n from public.usage where circle_id = t.id('cU') and uid = t.id('B') and day = t.v('uToday')::date - 1 and key = 'k5'), 2,
            'usage: … a key already there still adds up');
select t.is((select n from public.usage where circle_id = t.id('cU') and uid = t.id('D') and day = t.v('uToday')::date - 1 and key = 'k121'), 1,
            'usage: … and D''s cap is D''s own (k121 saved for D)');

-- 9. a batch over 16 KB is refused
begin;
select t.login('B');
select t.throws(format($$select usage_add(%L::uuid, %L::jsonb)$$, t.v('cU'),
                  jsonb_build_object(t.v('uToday'), (select jsonb_object_agg('key' || i, 1) from generate_series(1, 2000) i))),
                '22023', 'usage: a batch over 16 KB is refused');
select t.throws(format($$select usage_add(%L::uuid, '[1, 2]'::jsonb)$$, t.v('cU')), '22023', 'usage: a batch that is not an object is refused');
commit;

-- 10. usage_read and usage_totals are gone (the developer reads report.* on the PC)
select t.ok(to_regprocedure('public.usage_read(uuid, date, date)') is null, 'usage: usage_read is gone');
select t.ok(to_regclass('public.usage_totals') is null, 'usage: the view usage_totals is gone');
select t.ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'usage' and column_name = 'm'),
            'usage: no column m');

-- 11. no direct reads or writes through the API roles
begin;
select t.login('A');
select t.throws($$select * from public.usage$$, '42501', 'usage: authenticated cannot select the table');
select t.throws(format($$insert into public.usage (circle_id, uid, day, key, n) values (%L, %L, current_date, 'x.y', 1)$$, t.v('cU'), t.v('B')), '42501',
                'usage: authenticated cannot write the table (not even someone else''s uid)');
commit;
begin;
select t.login('anon');
select t.throws($$select * from public.usage$$, '42501', 'usage: anon cannot select the table');
commit;

-- 12. deleting the account deletes its rows; deleting the circle deletes the rest
begin;
select t.login('UX');
select usage_add(t.id('cU'), jsonb_build_object(t.v('uToday'), '{"throw": 4}'::jsonb));
commit;
select t.is((select n from public.usage where uid = t.id('UX') and key = 'throw'), 4, 'usage: (setup) UX counted');
begin;
set local role supabase_auth_admin;
delete from auth.users where id = t.id('UX');
commit;
select t.is((select count(*) from public.usage where uid = t.id('UX')), 0::bigint, 'usage: deleting the account deletes its rows');
begin;
select t.login('A');
select t.lives($$select delete_circle(t.id('cU'))$$, 'usage: (setup) the owner deletes cU');
commit;
select t.is((select count(*) from public.usage where circle_id = t.id('cU')), 0::bigint, 'usage: deleting the circle deletes its rows');
-- 13. the migration runs twice: run.sh applies every migration a second time before the tests
