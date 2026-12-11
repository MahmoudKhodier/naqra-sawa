-- =====================================================================
-- «المجلس» on the phone's notifications: supabase/migrations/20261204180000_msgnew.sql
-- Runs after test_device_inbox.sql. A makes circle cM, B joins; C is outside it.
-- =====================================================================

select t.set('tmA', repeat('a7', 32));
select t.set('tmB', repeat('b7', 32));
select t.set('tmC', repeat('c7', 32));

begin;
select t.login('A');
select t.set('cM', c.id::text) from create_circle('حلقة المجلس') c;
commit;
select t.set('codeM', invite_code) from circles where id = t.id('cM');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeM'))$$, 'msgnew: (setup) B joins cM');
select t.lives($$select register_device(t.v('tmB'), 'eg')$$, 'msgnew: (setup) B registers a phone');
select t.login('A');
select t.lives($$select register_device(t.v('tmA'), 'eg')$$, 'msgnew: (setup) A registers a phone');
select t.login('C');
select t.lives($$select register_device(t.v('tmC'), 'en')$$, 'msgnew: (setup) C registers a phone');
commit;

-- ---------- structure ----------
select t.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = 'device_inbox' and p.pronargs = 2),
            'msgnew: the old two-argument device_inbox is gone (no ambiguous overloads)');
select t.ok(has_function_privilege('anon', 'public.device_inbox(text, timestamptz, text[], timestamptz)', 'execute'),
            'msgnew: the closed app (anon key) may still ask for its inbox');
select t.ok(not has_function_privilege('anon', 'public.device_msgnew(text, boolean)', 'execute'),
            'msgnew: the switch needs a signed-in account');
select t.is((select msgnew from devices where user_id = t.id('A')), true, 'msgnew: a phone''s switch starts on');

-- ---------- messages in cM ----------
-- bk (a book, portion w1 = pages 1–10), bkGone (a book later removed).
-- B: two messages tagged with bk (one at a page, one at the portion), one old-style (b/ch only), one untagged,
-- one in a hidden chapter channel, one tagged with bkGone, one deleted, an answer to A's message, an old one (before msince).
-- A: one of A's own.
begin;
select t.login('A');
-- A added it, so A reads it (a book its members don't read is quiet by default since 20261212040000_mj_mute.sql)
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'books', 'bk',
                 '{"title": "الأيام", "wirds": [{"id": "w1", "n": 1, "from": 1, "to": 10}]}'::jsonb || jsonb_build_object('addedBy', t.v('A')))$$, 'msgnew: (setup) a book');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'books', 'bkGone', '{"title": "كتاب راح"}')$$,
               'msgnew: (setup) another book');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mA0',
                 jsonb_build_object('by', t.v('A'), 'b', '_c', 'ch', 'gen', 'text', 'صباح الخير', 'at', now() - interval '40 minutes'))$$,
               'msgnew: (setup) A writes in the circle');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mA1',
                 jsonb_build_object('by', t.v('A'), 'b', 'bk', 'ch', 'gen', 'ref', jsonb_build_object('b', 'bk'), 'text', 'رأيي', 'at', now() - interval '3 minutes'))$$,
               'msgnew: (setup) A writes about the book');
commit;

begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'prog', 'bk~' || t.v('B'), jsonb_build_object('u', t.v('B'), 'in', 1))$$,
               'msgnew: (setup) B reads the book too («اقرا معاهم»)');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mOld',
                 jsonb_build_object('by', t.v('B'), 'b', '_c', 'ch', 'gen', 'text', 'قديمة', 'at', now() - interval '2 hours'))$$,
               'msgnew: (setup) an older message');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB1',
                 jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'w1', 'ref', jsonb_build_object('b', 'bk', 'p', 7), 'text', 'سر الصفحة ٧', 'at', now() - interval '30 minutes'))$$,
               'msgnew: (setup) B tags page 7 of the book');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB2',
                 jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'w1', 'ref', jsonb_build_object('b', 'bk', 'w', 'w1'), 'text', 'الورد ده', 'at', now() - interval '25 minutes'))$$,
               'msgnew: (setup) B tags the portion');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB3',
                 jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'gen', 'text', 'من تطبيق قديم', 'at', now() - interval '20 minutes'))$$,
               'msgnew: (setup) B writes from an older app (b/ch only)');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB4',
                 jsonb_build_object('by', t.v('B'), 'b', '_c', 'ch', 'gen', 'text', 'للحلقة', 'at', now() - interval '15 minutes'))$$,
               'msgnew: (setup) B writes to the circle (untagged)');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB5',
                 jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'hd-x', 'text', 'فصل', 'at', now() - interval '14 minutes'))$$,
               'msgnew: (setup) B writes in a hidden chapter channel');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB6',
                 jsonb_build_object('by', t.v('B'), 'b', 'bkGone', 'ch', 'gen', 'ref', jsonb_build_object('b', 'bkGone'), 'text', 'عن كتاب راح', 'at', now() - interval '12 minutes'))$$,
               'msgnew: (setup) B tags the other book');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB7',
                 jsonb_build_object('by', t.v('B'), 'b', '_c', 'ch', 'gen', 'text', 'هتتمسح', 'at', now() - interval '11 minutes'))$$,
               'msgnew: (setup) B writes one more');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mB8',
                 jsonb_build_object('by', t.v('B'), 'b', '_c', 'ch', 'gen', 're', 'mA0', 'text', 'صباح النور', 'at', now() - interval '10 minutes'))$$,
               'msgnew: (setup) B answers A''s message');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cM') and col = 'msgs' and id = 'mB7'$$), 1::bigint,
            'msgnew: (setup) B deletes one');
commit;
begin;
select t.login('A');
select t.is(t.affected($$update docs set deleted = true where circle_id = t.id('cM') and col = 'books' and id = 'bkGone'$$), 1::bigint,
            'msgnew: (setup) the other book is removed');
commit;

-- an older app (no capability): exactly what it got before, no `msgs`
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.set('old', device_inbox(t.v('tmA'), now() - interval '1 hour')::text);
commit;
select t.ok(not (t.v('old')::jsonb ? 'msgs') and not (t.v('old')::jsonb ? 'moff'), 'msgnew: an older app (no flag) gets no message lines');
select t.is((select array_agg(e ->> 'kind') from jsonb_array_elements(t.v('old')::jsonb -> 'events') e where e ->> 'circle' = 'حلقة المجلس'),
            array['msgreply'], 'msgnew: … and still its answer to my message');
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.ok(not (device_inbox(t.v('tmA'), null, array['other'], now() - interval '1 hour') ? 'msgs'),
            'msgnew: an unknown flag gets nothing new either');
commit;

-- a new app: the flag and its own cursor
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.set('newA', device_inbox(t.v('tmA'), now() - interval '1 hour', array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.is(t.v('newA')::jsonb -> 'events', t.v('old')::jsonb -> 'events', 'msgnew: the cheers and replies are unchanged with the flag');
select t.is(jsonb_array_length(t.v('newA')::jsonb -> 'msgs'), 2,
            'msgnew: folded into one line per book: the book''s and the circle''s');
select t.is((select (g ->> 'n')::int from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g where g ->> 'bid' = 'bk'), 3,
            'msgnew: the book''s line counts the page tag, the portion tag and the older app''s message');
select t.is((select g ->> 'book' from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g where g ->> 'bid' = 'bk'), 'الأيام',
            'msgnew: … and names the book');
select t.is((select count(*) from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g where not (g ? 'bid')), 1::bigint,
            'msgnew: one line for the circle''s');
select t.is((select sum((g ->> 'n')::int) from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g where not (g ? 'bid')), 2::bigint,
            'msgnew: … an untagged message and one about a removed book (no hidden chapter channel, no deleted one, no answer to mine, nothing older)');
select t.ok((select bool_and(g ->> 'circle' = 'حلقة المجلس') from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g),
            'msgnew: each line names the circle');
select t.ok((select bool_and(not (g ? 'text') and not (g ? 'from') and not (g ? 'p') and not (g ? 'wird') and not (g ? 'id'))
               from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g),
            'msgnew: no words, no names, no page, no portion');
select t.ok(position('سر الصفحة' in t.v('newA')) = 0 and position(t.v('B') in t.v('newA')) = 0,
            'msgnew: the answer carries no message text and no user id');
select t.ok((select (g ->> 'at')::timestamptz between now() - interval '21 minutes' and now() - interval '19 minutes'
               from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g where g ->> 'bid' = 'bk'),
            'msgnew: a line''s time is its newest message (my own message there is not counted)');

-- its own cursor: nothing again after the newest line's time
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.is(device_inbox(t.v('tmA'), null, array['msgnew'],
                         (select max((g ->> 'at')::timestamptz) from jsonb_array_elements(t.v('newA')::jsonb -> 'msgs') g)) -> 'msgs',
            '[]'::jsonb, 'msgnew: past its cursor, nothing comes twice');
commit;
-- the cheers' 20 are not shared: 25 cheers to A and the message lines still come
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cM'), 'pokes', 'pm' || i, jsonb_build_object('from', t.v('B'), 'to', t.v('A'), 'kind', 'cheer', 'at', now() - make_interval(secs => i))
                   from generate_series(1, 25) i$$, 'msgnew: (setup) 25 cheers to A');
commit;
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.set('busy', device_inbox(t.v('tmA'), now() - interval '1 hour', array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.is(jsonb_array_length(t.v('busy')::jsonb -> 'events'), 20, 'msgnew: cheers still fill their 20');
select t.is(jsonb_array_length(t.v('busy')::jsonb -> 'msgs'), 2, 'msgnew: … and the message lines come beside them');

-- never my own: B's phone sees only A's two messages
update devices set last_seen = null where user_id = t.id('B');
begin;
select t.login('anon');
select t.set('newB', device_inbox(t.v('tmB'), null, array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.is((select jsonb_agg(jsonb_build_object('bid', g -> 'bid', 'n', g -> 'n') order by g ->> 'at') from jsonb_array_elements(t.v('newB')::jsonb -> 'msgs') g),
            '[{"bid": null, "n": 1}, {"bid": "bk", "n": 1}]'::jsonb, 'msgnew: never my own messages (B gets only A''s two)');
-- an outsider's phone sees nothing of cM
update devices set last_seen = null where user_id = t.id('C');
begin;
select t.login('anon');
select t.ok(not exists (select 1 from jsonb_array_elements(device_inbox(t.v('tmC'), null, array['msgnew'], now() - interval '1 hour') -> 'msgs') g
                         where g ->> 'circle' = 'حلقة المجلس'), 'msgnew: an outsider''s phone sees nothing of cM');
commit;

-- ---------- the switch ----------
begin;
select t.login('anon');
select t.throws($$select device_msgnew(t.v('tmA'), false)$$, '42501', 'msgnew: anon cannot turn a phone''s switch');
select t.login('B');
select t.is(device_msgnew(t.v('tmA'), false), false, 'msgnew: B cannot turn off A''s phone');
commit;
select t.is((select msgnew from devices where user_id = t.id('A')), true, 'msgnew: … and A''s stays on');
begin;
select t.login('A');
select t.is(device_msgnew(t.v('tmA'), false), true, 'msgnew: A turns it off on this phone');
select t.is(device_msgnew('short', false), false, 'msgnew: a bad token changes nothing');
commit;
select t.is((select msgnew from devices where user_id = t.id('A')), false, 'msgnew: … stored on the phone''s row');
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.set('offA', device_inbox(t.v('tmA'), now() - interval '1 hour', array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.is(t.v('offA')::jsonb -> 'msgs', '[]'::jsonb, 'msgnew: switched off, no message lines');
select t.is((t.v('offA')::jsonb ->> 'moff')::boolean, true, 'msgnew: … and the phone is told so');
select t.is(jsonb_array_length(t.v('offA')::jsonb -> 'events'), 20, 'msgnew: … the cheers still come');
begin;
select t.login('A');
select t.lives($$select register_device(t.v('tmA'), 'en')$$, 'msgnew: A re-registers (a language change)');
commit;
select t.is((select msgnew from devices where user_id = t.id('A')), false, 'msgnew: re-registering keeps the switch');
begin;
select t.login('A');
select t.is(device_msgnew(t.v('tmA'), true), true, 'msgnew: A turns it on again');
commit;
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.is(jsonb_array_length(device_inbox(t.v('tmA'), null, array['msgnew'], now() - interval '1 hour') -> 'msgs'), 2,
            'msgnew: on again, the lines come back');
commit;

-- the rate limit covers the new call too
begin;
select t.login('anon');
select t.set('lim', device_inbox(t.v('tmA'), null, array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.ok((t.v('lim')::jsonb ->> 'limited')::boolean and not (t.v('lim')::jsonb ? 'msgs'), 'msgnew: a second call within a minute gets nothing');

-- ---------- r50 fixes ----------
-- an answer to my message sends no words when it, or my message, is at a page or portion (the app may lock it)
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'msgs', 'mA2',
                 jsonb_build_object('by', t.v('A'), 'b', 'bk', 'ch', 'gen', 'ref', jsonb_build_object('b', 'bk', 'p', 5), 'text', 'في ص ٥', 'at', now() - interval '2 minutes'))$$,
               'msgnew: (setup) A writes at page 5');
commit;
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values
                 (t.id('cM'), 'msgs', 'mR1', jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'gen', 're', 'mA0', 'ref', jsonb_build_object('b', 'bk', 'p', 50), 'text', 'حرق ص ٥٠', 'at', now())),
                 (t.id('cM'), 'msgs', 'mR2', jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'gen', 're', 'mA0', 'ref', jsonb_build_object('b', 'bk', 'w', 'w1'), 'text', 'حرق الورد', 'at', now())),
                 (t.id('cM'), 'msgs', 'mR3', jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'w1', 're', 'mA0', 'text', 'حرق قناة الورد', 'at', now())),
                 (t.id('cM'), 'msgs', 'mR4', jsonb_build_object('by', t.v('B'), 'b', '_c', 'ch', 'gen', 're', 'mA2', 'text', 'حرق الرد', 'at', now())),
                 (t.id('cM'), 'msgs', 'mR5', jsonb_build_object('by', t.v('B'), 'b', 'bk', 'ch', 'gen', 're', 'mA1', 'ref', jsonb_build_object('b', 'bk'), 'text', 'عن الكتاب كله', 'at', now()))$$,
               'msgnew: (setup) B answers A at a page, a portion, a portion channel, under A''s page message, and about the whole book');
commit;
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.set('rep', device_inbox(t.v('tmA'), now() - interval '1 hour', array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.is((select count(*) from jsonb_array_elements(t.v('rep')::jsonb -> 'events') e where e ->> 'kind' = 'msgreply' and e ->> 'id' in ('m:mR1', 'm:mR2', 'm:mR3', 'm:mR4', 'm:mR5')),
            5::bigint, 'msgnew: every answer to mine still comes as a reply line');
select t.ok(position('حرق' in t.v('rep')) = 0, 'msgnew: no words of an answer at a page / portion / portion channel, or under my page message');
select t.ok((select bool_and(not (e ? 'text') and e ->> 'circle' = 'حلقة المجلس')
               from jsonb_array_elements(t.v('rep')::jsonb -> 'events') e where e ->> 'id' in ('m:mR1', 'm:mR2', 'm:mR3', 'm:mR4')),
            'msgnew: … those keep their line (circle, kind) with no text');
select t.is((select e ->> 'text' from jsonb_array_elements(t.v('rep')::jsonb -> 'events') e where e ->> 'id' = 'm:mR5'), 'عن الكتاب كله',
            'msgnew: an answer about the whole book keeps its words');
select t.is((select e ->> 'book' from jsonb_array_elements(t.v('rep')::jsonb -> 'events') e where e ->> 'id' = 'm:mR1'), 'الأيام',
            'msgnew: … and a locked one still names its book');

-- no cut at 8 groups: nine more books with a message each all come back
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cM'), 'books', 'bq' || i, jsonb_build_object('title', 'كتاب ' || i, 'addedBy', t.v('A')) from generate_series(1, 9) i$$,
               'msgnew: (setup) nine more books');
commit;
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cM'), 'msgs', 'mq' || i, jsonb_build_object('by', t.v('B'), 'b', 'bq' || i, 'ch', 'gen', 'ref', jsonb_build_object('b', 'bq' || i), 'text', 'x', 'at', now() - make_interval(secs => i))
                   from generate_series(1, 9) i$$, 'msgnew: (setup) a message about each');
commit;
update devices set last_seen = null where user_id = t.id('A');
begin;
select t.login('anon');
select t.set('many', device_inbox(t.v('tmA'), null, array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.is(jsonb_array_length(t.v('many')::jsonb -> 'msgs'), 11, 'msgnew: every group comes back (the book, the circle and nine more), none cut');
select t.is((select count(*) from jsonb_array_elements(t.v('many')::jsonb -> 'msgs') g where g ->> 'bid' like 'bq%'), 9::bigint,
            'msgnew: … all nine new books');
