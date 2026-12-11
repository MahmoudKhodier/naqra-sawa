-- =====================================================================
-- The nudge limit (supabase/migrations/20261212030000_pokes_guard.sql, notes63 B4-4): a reminder (a poke that is not
-- a cheer and not an invite) names its sender; one a Cairo day from me to the same member about the same book; none
-- to a member on a break today (`profiles.data.away`) or with reminders off (`noNudge`). Cheers and invites pass as
-- before. Runs after test.sql.
-- Cast: A owns cN; B, D and E are members (D is an admin).
-- =====================================================================

begin;
select t.login('A');
select t.set('cN', c.id::text) from create_circle('nudge limit') c;
commit;
select t.set('codeN', invite_code) from circles where id = t.id('cN');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeN'))$$, 'nudge: (setup) B joins cN');
commit;
begin;
select t.login('D');
select t.lives($$select join_circle(t.v('codeN'))$$, 'nudge: (setup) D joins cN');
commit;
begin;
select t.login('E');
select t.lives($$select join_circle(t.v('codeN'))$$, 'nudge: (setup) E joins cN');
select t.lives($$insert into profiles (data) values ('{"nick": "هـ"}') on conflict (user_id) do nothing$$, 'nudge: (setup) E has a profile');
commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cN'), t.id('D'), 'admin')$$, 'nudge: (setup) D becomes admin');
commit;

-- a reminder from B to E, as the app writes it: {to, from, kind: 'poke', at, b, wid}
create function t.nudge(p_id text, p_from text, p_to text, p_b text, p_extra jsonb default '{}') returns text language sql as $$
  select format($f$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', %L, %L::jsonb)$f$, p_id,
    (jsonb_build_object('to', t.v(p_to), 'from', t.v(p_from), 'kind', 'poke', 'at', now(), 'b', p_b, 'wid', 'w1') || p_extra)::text);
$$;
grant execute on function t.nudge(text, text, text, text, jsonb) to public;

-- one a day for the same member and book
begin;
select t.login('B');
select t.lives(t.nudge('n1', 'B', 'E', 'bk'), 'nudge: B reminds E about bk');
select t.throws(t.nudge('n2', 'B', 'E', 'bk'), '42501', 'nudge: … not a second time today about bk', 'nudge limit%');
select t.lives(t.nudge('n3', 'B', 'E', 'bk2'), 'nudge: … another book is another reminder');
select t.lives(t.nudge('n4', 'B', 'E', ''), 'nudge: … and one with no book');
select t.throws(t.nudge('n5', 'B', 'E', ''), '42501', 'nudge: … but only one with no book', 'nudge limit%');
select t.throws(t.nudge('n6', 'B', 'E', 'bk', jsonb_build_object('at', now() - interval '2 days')), '42501',
                'nudge: a back-dated `at` is still today''s reminder', 'nudge limit%');
select t.throws(t.nudge('n7', 'B', 'E', 'bk', '{"kind": "nudge"}'), '42501',
                'nudge: an unknown kind is a reminder too', 'nudge limit%');
select t.throws(t.nudge('n8', 'B', 'E', 'bk', '{"kind": null}'), '42501',
                'nudge: … so is one with no kind', 'nudge limit%');
select t.lives(t.nudge('n9', 'B', 'D', 'bk'), 'nudge: B still reminds D about bk (another member)');
-- the same doc written again (a retry, an upsert of its own id) is not a second reminder
select t.lives(format($$insert into docs (circle_id, col, id, data) select circle_id, col, id, data from docs
                         where circle_id = t.id('cN') and col = 'pokes' and id = 'n1'
                         on conflict (circle_id, col, id) do update set data = excluded.data$$),
               'nudge: writing the same reminder again (a retry) passes');
-- a reminder names its sender and who it is for
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'nf',
                  jsonb_build_object('to', t.v('E'), 'kind', 'poke', 'b', 'bk3'))$$, '42501',
                'nudge: a reminder with no sender is refused', 'nudge refused%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'nt',
                  jsonb_build_object('from', t.v('B'), 'kind', 'poke', 'b', 'bk3'))$$, '42501',
                'nudge: … and one for nobody', 'nudge refused%');
select t.throws(t.nudge('nx', 'E', 'D', 'bk'), '42501', 'nudge: … in my own name only (as before)', '%own name%');
commit;

-- the sender may still delete their own reminder (a tombstone keeps no content, so it no longer counts: see the
-- migration's header; the app never deletes one)
begin;
select t.login('B');
select t.is(t.affected($$update docs set deleted = true where circle_id = t.id('cN') and col = 'pokes' and id = 'n3'$$), 1::bigint,
            'nudge: B deletes their reminder about bk2 (as before)');
commit;

-- cheers and invites: as many as before
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'c1',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'cheer', 'b', 'bk'))$$, 'nudge: B cheers E about bk');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'c2',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'cheer', 'b', 'bk'))$$, 'nudge: … and again (cheers have no limit)');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'c3',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'cheer', 'why', 'done', 'b', 'bk'))$$, 'nudge: … a congratulation too');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'i1',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'cheer', 'why', 'join', 'b', 'bk'))$$, 'nudge: an invite (why join) passes');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'i2',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'poke', 'why', 'join', 'b', 'bk'))$$, 'nudge: … with kind poke too');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'i3',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'join', 'b', 'bk'))$$, 'nudge: … and kind join');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'i4',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'invite', 'b', 'bk'))$$, 'nudge: … and kind invite');
select t.throws($$update docs set data = data || '{"kind": "poke"}' where circle_id = t.id('cN') and col = 'pokes' and id = 'c1'$$, '42501',
                'nudge: the sender can''t turn a cheer into a reminder', 'nudge refused%');
commit;

-- yesterday's reminder doesn't count today (Cairo's day, by the server's time of the row)
begin;
set local session_replication_role = replica;   -- keep tg_touch_updated_at from stamping now()
update docs set updated_at = now() - interval '1 day' where circle_id = t.id('cN') and col = 'pokes' and id = 'n1';
commit;
begin;
select t.login('B');
select t.lives(t.nudge('n10', 'B', 'E', 'bk'), 'nudge: a reminder sent yesterday leaves today''s free');
commit;

-- the owner and admins have the same limit
begin;
select t.login('D');
select t.lives(t.nudge('d1', 'D', 'E', 'bk'), 'nudge: the admin D reminds E');
select t.throws(t.nudge('d2', 'D', 'E', 'bk'), '42501', 'nudge: … once a day, like everyone', 'nudge limit%');
commit;

-- E on a break: no reminders to E, cheers still go
begin;
select t.login('E');
select t.lives($$update profiles set data = data || jsonb_build_object('away', jsonb_build_object(
                 'from', to_char((now() at time zone 'Africa/Cairo')::date - 1, 'YYYY-MM-DD'),
                 'to', to_char((now() at time zone 'Africa/Cairo')::date + 3, 'YYYY-MM-DD'), 'why', 'travel'))
                 where user_id = auth.uid()$$, 'nudge: (setup) E takes a break from yesterday to 3 days from now');
commit;
begin;
select t.login('A');
select t.throws(t.nudge('a1', 'A', 'E', 'bk'), '42501', 'nudge: no reminder to someone on a break', 'nudge refused%break%');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'a2',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('A'), 'kind', 'cheer', 'b', 'bk'))$$, 'nudge: … a cheer still goes');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'a3',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('A'), 'kind', 'cheer', 'why', 'join', 'b', 'bk'))$$, 'nudge: … an invite too');
select t.lives(t.nudge('a4', 'A', 'B', 'bk'), 'nudge: … and reminders to others go as usual');
commit;
begin;
select t.login('E');
select t.lives($$update profiles set data = data || jsonb_build_object('away', jsonb_build_object(
                 'from', to_char((now() at time zone 'Africa/Cairo')::date - 9, 'YYYY-MM-DD'),
                 'to', to_char((now() at time zone 'Africa/Cairo')::date - 1, 'YYYY-MM-DD')))
                 where user_id = auth.uid()$$, 'nudge: (setup) E''s break ended yesterday');
commit;
begin;
select t.login('A');
select t.lives(t.nudge('a5', 'A', 'E', 'bk'), 'nudge: a break that ended refuses nothing');
commit;
begin;
select t.login('E');
select t.lives($$update profiles set data = data || jsonb_build_object('away', jsonb_build_object(
                 'from', to_char((now() at time zone 'Africa/Cairo')::date + 1, 'YYYY-MM-DD'),
                 'to', to_char((now() at time zone 'Africa/Cairo')::date + 5, 'YYYY-MM-DD')))
                 where user_id = auth.uid()$$, 'nudge: (setup) E''s next break starts tomorrow');
commit;
begin;
select t.login('A');
select t.lives(t.nudge('a6', 'A', 'E', 'bk2'), 'nudge: … nor one that starts tomorrow');
commit;
begin;
select t.login('E');
select t.lives($$update profiles set data = data || '{"away": {"from": "2026-13-40", "to": "2026-99-99"}}' where user_id = auth.uid()$$,
               'nudge: (setup) E''s break has dates that are not dates');
commit;
begin;
select t.login('A');
select t.lives(t.nudge('a7', 'A', 'E', 'bk3'), 'nudge: … and one with broken dates refuses nothing (no error)');
commit;

-- E turns reminders off
begin;
select t.login('E');
select t.lives($$update profiles set data = (data - 'away') || '{"noNudge": 1}' where user_id = auth.uid()$$, 'nudge: (setup) E turns reminders off');
commit;
begin;
select t.login('B');
select t.throws(t.nudge('o1', 'B', 'E', 'bk4'), '42501', 'nudge: no reminder to someone who turned them off', 'nudge refused%off%');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cN'), 'pokes', 'o2',
                 jsonb_build_object('to', t.v('E'), 'from', t.v('B'), 'kind', 'cheer', 'b', 'bk4'))$$, 'nudge: … cheers still go');
commit;
begin;
select t.login('E');
select t.lives($$update profiles set data = data - 'noNudge' where user_id = auth.uid()$$, 'nudge: (setup) E turns reminders back on');
commit;
begin;
select t.login('B');
select t.lives(t.nudge('o3', 'B', 'E', 'bk4'), 'nudge: … and reminders come again');
commit;

-- what is stored: only the reminders that passed
select t.is((select count(*) from docs where circle_id = t.id('cN') and col = 'pokes' and data ->> 'kind' = 'poke' and coalesce(data ->> 'why', '') <> 'join' and not deleted),
            10::bigint, 'nudge: only the reminders that passed are stored (n1 n4 n9 n10 d1 a4 a5 a6 a7 o3; n3 deleted)');

drop function t.nudge(text, text, text, text, jsonb);
