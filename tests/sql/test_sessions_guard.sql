-- =====================================================================
-- «جلسة الكتاب» guard (supabase/migrations/20261205000000_sessions_guard.sql): col 'sessions'. A planner of the
-- book (owner, admin, the book's adder) makes, edits, cancels and deletes; the book and maker never change; every
-- member writes only their own `going` key (0 or 1). Runs after test.sql.
-- Cast: A owns cS, B (a member) added book bB, D is an admin, E is a plain member, C is an outsider.
-- =====================================================================

begin;
select t.login('A');
select t.set('cS', c.id::text) from create_circle('sessions guard') c;
commit;
select t.set('codeS', invite_code) from circles where id = t.id('cS');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeS'))$$, 'sessions: (setup) B joins cS');
select set_config('role', 'supabase_admin', true), set_config('request.jwt.claim.sub', '', true); -- as the service: a plain member no longer adds books (notes63 B1-7)
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'books', 'bB', '{"title": "كتاب ب", "addedBy": "%s"}')$$, t.v('B')),
               'sessions: (setup) B adds book bB');
commit;
begin;
select t.login('D');
select t.lives($$select join_circle(t.v('codeS'))$$, 'sessions: (setup) D joins cS');
commit;
begin;
select t.login('E');
select t.lives($$select join_circle(t.v('codeS'))$$, 'sessions: (setup) E joins cS');
commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cS'), t.id('D'), 'admin')$$, 'sessions: (setup) D becomes admin');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'books', 'bA', '{"title": "كتاب أ", "addedBy": "%s"}')$$, t.v('A')),
               'sessions: (setup) A adds book bA');
commit;

-- making one
begin;
select t.login('B');  -- the adder of bB
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's1',
                 '{"b": "bB", "start": "2026-12-10T18:00:00.000Z", "url": "https://discord.gg/abc", "w": "w3", "note": "هنتكلم عن الفصل التاني",
                   "by": "%s", "at": "2026-12-05T10:00:00Z", "status": "on", "changedAt": "2026-12-05T10:00:00Z", "going": {}}')$$, t.v('B')),
               'sessions: the book''s adder makes a session');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's2',
                 '{"b": "bA", "start": "2026-12-10T18:00:00Z", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {}}')$$, t.v('B')), '42501',
                'sessions: … but not on a book they did not add');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's2',
                 '{"b": "bB", "start": "2026-12-10T18:00:00Z", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {}}')$$, t.v('A')), '42501',
                'sessions: … nor in someone else''s name');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's2',
                 '{"b": "bB", "start": "2026-12-10T18:00:00Z", "url": "javascript:alert(1)", "by": "%s", "status": "on", "going": {}}')$$, t.v('B')), '22023',
                'sessions: only an https link');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's2',
                 '{"b": "bB", "start": "2026-12-10T18:00:00Z", "url": "http://x.org/r", "by": "%s", "status": "on", "going": {}}')$$, t.v('B')), '22023',
                'sessions: … not http');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's2',
                 '{"b": "bB", "start": "soon", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {}}')$$, t.v('B')), '22023',
                'sessions: a real start time');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's2',
                 '{"b": "bB", "start": "2026-12-10T18:00:00Z", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {"%s": 1}}')$$, t.v('B'), t.v('E')), '42501',
                'sessions: nobody answers «جاي» for someone else when making it');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's3',
                 '{"b": "bB", "start": "2026-12-11T18:00:00Z", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {"%s": 1}}')$$, t.v('B'), t.v('B')),
               'sessions: … but for themselves, yes');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's2',
                 '{"b": "gone", "start": "2026-12-10T18:00:00Z", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {}}')$$, t.v('B')), '42501',
                'sessions: not on a book that is not in the circle');
commit;
begin;
select t.login('E');  -- a plain member
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's4',
                 '{"b": "bB", "start": "2026-12-10T18:00:00Z", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {}}')$$, t.v('E')), '42501',
                'sessions: a plain member cannot make one');
commit;
begin;
select t.login('D');  -- admin
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's5',
                 '{"b": "bA", "start": "2026-12-12T18:00:00Z", "url": "https://meet.example.org/x", "by": "%s", "status": "on", "going": {}}')$$, t.v('D')),
               'sessions: an admin makes one on any book');
commit;

-- answering
begin;
select t.login('E');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"going": {"%s": 1}}')$$, t.v('E')),
               'sessions: a member says «جاي»');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"going": {"%s": 0}}')$$, t.v('E')),
               'sessions: … then «مش هقدر»');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"going": {"%s": 1}}')$$, t.v('B')), '42501',
                'sessions: … but never for someone else');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"going": {"%s": "yes"}}')$$, t.v('E')), '42501',
                'sessions: an answer is 0 or 1');
select t.throws($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"status": "cancelled"}')$$, '42501',
                'sessions: a plain member cannot cancel');
select t.throws($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"start": "2026-12-20T18:00:00Z"}')$$, '42501',
                'sessions: … nor move it');
select t.throws($$update docs set deleted = true, data = '{}' where circle_id = t.id('cS') and col = 'sessions' and id = 's1'$$, '42501',
                'sessions: … nor delete it');
select t.throws(format($$update docs set data = jsonb_set(data, '{going}', '"x"') where circle_id = t.id('cS') and col = 'sessions' and id = 's1'$$), '42501',
                'sessions: `going` stays an object');
commit;
begin;
select t.login('B');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"going": {"%s": 1}}')$$, t.v('B')),
               'sessions: the planner answers for themselves too');
select t.is((select data -> 'going' from docs where circle_id = t.id('cS') and col = 'sessions' and id = 's1'),
            format('{"%s": 0, "%s": 1}', t.v('E'), t.v('B'))::jsonb, 'sessions: both answers are kept');
commit;

-- editing and cancelling
begin;
select t.login('B');
select t.lives($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"start": "2026-12-10T19:00:00.000Z", "changedAt": "2026-12-06T09:00:00Z"}')$$,
               'sessions: the planner moves it');
select t.throws($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"url": "data:text/html,hi"}')$$, '22023',
                'sessions: … and the link stays https');
select t.throws($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"b": "bA"}')$$, '42501',
                'sessions: its book never changes');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"by": "%s"}')$$, t.v('A')), '42501',
                'sessions: … nor who made it');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"start": "2026-12-10T20:00:00Z", "going": {"%s": 1}}')$$, t.v('E')), '42501',
                'sessions: an edit cannot change someone''s answer');
commit;
begin;
select t.login('A');  -- the owner, on B's book
select t.lives($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"note": "اتغيّرت"}')$$,
               'sessions: the owner edits a session on any book');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's3', '{"status": "cancelled", "cby": "%s"}')$$, t.v('A')),
               'sessions: … and cancels one');
commit;
begin;
select t.login('C');  -- outsider
select t.is((select count(*) from docs where circle_id = t.id('cS') and col = 'sessions'), 0::bigint,
            'sessions: an outsider sees none');
commit;
begin;
select t.login('D');  -- admin
select t.lives($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cS'), 'sessions', 's3', '{}', true)
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = true$$,
               'sessions: an admin deletes one (the app''s soft delete)');
commit;
begin;
select t.login('E');
select t.throws($$update docs set deleted = false, data = '{"b": "bB", "start": "2026-12-10T18:00:00Z", "url": "https://x.org/r", "by": "x", "status": "on"}'
                  where circle_id = t.id('cS') and col = 'sessions' and id = 's3'$$, '42501',
                'sessions: a deleted one comes back only from a planner');
commit;

-- «اقترح ميعاد تاني» (20261212020000_session_alt.sql): `alt` {uid: ISO} and `altAt` {uid: ISO}, own keys only; a new
-- `alt` is in the future; a planner may take anyone's off (the app clears them when the session moves), never set them.
-- s1 is live here: on bB (B added it), going {E: 0, B: 1}.
select t.set('fut1', to_char((now() + interval '3 days') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
select t.set('fut2', to_char((now() + interval '4 days') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
select t.set('past', to_char((now() - interval '1 hour') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
select t.set('nowz', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
begin;
select t.login('E');  -- a plain member
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}, "altAt": {"%s": "%s"}}')$$, t.v('E'), t.v('fut1'), t.v('E'), t.v('nowz')),
               'sessions alt: a member suggests another time for themselves');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}, "altAt": {"%s": "%s"}}')$$, t.v('E'), t.v('fut2'), t.v('E'), t.v('nowz')),
               'sessions alt: … and a new one replaces it');
select t.is((select data -> 'alt' from docs where circle_id = t.id('cS') and col = 'sessions' and id = 's1'),
            jsonb_build_object(t.v('E'), t.v('fut2')), 'sessions alt: one suggestion per member');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}}')$$, t.v('E'), t.v('past')), '42501',
                'sessions alt: a time in the past is refused');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "soon"}}')$$, t.v('E')), '42501',
                'sessions alt: … and words that are not a time');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": 5}}')$$, t.v('E')), '42501',
                'sessions alt: … and a number');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"altAt": {"%s": "yesterday"}}')$$, t.v('E')), '42501',
                'sessions alt: `altAt` is a time too');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}}')$$, t.v('B'), t.v('fut1')), '42501',
                'sessions alt: a member never suggests for someone else');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"altAt": {"%s": "%s"}}')$$, t.v('B'), t.v('nowz')), '42501',
                'sessions alt: … nor writes their `altAt`');
select t.throws($$update docs set data = jsonb_set(data, '{alt}', '"x"') where circle_id = t.id('cS') and col = 'sessions' and id = 's1'$$, '42501',
                'sessions alt: `alt` stays a map');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}, "start": "%s"}')$$, t.v('E'), t.v('fut1'), t.v('fut1')), '42501',
                'sessions alt: a suggestion never moves the session itself');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"going": {"%s": 1}}')$$, t.v('E')),
               'sessions alt: answering still works beside suggestions');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"going": {"%s": 0}}')$$, t.v('E')),
               'sessions alt: … both ways');
commit;
begin;
select t.login('B');  -- the book's adder suggests too (their own key), and E may not touch it
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}}')$$, t.v('B'), t.v('fut1')),
               'sessions alt: (setup) B has a suggestion of their own');
commit;
begin;
select t.login('E');
select t.throws(format($$update docs set data = data #- '{alt,%s}' where circle_id = t.id('cS') and col = 'sessions' and id = 's1'$$, t.v('B')), '42501',
                'sessions alt: a member cannot take off someone else''s suggestion');
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": null}}')$$, t.v('B')), '42501',
                'sessions alt: … not with a null either');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": null}, "altAt": {"%s": null}}')$$, t.v('E'), t.v('E')),
               'sessions alt: a member takes their own off');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}, "altAt": {"%s": "%s"}}')$$, t.v('E'), t.v('fut1'), t.v('E'), t.v('nowz')),
               'sessions alt: … and suggests again');
commit;
begin;
select t.login('D');  -- an admin (a planner)
select t.throws(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}}')$$, t.v('E'), t.v('fut2')), '42501',
                'sessions alt: a planner never sets someone''s suggestion');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": null}}')$$, t.v('B')),
               'sessions alt: a planner takes one off');
commit;
begin;
select t.login('B');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"start": "%s", "changedAt": "%s", "alt": null, "altAt": null}')$$, t.v('fut1'), t.v('nowz')),
               'sessions alt: the planner moves it to the suggested time and clears every suggestion');
select t.is((select jsonb_build_array(data -> 'alt', data -> 'altAt', data -> 'start') from docs where circle_id = t.id('cS') and col = 'sessions' and id = 's1'),
            jsonb_build_array('null'::jsonb, 'null'::jsonb, to_jsonb(t.v('fut1'))), 'sessions alt: … all gone, the new time kept');
select t.is((select data -> 'going' from docs where circle_id = t.id('cS') and col = 'sessions' and id = 's1'),
            format('{"%s": 0, "%s": 1}', t.v('E'), t.v('B'))::jsonb, 'sessions alt: … and the answers stay');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cS'), 'sessions', 's6',
                 '{"b": "bB", "start": "2026-12-20T18:00:00Z", "url": "https://x.org/r", "by": "%s", "status": "on", "going": {}, "alt": {"%s": "%s"}}')$$, t.v('B'), t.v('E'), t.v('fut1')), '42501',
                'sessions alt: a new session carries nobody else''s suggestion');
commit;
begin;
select t.login('E');
select t.lives(format($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"alt": {"%s": "%s"}}')$$, t.v('E'), t.v('fut2')),
               'sessions alt: after a clear, a member suggests again');
select t.throws($$select doc_merge(t.id('cS'), 'sessions', 's1', '{"note": "من عضو"}')$$, '42501',
                'sessions alt: everything else stays a planner''s (a member cannot edit the note)');
commit;
