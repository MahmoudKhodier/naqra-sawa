-- =====================================================================
-- Private messages (notes64 D): supabase/migrations/20261212064000_dm.sql
-- Its own made-up people, so no other test's circles mix in:
--   MO owns circle cDM (and is its owner), MA is an admin there, MB and MC are members, MX is in no circle with them.
--   MB and MC also share circle cD2 (no dmOff) only where a step says so.
-- =====================================================================

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000d0', 'mo@test'), ('00000000-0000-4000-8000-0000000000d1', 'ma@test'),
  ('00000000-0000-4000-8000-0000000000d2', 'mb@test'), ('00000000-0000-4000-8000-0000000000d3', 'mc@test'),
  ('00000000-0000-4000-8000-0000000000d4', 'mx@test');
select t.set('MO', '00000000-0000-4000-8000-0000000000d0'), t.set('MA', '00000000-0000-4000-8000-0000000000d1'),
       t.set('MB', '00000000-0000-4000-8000-0000000000d2'), t.set('MC', '00000000-0000-4000-8000-0000000000d3'),
       t.set('MX', '00000000-0000-4000-8000-0000000000d4');
select t.set('tkC', repeat('d3', 32));

begin;
select t.login('MO');
select t.set('cDM', c.id::text) from create_circle('حلقة الخاص') c;
commit;
select t.set('codeDM', invite_code) from circles where id = t.id('cDM');
begin;
select t.login('MA');
select t.lives($$select join_circle(t.v('codeDM'))$$, 'dm: (setup) MA joins');
select t.login('MB');
select t.lives($$select join_circle(t.v('codeDM'))$$, 'dm: (setup) MB joins');
select t.lives($$insert into profiles (data) values ('{"nick": "سارة"}') on conflict (user_id) do nothing$$, 'dm: (setup) MB has a nick');
select t.login('MC');
select t.lives($$select join_circle(t.v('codeDM'))$$, 'dm: (setup) MC joins');
select t.lives($$insert into profiles (data) values ('{"nick": "علي"}') on conflict (user_id) do nothing$$, 'dm: (setup) MC has a profile');
select t.lives($$select register_device(t.v('tkC'), 'eg')$$, 'dm: (setup) MC registers a phone');
select t.login('MO');
select t.lives($$select set_member_role(t.id('cDM'), t.id('MA'), 'admin')$$, 'dm: (setup) MA becomes admin');
commit;

-- ---------- structure ----------
select t.ok((select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname in ('dm_threads', 'dm_messages', 'dm_state')), 'dm: RLS on all three tables');
select t.is((select count(*) from pg_publication_tables where pubname = 'supabase_realtime'
              and tablename in ('dm_threads', 'dm_messages', 'dm_state')), 3::bigint, 'dm: the three tables are in the realtime publication');
select t.ok(not has_function_privilege('anon', 'public.dm_send(uuid, text, uuid, uuid)', 'execute'), 'dm: signed out, no sending');
select t.ok(not has_function_privilege('authenticated', 'public.dm_why(uuid, uuid)', 'execute'), 'dm: dm_why is not callable');
select t.ok(not has_table_privilege('authenticated', 'public.dm_messages', 'insert'), 'dm: no direct insert');
select t.ok(not has_table_privilege('authenticated', 'public.dm_messages', 'update'), 'dm: no direct update');
select t.ok(not has_table_privilege('authenticated', 'public.dm_state', 'update'), 'dm: no direct write of the state');

-- ---------- a thread between MB and MC ----------
begin;
select t.login('MB');
select t.set('tBC', (dm_open(t.id('MC')) ->> 'id'));
select t.ok(t.v('tBC') is not null, 'dm: MB opens a thread with MC');
select t.is((dm_open(t.id('MC')) ->> 'id'), t.v('tBC'), 'dm: … opening again gives the same thread');
select t.set('m1', (dm_send(t.id('tBC'), 'إزيك؟') ->> 'id'));
select t.is((select sender from dm_messages where id = t.id('m1')), t.id('MB'), 'dm: the server writes the sender');
select t.set('m1b', (dm_send(t.id('tBC'), 'سؤال صغير', null, '00000000-0000-4000-8000-0000000000e1') ->> 'id'));
select t.is((dm_send(t.id('tBC'), 'سؤال صغير', null, '00000000-0000-4000-8000-0000000000e1') ->> 'id'), t.v('m1b'),
            'dm: a retry with the same id gives the same message (no double)');
select t.is((select count(*) from dm_messages where thread_id = t.id('tBC')), 2::bigint, 'dm: MB reads the two');
select t.throws($$select dm_send(t.id('tBC'), '')$$, '22023', 'dm: an empty message is refused', 'dm body');
select t.throws($$select dm_send(t.id('tBC'), repeat('ا', 2001))$$, '22023', 'dm: over 2000 characters is refused', 'dm body');
select t.lives($$select dm_send(t.id('tBC'), repeat('ا', 2000))$$, 'dm: 2000 characters pass');
-- notes64 fix1: the cap is on the raw text (padding counts), and blanks alone are no message
select t.throws($$select dm_send(t.id('tBC'), 'x' || repeat(' ', 2500))$$, '22023', 'dm: one letter padded past 2000 is refused', 'dm body');
select t.throws($$select dm_send(t.id('tBC'), 'x' || repeat(E'\n', 2000))$$, '22023', 'dm: … padded with new lines too', 'dm body');
select t.throws($$select dm_send(t.id('tBC'), E' \n\t\n ')$$, '22023', 'dm: blanks and new lines only are refused', 'dm body');
commit;
select t.throws($$insert into public.dm_messages (thread_id, sender, body) values (t.id('tBC'), t.id('MB'), 'x' || repeat(' ', 2500))$$,
                '23514', 'dm: the table''s own check refuses a padded body, whoever writes', '%dm_messages_body%');
begin;
select t.login('MC');
select t.is((dm_open(t.id('MB')) ->> 'id'), t.v('tBC'), 'dm: MC opening it finds the same thread');
select t.is((select count(*) from dm_messages where thread_id = t.id('tBC')), 3::bigint, 'dm: MC reads them');
select t.is((select (j ->> 'unread')::int from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tBC')), 3, 'dm: MC has 3 unread');
select t.is((select j ->> 'nick' from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tBC')), 'سارة', 'dm: dm_list names the other person');
select t.set('m2', (dm_send(t.id('tBC'), 'تمام', t.id('m1')) ->> 'id'));
select t.is((select re from dm_messages where id = t.id('m2')), t.id('m1'), 'dm: a reply keeps its quote');
commit;

-- ---------- nobody else ----------
begin;
select t.login('MO');
select t.is((select count(*) from dm_messages where thread_id = t.id('tBC')), 0::bigint, 'dm: the circle''s owner reads none');
select t.is((select count(*) from dm_threads where id = t.id('tBC')), 0::bigint, 'dm: … nor the thread');
select t.is(jsonb_array_length(dm_list()), 0, 'dm: … and has no threads');
select t.throws($$select dm_send(t.id('tBC'), 'أنا هنا')$$, '42501', 'dm: the owner can''t send into it', 'dm not found');
select t.throws($$select dm_mark(t.id('tBC'), 1)$$, '42501', 'dm: … nor mark it', 'dm not found');
select t.login('MA');
select t.is((select count(*) from dm_messages where thread_id = t.id('tBC')), 0::bigint, 'dm: an admin reads none');
select t.throws($$select dm_send(t.id('tBC'), 'أنا هنا')$$, '42501', 'dm: an admin (a third member) can''t send into it', 'dm not found');
select t.throws($$select dm_delete(t.id('m1'))$$, '42501', 'dm: … nor delete in it', 'dm not found');
select t.login('MX');
select t.is((select count(*) from dm_messages), 0::bigint, 'dm: an outsider reads none');
select t.login('anon');
select t.throws($$select count(*) from dm_messages$$, '42501', 'dm: signed out reads nothing');
commit;

-- ---------- no forging, no rewriting ----------
begin;
select t.login('MB');
select t.throws($$insert into dm_messages (thread_id, sender, body) values (t.id('tBC'), t.id('MC'), 'مزوّرة')$$, '42501',
                'dm: a direct insert (as MC) is refused');
select t.throws($$update dm_messages set body = 'غيرتها' where id = t.id('m1')$$, '42501', 'dm: a direct update of the body is refused');
select t.throws($$update dm_messages set sender = t.id('MC') where id = t.id('m1')$$, '42501', 'dm: … and of the sender');
select t.throws($$delete from dm_messages where id = t.id('m1')$$, '42501', 'dm: … and a direct delete');
select t.throws($$select dm_delete(t.id('m2'))$$, '42501', 'dm: MB can''t delete MC''s message', 'dm not found');
commit;
-- even past the grants (a definer function, the database's owner), only the delete passes
select t.throws($$update public.dm_messages set body = 'غيرتها' where id = t.id('m1')$$, '42501', 'dm: the body never changes, whoever writes',
                'dm messages never change');
select t.throws($$update public.dm_messages set sender = t.id('MC'), deleted = true where id = t.id('m1')$$, '42501',
                'dm: … nor the sender (not even with a delete)', 'dm messages never change');

-- ---------- delete ----------
begin;
select t.login('MB');
select t.is((dm_delete(t.id('m1')) ->> 'deleted')::boolean, true, 'dm: MB deletes their message');
commit;
select t.is((select body from dm_messages where id = t.id('m1')), '', 'dm: … its body is blanked on the server');
begin;
select t.login('MC');
select t.is((select deleted from dm_messages where id = t.id('m1')), true, 'dm: MC sees the tombstone');
commit;
select t.throws($$update public.dm_messages set deleted = false where id = t.id('m1')$$, '42501', 'dm: a delete can''t be undone',
                'dm message deleted');
select t.throws($$update public.dm_messages set body = 'رجعت' where id = t.id('m1')$$, '42501', 'dm: … nor its body put back',
                'dm message deleted');

-- ---------- read marks ----------
begin;
select t.login('MC');
select t.lives($$select dm_mark(t.id('tBC'), 999999)$$, 'dm: MC marks it read (past its end)');
select t.is((select seen_seq from dm_state where thread_id = t.id('tBC')),
            (select max(seq) from dm_messages where thread_id = t.id('tBC')), 'dm: … clamped to its last message');
select t.lives($$select dm_mark(t.id('tBC'), 1)$$, 'dm: an older mark');
select t.is((select seen_seq from dm_state where thread_id = t.id('tBC')),
            (select max(seq) from dm_messages where thread_id = t.id('tBC')), 'dm: … never moves it back');
select t.is((select (j ->> 'unread')::int from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tBC')), 0, 'dm: nothing unread now');
commit;

-- ---------- block ----------
begin;
select t.login('MC');
select t.lives($$select dm_mark(t.id('tBC'), null, null, true)$$, 'dm: MC blocks MB');
select t.login('MB');
select t.is((select count(*) from dm_state where user_id = t.id('MC')), 0::bigint, 'dm: MB can''t read MC''s block');
select t.throws($$select dm_send(t.id('tBC'), 'إنت فين؟')$$, '42501', 'dm: MB''s message is refused, neutrally', 'dm refused');
select t.is(dm_can(t.id('MC')) ->> 'ok', 'true', 'dm: dm_can never tells MB about the block');
select t.is((select j ->> 'why' from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tBC')), null, 'dm: … nor does dm_list');
select t.login('MC');
select t.throws($$select dm_send(t.id('tBC'), 'سلام')$$, '42501', 'dm: MC can''t send while blocking MB', 'dm iblocked');
select t.lives($$select dm_mark(t.id('tBC'), null, null, false)$$, 'dm: MC unblocks');
select t.login('MB');
select t.lives($$select dm_send(t.id('tBC'), 'رجعت')$$, 'dm: MB sends again');
commit;

-- ---------- mute (only the receiver's own; the server keeps it from the other) ----------
begin;
select t.login('MC');
select t.lives($$select dm_mark(t.id('tBC'), null, true)$$, 'dm: MC mutes MB');
select t.is((select muted from dm_state where thread_id = t.id('tBC')), true, 'dm: … kept');
select t.login('MB');
select t.is((select count(*) from dm_state where thread_id = t.id('tBC') and muted), 0::bigint, 'dm: MB can''t see the mute');
select t.login('MC');
select t.lives($$select dm_mark(t.id('tBC'), null, false)$$, 'dm: MC unmutes');
commit;

-- ---------- my own switch ----------
begin;
select t.login('MC');
select t.lives($$select profile_merge('{"dmOff": true}'::jsonb, '[]'::jsonb, '{}'::jsonb)$$, 'dm: MC turns private messages off');
select t.throws($$select dm_send(t.id('tBC'), 'سلام')$$, '42501', 'dm: MC can''t send while off', 'dm mineoff');
select t.login('MB');
select t.throws($$select dm_send(t.id('tBC'), 'سلام')$$, '42501', 'dm: nobody can send to MC', 'dm off');
select t.is(dm_can(t.id('MC')) ->> 'why', 'off', 'dm: dm_can says MC turned them off');
select t.login('MA');
select t.throws($$select dm_open(t.id('MC'))$$, '42501', 'dm: … nor start a thread with MC', 'dm off');
select t.login('MC');
select t.lives($$select profile_merge('{"dmOff": false}'::jsonb, '[]'::jsonb, '{}'::jsonb)$$, 'dm: MC turns them on again');
commit;

-- ---------- the circle's switch ----------
begin;
select t.login('MB');
select t.throws($$select circle_settings_merge(t.id('cDM'), '{"dmOff": true}'::jsonb)$$, '42501', 'dm: a member can''t turn the circle''s off');
select t.login('MO');
select t.lives($$select circle_settings_merge(t.id('cDM'), '{"dmOff": true}'::jsonb)$$, 'dm: the owner turns them off for the circle');
select t.login('MB');
select t.throws($$select dm_send(t.id('tBC'), 'سلام')$$, '42501', 'dm: no sending in a circle with them off', 'dm closed');
select t.throws($$select dm_open(t.id('MA'))$$, '42501', 'dm: … nor a new thread', 'dm closed');
select t.is((select count(*) from dm_messages where thread_id = t.id('tBC')), 5::bigint, 'dm: the history still reads');
commit;
-- another circle MB and MC share, without the switch: sending works there
begin;
select t.login('MB');
select t.set('cD2', c.id::text) from create_circle('حلقة تانية') c;
commit;
select t.set('codeD2', invite_code) from circles where id = t.id('cD2');
begin;
select t.login('MC');
select t.lives($$select join_circle(t.v('codeD2'))$$, 'dm: (setup) MC joins MB''s other circle');
select t.lives($$select dm_send(t.id('tBC'), 'من الحلقة التانية')$$, 'dm: one shared circle without the switch is enough');
select t.lives($$select leave_circle(t.id('cD2'))$$, 'dm: (setup) MC leaves it again');
select t.login('MO');
select t.lives($$select circle_settings_merge(t.id('cDM'), '{}'::jsonb, '[["dmOff"]]'::jsonb)$$, 'dm: the owner turns them on again');
commit;

-- ---------- an outsider ----------
begin;
select t.login('MX');
select t.throws($$select dm_open(t.id('MB'))$$, '42501', 'dm: no thread with someone in no circle with me', 'dm apart');
select t.is(dm_can(t.id('MB')) ->> 'why', 'apart', 'dm: dm_can says so');
select t.throws($$select dm_open(t.id('MX'))$$, '22023', 'dm: no thread with myself', 'dm self');
commit;

-- ---------- notes64 fix1: a thread opened with nothing sent shows only to whoever opened it ----------
-- (MO opens a thread with MB; MB writes the first message. MO sends nothing here: the rate check in run.sh counts MO's
-- minute; MA's is counted by the rate step below.)
begin;
select t.login('MO');
select t.set('tOA', (dm_open(t.id('MB')) ->> 'id'));
select t.ok(exists (select 1 from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tOA')), 'dm: the opener sees the empty thread');
select t.login('MB');
select t.ok(not exists (select 1 from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tOA')), 'dm: … the other person doesn''t');
commit;
-- a push that fails never takes the message with it (a stand-in qs_call_notify that raises)
create function public.qs_call_notify(payload jsonb) returns void language plpgsql security definer as $$
begin
  raise exception 'pg_net is down';
end $$;
begin;
select t.login('MB');
select t.lives($$select dm_send(t.id('tOA'), 'أهلا')$$, 'dm: a failing push doesn''t stop the message');
select t.ok(exists (select 1 from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tOA')), 'dm: from the first message on, the other person sees it');
commit;
drop function public.qs_call_notify(jsonb);

-- ---------- a quote from another thread is dropped ----------
begin;
select t.login('MB');
select t.set('tBA', (dm_open(t.id('MA')) ->> 'id'));
select t.set('m3', (dm_send(t.id('tBA'), 'أهلا', t.id('m2')) ->> 'id'));
select t.is((select re from dm_messages where id = t.id('m3')), null::uuid, 'dm: a quote of another thread''s message is dropped');
commit;

-- ---------- the rate limit ----------
begin;
select t.login('MA');
select t.lives($$select count(*) from generate_series(1, 29) g, lateral dm_send(t.id('tBA'), 'رسالة ' || g)$$, 'dm: 29 messages in a minute pass');
select t.lives($$select dm_send(t.id('tBA'), 'الـ٣٠')$$, 'dm: … the 30th too');
select t.throws($$select dm_send(t.id('tBA'), 'كتير')$$, '42501', 'dm: the 31st within a minute is refused', 'dm rate');
commit;

-- ---------- the Android line ----------
begin;
select t.login('MB');
select t.lives($$select dm_send(t.id('tBC'), 'سر')$$, 'dm: (setup) MB writes to MC');
commit;
begin;
select t.login('anon');
select t.set('inb', device_inbox(t.v('tkC'), null, array['msgnew', 'dm'], null, now() - interval '10 minutes')::text);
commit;
select t.ok(t.v('inb')::jsonb ? 'dms', 'dm: a phone with the dm cap gets `dms`');
select t.is((select count(*) from jsonb_array_elements(t.v('inb')::jsonb -> 'dms') x where x ->> 'thread' = t.v('tBC')), 1::bigint,
            'dm: … one line for the thread');
select t.is((select x ->> 'from' from jsonb_array_elements(t.v('inb')::jsonb -> 'dms') x where x ->> 'thread' = t.v('tBC')), 'سارة',
            'dm: … with the sender''s nick');
select t.ok(position('سر' in t.v('inb')) = 0, 'dm: … and never the words');
update devices set last_seen = null where user_id = t.id('MC');
begin;
select t.login('anon');
select t.set('inb2', device_inbox(t.v('tkC'), null, array['msgnew'], null, now() - interval '10 minutes')::text);
commit;
select t.ok(not (t.v('inb2')::jsonb ? 'dms'), 'dm: a phone without the cap gets no `dms` (older APKs)');
update devices set last_seen = null where user_id = t.id('MC');
begin;
select t.login('MC');
select t.lives($$select dm_mark(t.id('tBC'), null, true)$$, 'dm: (setup) MC mutes MB');
select t.login('anon');
select t.set('inb3', device_inbox(t.v('tkC'), null, array['dm'], null, now() - interval '10 minutes')::text);
commit;
select t.is(jsonb_array_length(t.v('inb3')::jsonb -> 'dms'), 0, 'dm: a muted thread has no line');

-- ---------- leaving: no more sending, the history stays ----------
begin;
select t.login('MC');
select t.lives($$select leave_circle(t.id('cDM'))$$, 'dm: MC leaves the circle');
select t.is((select count(*) from dm_messages where thread_id = t.id('tBC')) > 0, true, 'dm: MC still reads the history');
select t.throws($$select dm_send(t.id('tBC'), 'سلام')$$, '42501', 'dm: MC can''t send any more', 'dm apart');
select t.login('MB');
select t.is((select count(*) from dm_messages where thread_id = t.id('tBC')) > 0, true, 'dm: MB still reads it too');
select t.throws($$select dm_send(t.id('tBC'), 'سلام')$$, '42501', 'dm: … nor send', 'dm apart');
select t.is((select j ->> 'why' from jsonb_array_elements(dm_list()) j where j ->> 'id' = t.v('tBC')), 'apart', 'dm: dm_list says they are apart');
commit;
