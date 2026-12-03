-- =====================================================================
-- Merge writes for my private documents (supabase/migrations/20261203000000_my_doc_merge.sql): my_doc_merge changes
-- only what a phone changed on data/users/<me>/priv (and the rest of my private tree); drops take keys away.
-- Runs after test.sql. Cast: A owns cM, B is a member there, C is an outsider.
-- =====================================================================

begin;
select t.login('A');
select t.set('cM', c.id::text) from create_circle('priv merge') c;
commit;
select t.set('codeM', invite_code) from circles where id = t.id('cM');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeM'))$$, 'my doc: (setup) B joins cM');
commit;

-- ---------- a first write makes the doc from init ----------
begin;
select t.login('B');
select t.lives($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B'), 'priv', '{"marks": {"bk": {"3": "t3"}}}', '[]',
                 '{"marks": {"bk": {"3": "t3"}}, "place": {}}')$$, 'my doc: a first write');
select t.is((select data from docs where circle_id = t.id('cM') and col = 'data/users/' || t.v('B') and id = 'priv'),
            '{"marks": {"bk": {"3": "t3"}}, "place": {}}'::jsonb, 'my doc: … makes the doc from init');
commit;

-- ---------- the laptop (an older app) writes the whole doc; the stale phone merges ----------
begin;
select t.login('B');
select t.lives($$update docs set data = '{"marks": {"bk": {"3": "t3", "9": "t9"}}, "notes": {"n1": {"b": "bk", "t": "laptop"}},
                   "place": {"bk": {"p": 9, "y": 0.4}}, "quests": {"d": "2026-12-03", "list": [{"k": "wird"}], "swap": 0}}'
                 where circle_id = t.id('cM') and col = 'data/users/' || t.v('B') and id = 'priv'$$,
               'my doc: an older app still writes the whole doc');
-- the phone only had the first bookmark: it adds a private note and takes the bookmark on page 3 away
select t.lives($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B'), 'priv', '{"notes": {"n2": {"b": "bk", "t": "phone"}}}',
                 '[["marks", "bk", "3"]]')$$, 'my doc: the stale phone merges a note and a drop');
select t.is((select data from docs where circle_id = t.id('cM') and col = 'data/users/' || t.v('B') and id = 'priv'),
            '{"marks": {"bk": {"9": "t9"}}, "notes": {"n1": {"b": "bk", "t": "laptop"}, "n2": {"b": "bk", "t": "phone"}},
              "place": {"bk": {"p": 9, "y": 0.4}}, "quests": {"d": "2026-12-03", "list": [{"k": "wird"}], "swap": 0}}'::jsonb,
            'my doc: the laptop''s note, bookmark, place and quests stay; only the dropped bookmark goes');
-- arrays and plain values replace; null clears
select t.lives($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B'), 'priv', '{"quests": null, "bookOrder": ["b2", "b1"]}')$$,
               'my doc: a null and an array');
select t.is((select (data -> 'quests', data -> 'bookOrder') from docs where circle_id = t.id('cM') and col = 'data/users/' || t.v('B') and id = 'priv'),
            ('null'::jsonb, '["b2", "b1"]'::jsonb), 'my doc: … null kept, the array replaced');
commit;

-- ---------- a deleted doc comes back whole from init; the rest of my private tree ----------
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cM'), 'data/users/' || t.v('B') || '/my/notes', 'n9', '{}', true)$$,
               'my doc: (setup) a deleted doc');
select t.lives($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B') || '/my/notes', 'n9', '{"t": "x"}', '[]', '{"t": "x", "b": "bk"}')$$,
               'my doc: a write on a deleted doc');
select t.is((select (deleted, data) from docs where circle_id = t.id('cM') and col = 'data/users/' || t.v('B') || '/my/notes' and id = 'n9'),
            (false, '{"t": "x", "b": "bk"}'::jsonb), 'my doc: … brings it back from init');
-- bad arguments
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B'), 'priv', '[1]')$$, '22023', 'my doc: a patch must be an object');
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B'), 'priv', '{}', '{}')$$, '22023', 'my doc: drop must be an array');
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B'), 'priv', '{}', '[]', '[]')$$, '22023', 'my doc: init must be an object');
select t.throws($$select my_doc_merge(t.id('cM'), 'notes', 'n1', '{"t": "x"}')$$, '42501', 'my doc: not a circle doc');
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('B') || 'x', 'priv', '{}')$$, '42501', 'my doc: not a look-alike tree');
commit;

-- ---------- someone else's private doc ----------
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cM'), 'data/users/' || t.v('A'), 'priv', '{"notes": {"a1": {"t": "A''s"}}}')$$,
               'my doc: (setup) A''s private doc');
commit;
begin;
select t.login('B');
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('A'), 'priv', '{"notes": {"b": {"t": "B"}}}', '[["notes", "a1"]]')$$, '42501',
                'my doc: B cannot merge into A''s private doc');
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('A') || '/my/notes', 'z', '{}', '[]', '{"t": "x"}')$$, '42501',
                'my doc: … nor into A''s private tree');
commit;
begin;
select t.login('C');  -- an outsider writing "their own" private doc in a circle they are not in
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/' || t.v('C'), 'priv', '{"x": 1}', '[]', '{"x": 1}')$$, '42501',
                'my doc: an outsider cannot write into the circle');
commit;
begin;
select t.login('anon');
select t.throws($$select my_doc_merge(t.id('cM'), 'data/users/x', 'priv', '{}')$$, '42501', 'my doc: signed out, refused');
commit;
select t.is((select data from docs where circle_id = t.id('cM') and col = 'data/users/' || t.v('A') and id = 'priv'),
            '{"notes": {"a1": {"t": "A''s"}}}'::jsonb, 'my doc: A''s private doc is untouched');
select t.ok(not exists (select 1 from docs where circle_id = t.id('cM') and col = 'data/users/' || t.v('C')), 'my doc: nothing written for the outsider');
select t.ok(not exists (select 1 from docs where circle_id = t.id('cM') and col like 'data/users/' || t.v('A') || '/my/%'), 'my doc: nothing written in A''s tree');
