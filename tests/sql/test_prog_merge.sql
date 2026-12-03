-- =====================================================================
-- Merge writes for reading progress (supabase/migrations/20261202000700_prog_merge.sql): prog_merge changes only
-- what a phone changed on my own progress doc; page ranges add up, explicit «del» ranges and drops take away.
-- Runs after test.sql. Cast: A owns cP, B is a member there, C is an outsider.
-- =====================================================================

-- ---------- the range helpers ----------
select t.is(jsonb_ranges_union('[[5, 6], [1, 2]]', '[[3, 3], [9, 10], [8, 8]]'), '[[1, 3], [5, 6], [8, 10]]'::jsonb,
            'prog: ranges join, sorted (touching ones too)');
select t.is(jsonb_ranges_union('[[1, 4], "x", [7], [9, 8], null]', null), '[[1, 4]]'::jsonb,
            'prog: what is not a pair a <= b is left out');
select t.is(jsonb_ranges_union(null, null), '[]'::jsonb, 'prog: nothing ∪ nothing = []');
select t.is(jsonb_ranges_minus('[[1, 10], [20, 25]]', '[[3, 4], [8, 12], [20, 20]]'), '[[1, 2], [5, 7], [21, 25]]'::jsonb,
            'prog: ranges minus ranges');
select t.is(jsonb_ranges_minus('[[1, 10]]', '[[1, 10]]'), '[]'::jsonb, 'prog: everything taken away');
select t.is(jsonb_ranges_minus('[[1, 3]]', null), '[[1, 3]]'::jsonb, 'prog: nothing taken away');

begin;
select t.login('A');
select t.set('cP', c.id::text) from create_circle('prog merge') c;
commit;
select t.set('codeP', invite_code) from circles where id = t.id('cP');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeP'))$$, 'prog: (setup) B joins cP');
commit;

-- ---------- a first write makes the doc from init ----------
begin;
select t.login('B');
select t.lives($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '{"b": "bk", "last": 3}', '[]',
                 '{"seen": {"add": [[1, 3]], "del": []}}',
                 jsonb_build_object('b', 'bk', 'u', t.v('B'), 'seen', '[[1, 3]]'::jsonb, 'done', '{}'::jsonb, 'last', 3, 'joined', 'j0'))$$,
               'prog: a first write');
select t.is((select data from docs where circle_id = t.id('cP') and col = 'prog' and id = 'bk~' || t.v('B')),
            jsonb_build_object('b', 'bk', 'u', t.v('B'), 'seen', '[[1, 3]]'::jsonb, 'done', '{}'::jsonb, 'last', 3, 'joined', 'j0'),
            'prog: … makes the doc from init');
commit;

-- ---------- the laptop (an older app) writes the whole doc; the stale phone merges ----------
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cP'), 'prog', 'bk~' || t.v('B'),
                 jsonb_build_object('b', 'bk', 'u', t.v('B'), 'seen', '[[1, 2], [5, 6]]'::jsonb, 'last', 6, 'joined', 'j0',
                   'done', '{"w1": "t1"}'::jsonb, 'doneR', '{"w1": [1, 8]}'::jsonb, 'doneP', '[[1, 8]]'::jsonb,
                   'from', '{"k": "join", "w": "w1", "n": 1, "at": "a0"}'::jsonb))
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$,
               'prog: an older app still writes the whole doc');
-- the phone only saw pages 1–2: it reads 9–10 and marks portion 2
select t.lives($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'),
                 jsonb_build_object('b', 'bk', 'u', t.v('B'), 'last', 10, 'done', '{"w2": "t2"}'::jsonb, 'doneR', '{"w2": [9, 16]}'::jsonb),
                 '[]', '{"seen": {"add": [[9, 10]], "del": []}, "doneP": {"add": [[9, 16]], "del": []}}')$$,
               'prog: the stale phone merges pages and a mark');
select t.is((select data from docs where circle_id = t.id('cP') and col = 'prog' and id = 'bk~' || t.v('B')),
            jsonb_build_object('b', 'bk', 'u', t.v('B'), 'seen', '[[1, 2], [5, 6], [9, 10]]'::jsonb, 'last', 10, 'joined', 'j0',
              'done', '{"w1": "t1", "w2": "t2"}'::jsonb, 'doneR', '{"w1": [1, 8], "w2": [9, 16]}'::jsonb, 'doneP', '[[1, 16]]'::jsonb,
              'from', '{"k": "join", "w": "w1", "n": 1, "at": "a0"}'::jsonb),
            'prog: the laptop''s pages and mark stay; pages add up as ranges');
-- taking away on purpose: un-count pages 1–2, un-mark portion 1, «ابدأ على مهلي» (from without w/n)
select t.lives($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '{"from": {"k": "slow", "at": "a1"}}',
                 '[["done", "w1"], ["doneR", "w1"], ["from", "w"], ["from", "n"]]',
                 '{"seen": {"add": [], "del": [[1, 2]]}, "doneP": {"add": [], "del": [[1, 8]]}}')$$,
               'prog: un-count, un-mark, a new start');
select t.is((select data - 'b' - 'u' - 'joined' - 'last' from docs where circle_id = t.id('cP') and col = 'prog' and id = 'bk~' || t.v('B')),
            '{"seen": [[5, 6], [9, 10]], "done": {"w2": "t2"}, "doneR": {"w2": [9, 16]}, "doneP": [[9, 16]], "from": {"k": "slow", "at": "a1"}}'::jsonb,
            'prog: only what was taken away goes');
select t.is((select data ->> 'u' from prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '{"u": "someone else"}')), t.v('B'),
            'prog: u stays mine');
-- round 44: pages read outside the app (outP) are one more range key, merged the same way with no new migration
select t.lives($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '{"outN": {"d1": 3}}', '[]',
                 '{"outP": {"add": [[17, 19]], "del": []}}')$$, 'prog: outside pages added');
select t.lives($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '{}', '[]',
                 '{"outP": {"add": [[20, 21]], "del": [[17, 17]]}}')$$, 'prog: more outside pages, one taken off');
select t.is((select data -> 'outP' from docs where circle_id = t.id('cP') and col = 'prog' and id = 'bk~' || t.v('B')),
            '[[18, 21]]'::jsonb, 'prog: outP adds up as ranges (∪ add − del)');
select t.is((select data -> 'seen' from docs where circle_id = t.id('cP') and col = 'prog' and id = 'bk~' || t.v('B')),
            '[[5, 6], [9, 10]]'::jsonb, 'prog: outP never touches seen');
commit;

-- ---------- a deleted doc comes back whole from init ----------
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cP'), 'prog', 'bk2~' || t.v('B'), '{}', true)$$,
               'prog: (setup) a deleted doc');
select t.lives($$select prog_merge(t.id('cP'), 'prog', 'bk2~' || t.v('B'), '{"last": 4}', '[]', '{}',
                 jsonb_build_object('b', 'bk2', 'u', t.v('B'), 'seen', '[]'::jsonb, 'last', 4))$$, 'prog: a write on a deleted doc');
select t.is((select (deleted, data) from docs where circle_id = t.id('cP') and col = 'prog' and id = 'bk2~' || t.v('B')),
            (false, jsonb_build_object('b', 'bk2', 'u', t.v('B'), 'seen', '[]'::jsonb, 'last', 4)), 'prog: … brings it back from init');
-- a private book's progress, in my own tree
select t.lives($$select prog_merge(t.id('cP'), 'data/users/' || t.v('B') || '/my/prog', 'my-x', '{"last": 2}', '[]',
                 '{"seen": {"add": [[1, 2]]}}', '{"b": "my-x", "seen": [[1, 2]], "last": 2}')$$, 'prog: a private book''s progress');
select t.lives($$select prog_merge(t.id('cP'), 'data/users/' || t.v('B') || '/my/prog', 'my-x', '{}', '[]',
                 '{"seen": {"add": [[3, 4]]}}')$$, 'prog: … merged again');
select t.is((select data from docs where circle_id = t.id('cP') and col = 'data/users/' || t.v('B') || '/my/prog' and id = 'my-x'),
            '{"b": "my-x", "seen": [[1, 4]], "last": 2}'::jsonb, 'prog: … pages add up (no u forced in a private tree)');
-- bad arguments
select t.throws($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '[1]')$$, '22023', 'prog: a patch must be an object');
select t.throws($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '{}', '{}')$$, '22023', 'prog: drop must be an array');
select t.throws($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('B'), '{}', '[]', '[]')$$, '22023', 'prog: ranges must be an object');
select t.throws($$select prog_merge(t.id('cP'), 'notes', 'n1', '{}')$$, '22023', 'prog: only reading progress (not notes)');
select t.throws($$select prog_merge(t.id('cP'), 'data/users/' || t.v('A') || '/my/prog', 'my-x', '{}')$$, '22023',
                'prog: not someone else''s private tree');
commit;

-- ---------- someone else's progress ----------
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cP'), 'prog', 'bk~' || t.v('A'),
                 jsonb_build_object('b', 'bk', 'u', t.v('A'), 'seen', '[[1, 5]]'::jsonb, 'done', '{"w1": "tA"}'::jsonb))$$,
               'prog: (setup) A''s progress');
commit;
begin;
select t.login('B');
select t.throws($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('A'), '{"last": 99}', '[["done", "w1"]]')$$, '42501',
                'prog: B cannot merge into A''s progress');
select t.throws($$select prog_merge(t.id('cP'), 'prog', 'bk', '{"u": "x"}')$$, '42501', 'prog: an id that is not mine is refused');
commit;
begin;
select t.login('C');  -- an outsider writing "their own" progress in a circle they are not in
select t.throws($$select prog_merge(t.id('cP'), 'prog', 'bk~' || t.v('C'), '{"last": 1}', '[]', '{}', '{"b": "bk", "last": 1}')$$, '42501',
                'prog: an outsider cannot write into the circle');
commit;
begin;
select t.login('anon');
select t.throws($$select prog_merge(t.id('cP'), 'prog', 'bk~x', '{}')$$, '42501', 'prog: signed out, refused');
commit;
select t.is((select data from docs where circle_id = t.id('cP') and col = 'prog' and id = 'bk~' || t.v('A')),
            jsonb_build_object('b', 'bk', 'u', t.v('A'), 'seen', '[[1, 5]]'::jsonb, 'done', '{"w1": "tA"}'::jsonb),
            'prog: A''s progress is untouched');
select t.ok(not exists (select 1 from docs where circle_id = t.id('cP') and id = 'bk~' || t.v('C')), 'prog: nothing written for the outsider');
