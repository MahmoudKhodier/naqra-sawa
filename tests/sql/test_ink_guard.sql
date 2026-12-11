-- =====================================================================
-- Ink guard (supabase/migrations/20261201000000_ink_guard.sql): a page of «قلم» shared with the circle is a copy
-- in col 'ink', id '<uid>~<book>~<page>'. It is written only in your own name under your own id; only its author
-- changes it; its author, the owner or an admin deletes it. Runs after test.sql.
-- Cast: A owns cI, B and D are members (D made admin), C is an outsider.
-- =====================================================================

begin;
select t.login('A');
select t.set('cI', c.id::text) from create_circle('ink guard') c;
commit;
select t.set('codeI', invite_code) from circles where id = t.id('cI');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeI'))$$, 'ink guard: (setup) B joins cI');
commit;
begin;
select t.login('D');
select t.lives($$select join_circle(t.v('codeI'))$$, 'ink guard: (setup) D joins cI');
commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cI'), t.id('D'), 'admin')$$, 'ink guard: (setup) D becomes admin');
commit;

-- B shares a page of ink
begin;
select t.login('B');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', '%s~bk~3',
                 '{"b": "bk", "page": 3, "by": "%s", "at": "2026-12-01T10:00:00Z", "v": 1, "ar": 1414, "s": [{"t": "pen", "i": "a", "c": "k", "w": 28, "p": [1, 2, 3, 4]}]}')$$,
                 t.v('B'), t.v('B')),
               'ink guard: B shares a page in their own name, under their own id');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', '%s~bk~3',
                 '{"b": "bk", "page": 3, "by": "%s", "at": "2026-12-01T10:01:00Z", "v": 1, "ar": 1414, "s": []}')
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, t.v('B'), t.v('B')),
               'ink guard: B writes the page again (the app''s upsert)');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', '%s~bk~4',
                 '{"b": "bk", "page": 4, "by": "%s", "s": []}')$$, t.v('A'), t.v('A')), '42501',
                'ink guard: B cannot share ink in A''s name');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', '%s~bk~4',
                 '{"b": "bk", "page": 4, "by": "%s", "s": []}')$$, t.v('A'), t.v('B')), '42501',
                'ink guard: … nor under A''s id in their own name');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', 'bk~4',
                 '{"b": "bk", "page": 4, "by": "%s", "s": []}')$$, t.v('B')), '42501',
                'ink guard: … nor under an id without their uid');
select t.throws(format($$select doc_merge(t.id('cI'), 'ink', '%s~bk~3', '{"by": "%s"}')$$, t.v('B'), t.v('A')), '42501',
                'ink guard: who drew it never changes (not even by its author)');
commit;

-- A (the owner) and C (outside) on B's copy
begin;
select t.login('A');
select t.throws(format($$select doc_merge(t.id('cI'), 'ink', '%s~bk~3', '{"s": []}')$$, t.v('B')), '42501',
                'ink guard: the owner cannot change B''s ink');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', '%s~bk~3', '{"by": "%s", "s": []}')
                  on conflict (circle_id, col, id) do update set data = excluded.data$$, t.v('B'), t.v('A')), '42501',
                'ink guard: … nor overwrite it by an upsert');
commit;
begin;
select t.login('D');  -- admin
select t.throws(format($$select doc_merge(t.id('cI'), 'ink', '%s~bk~3', '{"s": []}')$$, t.v('B')), '42501',
                'ink guard: an admin cannot rewrite B''s ink');
commit;
begin;
select t.login('C');  -- outsider
select t.is((select count(*) from docs where circle_id = t.id('cI') and col = 'ink'), 0::bigint,
            'ink guard: an outsider sees none of the circle''s ink');
commit;

-- every member reads it
begin;
select t.login('D');
select t.is((select count(*) from docs where circle_id = t.id('cI') and col = 'ink' and not deleted), 1::bigint,
            'ink guard: a member reads the circle''s shared ink');
commit;

-- B takes their page back («ليا بس»), then shares it again
begin;
select t.login('B');
select t.lives(format($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cI'), 'ink', '%s~bk~3', '{}', true)
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = true$$, t.v('B')),
               'ink guard: B deletes their own copy (the app''s soft delete)');
select t.throws(format($$update docs set deleted = false, data = '{"by": "%s", "s": []}' where circle_id = t.id('cI') and col = 'ink' and id = '%s~bk~3'$$, t.v('A'), t.v('B')), '42501',
                'ink guard: a deleted copy comes back only in its author''s name');
select t.lives(format($$update docs set deleted = false, data = '{"b": "bk", "page": 3, "by": "%s", "s": []}' where circle_id = t.id('cI') and col = 'ink' and id = '%s~bk~3'$$, t.v('B'), t.v('B')),
               'ink guard: … and in B''s own name it does');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', '%s~bk~5',
                 '{"b": "bk", "page": 5, "by": "%s", "s": []}')$$, t.v('B'), t.v('B')),
               'ink guard: (setup) B shares page 5');
commit;

-- a plain member cannot delete B's copy; the admin and the owner can
begin;
select t.login('A');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'ink', '%s~bk~9',
                 '{"b": "bk", "page": 9, "by": "%s", "s": []}')$$, t.v('A'), t.v('A')),
               'ink guard: (setup) A shares page 9');
commit;
begin;
select t.login('B');
select t.throws(format($$update docs set deleted = true, data = '{}' where circle_id = t.id('cI') and col = 'ink' and id = '%s~bk~9'$$, t.v('A')), '42501',
                'ink guard: a member cannot take down someone else''s ink');
select t.throws(format($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cI'), 'ink', '%s~bk~9', '{}', true)
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = true$$, t.v('A')), '42501',
                'ink guard: … not by an upsert either');
commit;
begin;
select t.login('D');  -- admin
select t.is(t.affected(format($$update docs set deleted = true, data = '{}' where circle_id = t.id('cI') and col = 'ink' and id = '%s~bk~3'$$, t.v('B'))), 1::bigint,
            'ink guard: an admin takes down B''s ink');
commit;
begin;
select t.login('A');  -- owner
select t.lives(format($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cI'), 'ink', '%s~bk~5', '{}', true)
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = true$$, t.v('B')),
               'ink guard: the owner takes down B''s ink (the app''s soft delete)');
commit;

-- other collections are not touched by this guard
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cI'), 'scratch', 'ig1', '{"title": "x"}')$$, -- 'gone' has a guard since notes63 B1-3
               'ink guard: other collections are not affected');
commit;
