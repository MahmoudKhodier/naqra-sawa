-- =====================================================================
-- Mentions in «المجلس»: supabase/migrations/20261212070000_mentions.sql (notes64 M)
-- G makes circle cX; D and E join; C is outside it. (Not A, B or C: the device_inbox tests after this file count their
-- circles.) Below, D is the sender and G the one mentioned.
-- =====================================================================

select t.set('txA', repeat('a8', 32));
select t.set('txB', repeat('b8', 32));

begin;
select t.login('G');
select t.set('cX', c.id::text) from create_circle('حلقة المنشن') c;
commit;
select t.set('codeX', invite_code) from circles where id = t.id('cX');
begin;
select t.login('D');
select t.lives($$select join_circle(t.v('codeX'))$$, 'mention: (setup) D joins cX');
select t.lives($$select register_device(t.v('txB'), 'eg')$$, 'mention: (setup) D registers a phone');
select t.login('E');
select t.lives($$select join_circle(t.v('codeX'))$$, 'mention: (setup) E joins cX');
select t.login('G');
select t.lives($$select register_device(t.v('txA'), 'eg')$$, 'mention: (setup) G registers a phone');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cX'), 'books', 'bx', '{"title": "الأيام"}')$$,
               'mention: (setup) a book');
commit;

-- a message from D, as the app writes it, with the given `men`
create function t.menmsg(p_id text, p_men jsonb, p_extra jsonb default '{}') returns text language sql as $$
  select format($f$insert into docs (circle_id, col, id, data) values (t.id('cX'), 'msgs', %L, %L::jsonb)$f$, p_id,
    (jsonb_build_object('by', t.v('D'), 'b', '_c', 'ch', 'gen', 'text', '@سارة @دينا شوفوا ده', 'at', now(), 're', '', 'react', '{}'::jsonb)
     || case when p_men is null then '{}'::jsonb else jsonb_build_object('men', p_men) end || p_extra)::text);
$$;
grant execute on function t.menmsg(text, jsonb, jsonb) to public;
create function t.men1(p_who text, p_n text default 'سارة') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('u', t.v(p_who), 'n', p_n));
$$;
grant execute on function t.men1(text, text) to public;

-- ---------- what a new message may carry ----------
begin;
select t.login('D');
select t.lives(t.menmsg('ok1', t.men1('G')), 'mention: D mentions G');
select t.lives(t.menmsg('ok2', t.men1('G') || t.men1('E', 'دينا')), 'mention: … and two members at once');
select t.lives(t.menmsg('old1', null), 'mention: a message without `men` (older apps) still goes in');
select t.lives(t.menmsg('ok3', '[]'::jsonb), 'mention: an empty list is fine');
select t.throws(t.menmsg('bad1', '"x"'::jsonb), '42501', 'mention: `men` that is not a list is refused', 'mention refused%');
select t.throws(t.menmsg('bad2', jsonb_build_array(t.v('G'))), '42501', 'mention: … a bare uid instead of {u, n}', 'mention refused%');
select t.throws(t.menmsg('bad3', jsonb_build_array(jsonb_build_object('u', t.v('G')))), '42501', 'mention: … no name', 'mention refused%');
select t.throws(t.menmsg('bad4', t.men1('G', '')), '42501', 'mention: … an empty name', 'mention refused%');
select t.throws(t.menmsg('bad5', t.men1('G', repeat('س', 61))), '42501', 'mention: … a name over 60 characters', 'mention refused%');
select t.throws(t.menmsg('bad6', jsonb_build_array(jsonb_build_object('u', 'not-a-uuid', 'n', 'x'))), '42501',
                'mention: … a uid that is not a uuid', 'mention refused%');
select t.throws(t.menmsg('bad7', jsonb_build_array(jsonb_build_object('u', 7, 'n', 'x'))), '42501',
                'mention: … a uid that is not a string', 'mention refused%');
select t.throws(t.menmsg('bad8', t.men1('G') || t.men1('G')), '42501', 'mention: … the same member twice', 'mention refused%');
select t.throws(t.menmsg('bad9', (select jsonb_agg(jsonb_build_object('u', t.v('G'), 'n', 'x' || i)) from generate_series(1, 11) i)),
                '42501', 'mention: … more than 10', 'mention refused%');
select t.throws(t.menmsg('non1', t.men1('C')), '42501', 'mention: a member of no circle of mine is refused (C is outside cX)', 'mention refused%');
select t.throws(t.menmsg('self1', t.men1('D', 'سارة')), '42501', 'mention: never myself', 'mention refused%');
-- notes64 fix1: no hidden mentions (each «@n» in the words), lowercase uids only (as msg_mentions and notify compare)
select t.throws(t.menmsg('hid1', t.men1('G', 'منى')), '42501', 'mention: a name the words don''t hold as «@name» is refused', 'mention refused%');
select t.throws(t.menmsg('hid2', t.men1('G'), '{"text": "سارة من غير @"}'::jsonb), '42501', 'mention: … the name without its @ too', 'mention refused%');
-- fix2 #11: «@n» only as a word of its own (the app's rule), never inside a longer word
select t.throws(t.menmsg('tok1', t.men1('G'), '{"text": "@سارةمحمد هنا"}'::jsonb), '42501', 'mention: «@سارة» inside «@سارةمحمد» is refused', 'mention refused%');
select t.throws(t.menmsg('tok2', t.men1('G'), '{"text": "x@سارة هنا"}'::jsonb), '42501', 'mention: … glued after a letter too', 'mention refused%');
select t.lives(t.menmsg('tok3', t.men1('E', 'دينا محمد'), '{"text": "«@دينا محمد» شوفي، @سارة"}'::jsonb), 'mention: a name with a space, between punctuation, passes');
select t.lives(t.menmsg('tok4', t.men1('E', 'دينا'), '{"text": "@دينا"}'::jsonb), 'mention: … and a name that is all the words');
select t.is(t.affected($$update docs set deleted = true where circle_id = t.id('cX') and col = 'msgs' and id in ('tok3', 'tok4')$$), 2::bigint,
            'mention: (setup) those two are deleted again (the counts below are G''s)');
commit;
select t.ok(msg_men_tok('@سارة، تعالي', 'سارة') and msg_men_tok('(@سارة)', 'سارة') and msg_men_tok(E'سطر\n@سارة', 'سارة')
            and not msg_men_tok('@سارة محمد', 'سارة محمدين') and not msg_men_tok('a@سارة', 'سارة') and not msg_men_tok('@سارةx', 'سارة'),
            'mention: msg_men_tok: boundaries before and after');
-- a member whose uid has letters in it (the others' are digits only)
insert into auth.users (id, email) values ('00000000-0000-4000-8000-00000000abcd', 'hex@test');
select t.set('HX', '00000000-0000-4000-8000-00000000abcd');
begin;
select t.login('HX');
select t.lives($$select join_circle(t.v('codeX'))$$, 'mention: (setup) a member with letters in the uid joins cX');
select t.login('D');
select t.throws(t.menmsg('up1', jsonb_build_array(jsonb_build_object('u', upper(t.v('HX')), 'n', 'سارة'))), '42501',
                'mention: an uppercase uid is refused', 'mention refused%');
select t.lives(t.menmsg('up2', jsonb_build_array(jsonb_build_object('u', t.v('HX'), 'n', 'سارة'))), 'mention: … the same uid in lowercase passes');
-- (gone again: the device_inbox counts below are G's)
select t.is(t.affected($$update docs set deleted = true where circle_id = t.id('cX') and col = 'msgs' and id = 'up2'$$), 1::bigint,
            'mention: (setup) that one is deleted again');
commit;

-- ---------- never changes after ----------
begin;
select t.login('D');
select t.throws($$update docs set data = data || jsonb_build_object('men', t.men1('E', 'دينا')) where circle_id = t.id('cX') and col = 'msgs' and id = 'ok1'$$,
                '42501', 'mention: `men` can''t be changed after it went in', 'mention refused%');
select t.throws($$update docs set data = data - 'men' where circle_id = t.id('cX') and col = 'msgs' and id = 'ok1'$$,
                '42501', 'mention: … nor taken off', 'mention refused%');
select t.throws($$update docs set data = data || jsonb_build_object('men', t.men1('G')) where circle_id = t.id('cX') and col = 'msgs' and id = 'old1'$$,
                '42501', 'mention: … nor added to a message sent without it', 'mention refused%');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'ok1', '{"text": "@سارة شوفي ده بقى", "edited": "2026-12-12T10:00:00Z"}')$$,
               'mention: the author edits the words (a merge leaves `men`)');
select t.is((select data -> 'men' from docs where circle_id = t.id('cX') and col = 'msgs' and id = 'ok1'), t.men1('G'),
            'mention: … and `men` is as sent');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'old1', '{"text": "اتعدّلت"}')$$, 'mention: an old-style message is edited as before');
-- the same message written again whole (a retry) with its `men` passes
select t.lives($$insert into docs (circle_id, col, id, data) select circle_id, col, id, data from docs
                 where circle_id = t.id('cX') and col = 'msgs' and id = 'ok2'
                 on conflict (circle_id, col, id) do update set data = excluded.data$$,
               'mention: writing the same message again (a retry) passes');
commit;
begin;
select t.login('G');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'ok1', jsonb_build_object('react', jsonb_build_object('heart', jsonb_build_object(t.v('G'), true))))$$,
               'mention: a member reacts to a message with mentions');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'old1', jsonb_build_object('react', jsonb_build_object('heart', jsonb_build_object(t.v('G'), true))))$$,
               'mention: … and to an old-style one');
commit;
begin;
select t.login('D');
select t.is(t.affected($$update docs set deleted = true where circle_id = t.id('cX') and col = 'msgs' and id = 'ok3'$$), 1::bigint,
            'mention: the author still deletes a message');
commit;

-- ---------- the helper answers only a member of that circle ----------
begin;
select t.login('C');
select t.is(msg_men_ok(t.id('cX'), t.v('C'), t.men1('G'), '@سارة'), false, 'mention: msg_men_ok tells an outsider nothing (always false)');
commit;
select t.ok(not has_function_privilege('authenticated', 'public.msg_mentions(jsonb, text)', 'execute'),
            'mention: msg_mentions is the server''s own');

-- ---------- device_inbox ----------
-- D answers G's message and mentions G in the same message; D mentions G in another (tagged with the book)
begin;
select t.login('G');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cX'), 'msgs', 'mA', jsonb_build_object('by', t.v('G'), 'b', '_c', 'ch', 'gen', 'text', 'سؤال', 'at', now() - interval '5 minutes'))$$,
               'mention: (setup) G asks');
commit;
begin;
select t.login('D');
select t.lives(t.menmsg('mRe', t.men1('G'), jsonb_build_object('re', 'mA', 'text', 'إجابة @سارة')), 'mention: (setup) D answers G and mentions G');
select t.lives(t.menmsg('mBk', t.men1('G'), jsonb_build_object('b', 'bx', 'ref', jsonb_build_object('b', 'bx'), 'text', '@سارة سر')), 'mention: (setup) D mentions G about the book');
commit;

update devices set last_seen = null where user_id = t.id('G');
begin;
select t.login('anon');
select t.set('oldX', device_inbox(t.v('txA'), now() - interval '1 hour', array['msgnew'], now() - interval '1 hour')::text);
commit;
select t.ok((select bool_and(e ->> 'kind' <> 'mention') from jsonb_array_elements(t.v('oldX')::jsonb -> 'events') e),
            'mention: a phone without the `mention` flag gets no mention events');
select t.is((select count(*) from jsonb_array_elements(t.v('oldX')::jsonb -> 'events') e where e ->> 'id' = 'm:mRe'), 1::bigint,
            'mention: … and still the answer to its message');

update devices set last_seen = null where user_id = t.id('G');
begin;
select t.login('anon');
select t.set('newX', device_inbox(t.v('txA'), now() - interval '1 hour', array['msgnew', 'mention'], now() - interval '1 hour')::text);
commit;
select t.is((select count(*) from jsonb_array_elements(t.v('newX')::jsonb -> 'events') e where e ->> 'kind' = 'mention' and e ->> 'circle' = 'حلقة المنشن'),
            4::bigint, 'mention: with the flag, one mention event per message that mentions me (ok1, ok2, mRe, mBk)');
select t.is((select count(*) from jsonb_array_elements(t.v('newX')::jsonb -> 'events') e where e ->> 'id' in ('m:mRe', 'n:mRe')), 1::bigint,
            'mention: an answer to me that mentions me is one line');
select t.is((select e ->> 'kind' from jsonb_array_elements(t.v('newX')::jsonb -> 'events') e where e ->> 'id' = 'n:mRe'), 'mention',
            'mention: … the mention');
select t.is((select e ->> 'book' from jsonb_array_elements(t.v('newX')::jsonb -> 'events') e where e ->> 'id' = 'n:mBk'), 'الأيام',
            'mention: a tagged one names the book');
select t.ok((select bool_and(not (e ? 'text')) from jsonb_array_elements(t.v('newX')::jsonb -> 'events') e where e ->> 'kind' = 'mention'),
            'mention: never the words');
select t.is((select coalesce(sum((g ->> 'n')::int), 0) from jsonb_array_elements(t.v('newX')::jsonb -> 'msgs') g where g ->> 'circle' = 'حلقة المنشن'),
            1::bigint, 'mention: the folded lines leave the mentioned messages out (only the old-style one counts)');

-- with private messages (20261212064000_dm.sql): one device_inbox, D's five arguments, both kinds of lines
select t.is((select array_agg(pg_get_function_identity_arguments(p.oid)::text) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'device_inbox'),
            array['p_token text, p_since timestamp with time zone, p_caps text[], p_msince timestamp with time zone, p_dsince timestamp with time zone'],
            'mention: exactly one device_inbox, the five-argument one (p_dsince kept)');
update devices set last_seen = null where user_id = t.id('G');
begin;
select t.login('anon');
select t.set('bothX', device_inbox(t.v('txA'), now() - interval '1 hour', array['msgnew', 'dm', 'mention'], now() - interval '1 hour', now() - interval '1 hour')::text);
commit;
select t.ok(t.v('bothX')::jsonb ? 'dms', 'mention: a phone with `dm` and `mention` still gets its `dms` lines');
select t.is((select count(*) from jsonb_array_elements(t.v('bothX')::jsonb -> 'events') e where e ->> 'kind' = 'mention' and e ->> 'circle' = 'حلقة المنشن'),
            4::bigint, 'mention: … and the mention events');

-- ---------- the push: once, when a message with mentions goes in (a stand-in qs_call_notify records the calls) ----------
create table t.pushes (payload jsonb);
grant insert, select on t.pushes to public;
create function public.qs_call_notify(payload jsonb) returns void language sql security definer as $$
  insert into t.pushes values (payload);
$$;
begin;
select t.login('D');
select t.lives(t.menmsg('pu1', t.men1('G')), 'mention: (setup) D mentions G once more');
select t.lives(t.menmsg('pu2', null), 'mention: (setup) and writes one without mentions');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'pu1', '{"text": "@سارة تاني"}')$$, 'mention: (setup) D edits the first');
select t.lives($$insert into docs (circle_id, col, id, data) select circle_id, col, id, data from docs
                 where circle_id = t.id('cX') and col = 'msgs' and id = 'pu1'
                 on conflict (circle_id, col, id) do update set data = excluded.data$$, 'mention: (setup) and writes it again (a retry)');
commit;
select t.is((select count(*) from t.pushes), 1::bigint, 'mention: one push call: the new message with mentions (no edit, retry or plain message)');
select t.is((select payload from t.pushes), jsonb_build_object('type', 'mention', 'circle', t.id('cX'), 'msg', 'pu1'),
            'mention: … naming only the circle and the message (notify reads the rest)');
drop function public.qs_call_notify(jsonb);
-- a push that fails never takes the message with it
create function public.qs_call_notify(payload jsonb) returns void language plpgsql security definer as $$
begin
  raise exception 'pg_net is down';
end $$;
begin;
select t.login('D');
select t.lives(t.menmsg('pu3', t.men1('E', 'دينا')), 'mention: a failing push doesn''t stop the message');
commit;
select t.is((select count(*) from docs where circle_id = t.id('cX') and col = 'msgs' and id = 'pu3'), 1::bigint, 'mention: … it is there');
drop function public.qs_call_notify(jsonb);

-- ---------- fix2 #10: the push decision, on the server, once per message and target (mention_pushes) ----------
select t.ok(not has_table_privilege('authenticated', 'public.mention_pushes', 'select')
            and not has_table_privilege('anon', 'public.mention_pushes', 'select'), 'mention: mention_pushes is the server''s own');
select t.is((select array_agg(target::text || ':' || pushed order by msg) from public.mention_pushes where msg in ('ok1', 'pu1')),
            array[t.v('G') || ':true', t.v('G') || ':true'], 'mention: the messages above were each recorded as pushed');
create function t.menby(p_by text, p_id text, p_men jsonb, p_text text) returns text language sql as $$
  select format($f$insert into docs (circle_id, col, id, data) values (t.id('cX'), 'msgs', %L, %L::jsonb)$f$, p_id,
    jsonb_build_object('by', t.v(p_by), 'b', '_c', 'ch', 'gen', 'text', p_text, 'at', now(), 're', '', 'react', '{}'::jsonb, 'men', p_men)::text);
$$;
grant execute on function t.menby(text, text, jsonb, text) to public;
create function t.pushed(p_msg text, p_to text) returns boolean language sql stable security definer as $$
  select pushed from public.mention_pushes where circle_id = t.id('cX') and msg = p_msg and target = t.id(p_to);
$$;
grant execute on function t.pushed(text, text) to public;
-- E mentions G five times in the hour: all pushed; the sixth isn't
begin;
select t.login('E');
select t.lives(t.menby('E', 'e' || g, t.men1('G'), '@سارة رقم ' || g), 'mention: (setup) E mentions G, ' || g) from generate_series(1, 5) g;
select t.lives(t.menby('E', 'e6', t.men1('G'), '@سارة تاني'), 'mention: (setup) a sixth time');
commit;
select t.ok(t.pushed('e1', 'G') and t.pushed('e5', 'G'), 'mention: five in the hour from E to G are pushed');
select t.is(t.pushed('e6', 'G'), false, 'mention: the sixth isn''t (5 an hour from one sender to one target)');
-- deleting one doesn't give a push back; a reaction or an edit doesn't count as one
begin;
select t.login('E');
select t.is(t.affected($$update docs set deleted = true where circle_id = t.id('cX') and col = 'msgs' and id = 'e1'$$), 1::bigint, 'mention: (setup) E deletes the first');
select t.lives(t.menby('E', 'e7', t.men1('G'), '@سارة بعد المسح'), 'mention: (setup) and mentions G again');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'e2', '{"text": "من غير منشن خلاص"}')$$, 'mention: (setup) E edits «@سارة» out of e2');
select t.login('G');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'e3', jsonb_build_object('react', jsonb_build_object('heart', jsonb_build_object(t.v('G'), true))))$$,
               'mention: (setup) G reacts to e3');
commit;
select t.is(t.pushed('e7', 'G'), false, 'mention: a delete doesn''t reset the count');
select t.is((select count(*) from public.mention_pushes where sender = t.id('E') and target = t.id('G')), 7::bigint,
            'mention: an edit or a reaction adds no decision (7 rows for 7 messages)');
select t.is((select count(*) from public.mention_pushes where sender = t.id('E') and target = t.id('G') and pushed), 5::bigint,
            'mention: … and changes none');
-- G blocked HX in «خاص»: HX's mention is recorded unpushed (no web push, no Android line)
with th as (insert into public.dm_threads (user_a, user_b) values (least(t.id('HX'), t.id('G')), greatest(t.id('HX'), t.id('G'))) returning id)
insert into public.dm_state (user_id, thread_id, blocked) select t.id('G'), id, true from th;
create table t.pushes2 (payload jsonb);
grant insert, select on t.pushes2 to public;
create function public.qs_call_notify(payload jsonb) returns void language sql security definer as $$
  insert into t.pushes2 values (payload);
$$;
begin;
select t.login('HX');
select t.lives(t.menby('HX', 'hb1', t.men1('G'), '@سارة إنتي فين'), 'mention: (setup) HX, whom G blocked, mentions G');
select t.lives(t.menby('HX', 'hb2', t.men1('E', 'دينا'), '@دينا إنتي فين'), 'mention: (setup) and E, who didn''t');
commit;
select t.is(t.pushed('hb1', 'G'), false, 'mention: someone who blocked the sender isn''t pushed');
select t.is(t.pushed('hb2', 'E'), true, 'mention: … someone who didn''t is');
select t.is((select count(*) from t.pushes2 where payload ->> 'msg' = 'hb1'), 0::bigint, 'mention: no push call when nobody is to be pushed');
select t.is((select count(*) from t.pushes2 where payload ->> 'msg' in ('e6', 'e7', 'hb2')), 1::bigint, 'mention: … one when someone is (hb2)');
drop function public.qs_call_notify(jsonb);
-- Android obeys the same decisions, and a mention edited out drops its line
update devices set last_seen = null where user_id = t.id('G');
begin;
select t.login('anon');
select t.set('pushX', device_inbox(t.v('txA'), now() - interval '1 hour', array['msgnew', 'mention'], now() - interval '1 hour')::text);
commit;
select t.is((select array_agg(e ->> 'id' order by e ->> 'id') from jsonb_array_elements(t.v('pushX')::jsonb -> 'events') e
              where e ->> 'kind' = 'mention' and e ->> 'id' ~ '^n:(e|hb)'),
            array['n:e3', 'n:e4', 'n:e5'],
            'mention: Android: E''s pushed ones still mentioning G (not the deleted e1, the edited e2, the capped e6/e7, the blocked hb1)');

-- ---------- fix3 #2: a message that isn't a mention event keeps its ordinary Android line ----------
-- E is capped toward G (5 pushed this hour), HX is blocked by G, and D edits «@سارة» out of its answer mRe
create function t.menre(p_by text, p_id text, p_men jsonb, p_text text) returns text language sql as $$
  select format($f$insert into docs (circle_id, col, id, data) values (t.id('cX'), 'msgs', %L, %L::jsonb)$f$, p_id,
    jsonb_build_object('by', t.v(p_by), 'b', '_c', 'ch', 'gen', 'text', p_text, 'at', now(), 're', 'mA', 'react', '{}'::jsonb, 'men', p_men)::text);
$$;
grant execute on function t.menre(text, text, jsonb, text) to public;
begin;
select t.login('E');
select t.lives(t.menre('E', 'e8', t.men1('G'), '@سارة ردي عليا'), 'mention: (setup) E, capped, answers G''s message and mentions G');
select t.login('HX');
select t.lives(t.menre('HX', 'hb3', t.men1('G'), '@سارة دي إجابتي'), 'mention: (setup) HX, blocked by G, answers G''s message and mentions G');
select t.login('D');
select t.lives($$select doc_merge(t.id('cX'), 'msgs', 'mRe', '{"text": "إجابة من غير منشن"}')$$, 'mention: (setup) D edits «@سارة» out of its answer mRe');
commit;
select t.is(t.pushed('e8', 'G'), false, 'mention: (setup) e8 isn''t pushed (capped)');
update devices set last_seen = null where user_id = t.id('G');
begin;
select t.login('anon');
select t.set('fbX', device_inbox(t.v('txA'), now() - interval '1 hour', array['msgnew', 'mention'], now() - interval '1 hour')::text);
commit;
select t.is((select array_agg(e ->> 'id' order by e ->> 'id') from jsonb_array_elements(t.v('fbX')::jsonb -> 'events') e
              where e ->> 'id' in ('m:e8', 'n:e8', 'm:hb3', 'n:hb3', 'm:mRe', 'n:mRe')),
            array['m:e8', 'm:hb3', 'm:mRe'],
            'mention: Android: a capped, a blocked and an edited-out mention that answer me keep their reply line (no mention line)');
-- the folded «رسايل جديدة» count: old1, pu2, pu3, hb2 as before, and now e2 (edited out), e6, e7 (capped), hb1 (blocked)
select t.is((select coalesce(sum((g ->> 'n')::int), 0) from jsonb_array_elements(t.v('fbX')::jsonb -> 'msgs') g where g ->> 'circle' = 'حلقة المنشن'),
            8::bigint, 'mention: Android: a capped, a blocked or an edited-out mention is counted in the folded lines again');

-- ---------- fix3 #3: one mention rule on the server, the app's (longest name at each «@»; same names all count) ----------
select t.is(msg_men_hits('@سارة محمد هنا', jsonb_build_array(jsonb_build_object('u', 'g', 'n', 'سارة'), jsonb_build_object('u', 'e', 'n', 'سارة محمد'))),
            array['e'], 'mention: msg_men_hits: the longest name takes the «@» (never the short one under it)');
select t.is(msg_men_hits('@سارة و @سارة محمد', jsonb_build_array(jsonb_build_object('u', 'g', 'n', 'سارة'), jsonb_build_object('u', 'e', 'n', 'سارة محمد'))),
            array['g', 'e'], 'mention: … each «@» once, in the order of the words');
select t.is(msg_men_hits('@سارة شوفي', jsonb_build_array(jsonb_build_object('u', 'g', 'n', 'سارة'), jsonb_build_object('u', 'e', 'n', 'سارة'))),
            array['g', 'e'], 'mention: … two entries with the same name both count at it');
select t.is(msg_men_hits('x@سارة @سارةx', t.men1('G')), '{}'::text[], 'mention: … glued names claim nothing');
begin;
select t.login('D');
select t.throws(t.menmsg('lm1', t.men1('G') || t.men1('E', 'سارة محمد'), '{"text": "@سارة محمد شوفي"}'::jsonb), '42501',
                'mention: a short name only inside a longer one''s «@» is refused (a modified client)', 'mention refused%');
select t.lives(t.menmsg('lm2', t.men1('G') || t.men1('E', 'سارة محمد'), '{"text": "@سارة محمد و @سارة"}'::jsonb),
               'mention: … both, each at an «@» of its own, pass');
select t.lives(t.menmsg('lm3', t.men1('G') || t.men1('E'), '{"text": "@سارة و @سارة"}'::jsonb),
               'mention: two members with the same name, both picked, pass');
select t.lives(t.menmsg('lm4', t.men1('G') || t.men1('E'), '{"text": "@سارة بس"}'::jsonb),
               'mention: … one «@» of that name names both');
commit;
select t.ok(msg_mentions_tok((select data from docs where circle_id = t.id('cX') and col = 'msgs' and id = 'lm3'), t.v('G'))
            and msg_mentions_tok((select data from docs where circle_id = t.id('cX') and col = 'msgs' and id = 'lm3'), t.v('E')),
            'mention: Android''s test says both are mentioned');
select t.ok(not msg_mentions_tok(jsonb_build_object('text', '@سارة محمد', 'men', t.men1('G') || t.men1('E', 'سارة محمد')), t.v('G'))
            and msg_mentions_tok(jsonb_build_object('text', '@سارة محمد', 'men', t.men1('G') || t.men1('E', 'سارة محمد')), t.v('E')),
            'mention: … and an edit that leaves only the longer name mentions only its member');
