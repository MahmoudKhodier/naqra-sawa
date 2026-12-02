-- =====================================================================
-- Merge writes (supabase/migrations/20261202000000_merge_writes.sql): profile_merge changes only the keys a phone
-- changed on my own profile (counters add up), circle_settings_merge only the settings an owner or admin changed.
-- Runs after test.sql. Cast: A owns cM, B is a member, D an admin there, C is an outsider.
-- =====================================================================

begin;
select t.login('A');
select t.set('cM', c.id::text) from create_circle('merge writes') c;
commit;
select t.set('codeM', invite_code) from circles where id = t.id('cM');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeM'))$$, 'merge: (setup) B joins cM');
commit;
begin;
select t.login('D');
select t.lives($$select join_circle(t.v('codeM'))$$, 'merge: (setup) D joins cM');
commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cM'), t.id('D'), 'admin')$$, 'merge: (setup) D becomes admin');
commit;

-- ---------- profiles ----------
begin;
select t.login('B');
-- a phone up to date writes the whole profile (as older apps still do)
select t.lives($$insert into profiles (user_id, data) values (t.id('B'),
                 '{"nick": "B", "days": {"2026-12-01": 4, "2026-12-02": 10}, "questDays": {"2026-12-01": {"b": 1}}, "goal": {"2026": 20, "2025": 12}}')
                 on conflict (user_id) do update set data = excluded.data$$, 'merge: (setup) B''s profile, read on the laptop');
-- the phone that missed today's 10 pages adds 5 of its own and a quest day
select t.lives($$select profile_merge('{"questDays": {"2026-12-02": {"b": 1}}, "lastActive": "2026-12-02"}',
                 '[["goal", "2025"]]', '{"days": {"2026-12-02": 5}, "secs": {"2026-12-02": 300}}')$$,
               'merge: B merges a quest day, drops a goal year, adds pages');
select t.is((select data from profiles where user_id = t.id('B')),
            '{"nick": "B", "days": {"2026-12-01": 4, "2026-12-02": 15}, "secs": {"2026-12-02": 300}, "goal": {"2026": 20},
              "questDays": {"2026-12-01": {"b": 1}, "2026-12-02": {"b": 1}}, "lastActive": "2026-12-02"}'::jsonb,
            'merge: the laptop''s pages and quest day stay; the pages add up; only the dropped key goes');
select t.lives($$select profile_merge('{}', '[]', '{"days": {"2026-12-02": -40}}')$$, 'merge: pages taken back');
select t.is((select data #> '{days,2026-12-02}' from profiles where user_id = t.id('B')), '0'::jsonb,
            'merge: a counter never goes below 0');
select t.throws($$select profile_merge('[1]')$$, '22023', 'merge: a patch must be an object');
select t.throws($$select profile_merge('{}', '{}')$$, '22023', 'merge: drop must be an array');
commit;

-- C with no profile (test.sql made one: gone here) writes first: the row is made; nobody touches someone else's
delete from profiles where user_id = t.id('C');
begin;
select t.login('C');
select t.lives($$select profile_merge('{"nick": "C"}', '[]', '{"days": {"2026-12-02": 3}}')$$, 'merge: a first write makes the row');
select t.is((select data from profiles where user_id = t.id('C')), '{"nick": "C", "days": {"2026-12-02": 3}}'::jsonb,
            'merge: … with the patch and the counter');
select t.is((select data ->> 'nick' from profile_merge('{"x": 1}')), 'C', 'merge: it returns my own row');
commit;
select t.is((select data ->> 'nick' from profiles where user_id = t.id('B')), 'B', 'merge: B''s row is untouched');

-- ---------- circle settings ----------
begin;
select t.login('A');
select t.lives($$update circles set settings = '{"motto": "m", "weeklyGoal": 300, "pins": [], "off": {"dates": []}}' where id = t.id('cM')$$,
               'merge: (setup) the circle''s settings');
-- A pins a note, D (another admin, an old copy) adds a day off: both stay
select t.lives($$select circle_settings_merge(t.id('cM'), '{"pins": [{"nid": "n1", "until": ""}]}')$$, 'merge: the owner pins a note');
commit;
begin;
select t.login('D');
select t.lives($$select circle_settings_merge(t.id('cM'), '{"off": {"dates": ["2026-12-05"]}}')$$, 'merge: an admin adds a day off');
select t.is((select settings from circles where id = t.id('cM')),
            '{"motto": "m", "weeklyGoal": 300, "pins": [{"nid": "n1", "until": ""}], "off": {"dates": ["2026-12-05"]}}'::jsonb,
            'merge: the pin and the day off both stay');
select t.lives($$select circle_settings_merge(t.id('cM'), '{}', '[["motto"]]', '  الحلقة  ')$$, 'merge: the name and a dropped key');
select t.is((select name || '|' || (settings ? 'motto')::text from circles where id = t.id('cM')), 'الحلقة|false',
            'merge: the name is trimmed, the key is gone');
select t.lives($$select circle_settings_merge(t.id('cM'), '{}', '[]', '')$$, 'merge: an empty name keeps the name');
select t.is((select name from circles where id = t.id('cM')), 'الحلقة', 'merge: … the name stays');
commit;
begin;
select t.login('B');  -- a member
select t.throws($$select circle_settings_merge(t.id('cM'), '{"pins": []}')$$, '42501', 'merge: a member cannot change the settings');
commit;
begin;
select t.login('C');  -- outsider
select t.throws($$select circle_settings_merge(t.id('cM'), '{"pins": []}')$$, '42501', 'merge: an outsider cannot either');
commit;
select t.is((select jsonb_array_length(settings -> 'pins') from circles where id = t.id('cM')), 1,
            'merge: the pin is still there');
