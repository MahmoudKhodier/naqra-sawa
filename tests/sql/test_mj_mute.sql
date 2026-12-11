-- =====================================================================
-- «اسكت رسايل الكتاب ده»: supabase/migrations/20261212040000_mj_mute.sql (notes63 B5-1)
-- device_inbox's «المجلس» lines leave out a book that is quiet for the phone's owner: their own switch in their
-- private doc (`mjMute = {<book>: 1 | 0}`), else quiet when they don't read the book (G.reads).
-- Runs after test.sql (users, schema t). Cast: MG («G») makes circle cQ, MH («H») joins and writes; G's phone asks.
-- =====================================================================

\set MG '00000000-0000-4000-8000-0000000b5001'
\set MH '00000000-0000-4000-8000-0000000b5002'
insert into auth.users (id, email) values (:'MG', 'b5mg@test'), (:'MH', 'b5mh@test');
select t.set('MG', :'MG');
select t.set('MH', :'MH');
select t.set('tqG', repeat('e8', 32));

begin;
select t.login('MG');
select t.set('cQ', c.id::text) from create_circle('حلقة الكتم') c;
commit;
select t.set('codeQ', invite_code) from circles where id = t.id('cQ');
begin;
select t.login('MH');
select t.lives($$select join_circle(t.v('codeQ'))$$, 'mj_mute: (setup) H joins cQ');
select t.login('MG');
select t.lives($$select register_device(t.v('tqG'), 'eg')$$, 'mj_mute: (setup) G registers a phone');
commit;

-- ---------- structure ----------
select t.ok(not has_function_privilege('anon', 'public.mj_quiet(uuid, text, text)', 'execute')
            and not has_function_privilege('authenticated', 'public.mj_quiet(uuid, text, text)', 'execute'),
            'mj_mute: nobody calls mj_quiet directly (it reads private docs)');
select t.ok(not has_function_privilege('authenticated', 'public.mj_reads(uuid, text, text)', 'execute'),
            'mj_mute: nor mj_reads');
select t.ok(has_function_privilege('anon', 'public.device_inbox(text, timestamptz, text[], timestamptz)', 'execute'),
            'mj_mute: the closed app (anon key) still asks for its inbox');

-- ---------- books ----------
-- bR: G added it (G reads it). bN: H added it after 2026-12-01 (G doesn't read it). bOld: an older book H added,
-- G read a page of it (G reads it). bOld2: an older book H added, G never opened (G doesn't). bOut: G added it but
-- said «مش دلوقتي» (in: 0). bIn: H added it, G joined («اقرا معاهم», in = a time).
begin;
select t.login('MG');
select t.lives($$insert into docs (circle_id, col, id, data) values
                 (t.id('cQ'), 'books', 'bR', jsonb_build_object('title', 'كتابي', 'addedBy', t.v('MG'), 'addedAt', '2026-12-05T10:00:00Z')),
                 (t.id('cQ'), 'books', 'bOut', jsonb_build_object('title', 'سبته', 'addedBy', t.v('MG'), 'addedAt', '2026-12-05T10:00:00Z'))$$,
               'mj_mute: (setup) G adds two books');
commit;
begin;
select set_config('role', 'supabase_admin', true), set_config('request.jwt.claim.sub', '', true); -- as the service: a plain member no longer adds books (notes63 B1-7)
select t.lives($$insert into docs (circle_id, col, id, data) values
                 (t.id('cQ'), 'books', 'bN', jsonb_build_object('title', 'جديد', 'addedBy', t.v('MH'), 'addedAt', '2026-12-06T10:00:00Z')),
                 (t.id('cQ'), 'books', 'bOld', jsonb_build_object('title', 'قديم', 'addedBy', t.v('MH'), 'addedAt', '2026-11-01T10:00:00Z')),
                 (t.id('cQ'), 'books', 'bOld2', jsonb_build_object('title', 'قديم ٢', 'addedBy', t.v('MH'), 'addedAt', '2026-11-01T10:00:00Z')),
                 (t.id('cQ'), 'books', 'bIn', jsonb_build_object('title', 'انضميت', 'addedBy', t.v('MH'), 'addedAt', '2026-12-06T10:00:00Z'))$$,
               'mj_mute: (setup) H adds four books');
commit;
begin;
select t.login('MG');
select t.lives($$insert into docs (circle_id, col, id, data) values
                 (t.id('cQ'), 'prog', 'bOld~' || t.v('MG'), jsonb_build_object('u', t.v('MG'), 'seen', jsonb_build_array(1))),
                 (t.id('cQ'), 'prog', 'bOut~' || t.v('MG'), jsonb_build_object('u', t.v('MG'), 'in', 0)),
                 (t.id('cQ'), 'prog', 'bIn~' || t.v('MG'), jsonb_build_object('u', t.v('MG'), 'in', '2026-12-07T10:00:00Z'))$$,
               'mj_mute: (setup) G''s own choices: read a page of bOld, out of bOut, joined bIn');
select t.lives($$insert into docs (circle_id, col, id, data) values
                 (t.id('cQ'), 'msgs', 'qG1', jsonb_build_object('by', t.v('MG'), 'b', 'bN', 'ch', 'gen', 'ref', jsonb_build_object('b', 'bN'), 'text', 'سؤال', 'at', now() - interval '50 minutes'))$$,
               'mj_mute: (setup) G writes about bN');
commit;
-- H writes one message about each book, one to the whole circle, and an answer to G's message (about bN)
begin;
select t.login('MH');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'msgs', 'qH' || b, jsonb_build_object('by', t.v('MH'), 'b', b, 'ch', 'gen', 'ref', jsonb_build_object('b', b), 'text', 'x', 'at', now() - interval '20 minutes')
                   from unnest(array['bR', 'bN', 'bOld', 'bOld2', 'bOut', 'bIn']) b$$,
               'mj_mute: (setup) H writes about each book');
select t.lives($$insert into docs (circle_id, col, id, data) values
                 (t.id('cQ'), 'msgs', 'qHc', jsonb_build_object('by', t.v('MH'), 'b', '_c', 'ch', 'gen', 'text', 'للحلقة', 'at', now() - interval '15 minutes')),
                 (t.id('cQ'), 'msgs', 'qHr', jsonb_build_object('by', t.v('MH'), 'b', 'bN', 'ch', 'gen', 're', 'qG1', 'ref', jsonb_build_object('b', 'bN'), 'text', 'الإجابة', 'at', now() - interval '10 minutes'))$$,
               'mj_mute: (setup) H writes to the circle and answers G');
-- H can't write G's switch: G's private doc is G's alone
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'data/users/' || t.v('MG'), 'priv', '{"mjMute": {"bR": 1}}')$$, '42501',
                'mj_mute: another member cannot write my switch');
commit;

-- what G's phone gets: [bid or 'circle', …] in the circle cQ
create or replace function t.mjq_lines() returns text[] language plpgsql as $$
declare j jsonb;
begin
  update public.devices set last_seen = null where user_id = t.id('MG');
  perform t.login('anon');
  j := public.device_inbox(t.v('tqG'), now() - interval '1 hour', array['msgnew'], now() - interval '1 hour');
  perform t.set('mjq_last', j::text);
  return (select array_agg(coalesce(g ->> 'bid', 'circle') order by coalesce(g ->> 'bid', 'circle'))
            from jsonb_array_elements(j -> 'msgs') g where g ->> 'circle' = 'حلقة الكتم');
end $$;

-- ---------- the default: books I don't read are quiet ----------
begin;
select t.is(t.mjq_lines(), array['bIn', 'bOld', 'bR', 'circle'],
            'mj_mute: by default only the books I read (added, joined, read in before) and the circle''s line');
commit;
select t.ok(exists (select 1 from jsonb_array_elements(t.v('mjq_last')::jsonb -> 'events') e where e ->> 'id' = 'm:qHr' and e ->> 'kind' = 'msgreply'),
            'mj_mute: an answer to my message about a quiet book still comes (a reply line)');

-- an older APK's call (no flag): nothing new, as before
update devices set last_seen = null where user_id = t.id('MG');
begin;
select t.login('anon');
select t.ok(not (device_inbox(t.v('tqG'), now() - interval '1 hour') ? 'msgs'), 'mj_mute: an older APK still gets no message lines');
commit;

-- ---------- my own switch ----------
-- mute bR (a book I read) and turn bN (a book I don't read) on
begin;
select t.login('MG');
select t.lives($$select 1 from my_doc_merge(t.id('cQ'), 'data/users/' || t.v('MG'), 'priv', '{"mjMute": {"bR": 1, "bN": 0}}'::jsonb, null, null)$$,
               'mj_mute: G mutes bR and turns bN on (in G''s private doc)');
commit;
begin;
select t.is(t.mjq_lines(), array['bIn', 'bN', 'bOld', 'circle'], 'mj_mute: bR is quiet now, bN comes');
commit;
-- true / false read as 1 / 0; anything else is the default
begin;
select t.login('MG');
select t.lives($$select 1 from my_doc_merge(t.id('cQ'), 'data/users/' || t.v('MG'), 'priv', '{"mjMute": {"bR": false, "bIn": true, "bOld": "x"}}'::jsonb, null, null)$$,
               'mj_mute: (setup) other shapes of the switch');
commit;
begin;
select t.is(t.mjq_lines(), array['bN', 'bOld', 'bR', 'circle'], 'mj_mute: false = on, true = muted, an odd value = the default');
commit;
-- the switch taken off: the default again
begin;
select t.login('MG');
select t.lives($$select 1 from my_doc_merge(t.id('cQ'), 'data/users/' || t.v('MG'), 'priv', '{}'::jsonb, '[["mjMute"]]'::jsonb, null)$$,
               'mj_mute: (setup) G drops the switch');
commit;
begin;
select t.is(t.mjq_lines(), array['bIn', 'bOld', 'bR', 'circle'], 'mj_mute: back to the default');
commit;
-- the phone's own «إشعار برسايل المجلس» switch still wins
update devices set msgnew = false where user_id = t.id('MG');
begin;
select t.is(t.mjq_lines(), null::text[], 'mj_mute: the phone switched off gets no lines at all');
commit;
select t.is((t.v('mjq_last')::jsonb ->> 'moff')::boolean, true, 'mj_mute: … and is told so');
update devices set msgnew = true where user_id = t.id('MG');

-- ---------- clean up: G's phone stops asking ----------
begin;
select t.login('MG');
select t.lives($$select unregister_device(t.v('tqG'))$$, 'mj_mute: (cleanup) G''s phone unregistered');
commit;
drop function t.mjq_lines();
