-- =====================================================================
-- notes63 B13 (supabase/migrations/20261212050000_prop_file.sql): a book suggestion comes with its file; the admins'
-- decision publishes it or drops it. Runs after test.sql (users A–E, schema t). Cast: A owns cPF, D is an admin there,
-- B and E are plain members, C is an outsider. A suggestion's file: books bucket '<circle>/prop/<uid>/<id>/<f>.pdf'.
-- =====================================================================

begin;
select t.login('A');
select t.set('cPF', c.id::text) from create_circle('prop file') c;
commit;
select t.set('codePF', invite_code) from circles where id = t.id('cPF');
begin; select t.login('B'); select t.lives($$select join_circle(t.v('codePF'))$$, 'prop file: (setup) B joins cPF'); commit;
begin; select t.login('D'); select t.lives($$select join_circle(t.v('codePF'))$$, 'prop file: (setup) D joins cPF'); commit;
begin; select t.login('E'); select t.lives($$select join_circle(t.v('codePF'))$$, 'prop file: (setup) E joins cPF'); commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cPF'), t.id('D'), 'admin')$$, 'prop file: (setup) D becomes admin');
commit;
-- '<cPF>/prop/<uid>/<suggestion>/<file>'
create or replace function t.pf(p_uid text, p_prop text, p_file text) returns text language sql as $$
  select t.v('cPF') || '/prop/' || t.v(p_uid) || '/' || p_prop || '/' || p_file
$$;
create or replace function t.pfup(p_uid text, p_prop text, p_file text, p_size bigint) returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('books', t.pf(p_uid, p_prop, p_file), t.id(p_uid), jsonb_build_object('size', p_size))
$$;
create or replace function t.pfsees(p_name text) returns int language sql as $$
  select count(*)::int from storage.objects where bucket_id = 'books' and name = p_name
$$;

-- ---------------------------------------------------------------------
-- B13-1: the file goes up with the suggestion; until the decision only the suggester, the owner and admins read it
-- ---------------------------------------------------------------------
begin;
select t.login('B');
select t.lives($$select t.pfup('B', 'pb1', 'f1.pdf', 5000000)$$, 'B13-1: a plain member uploads the file of a suggestion not saved yet');
select t.throws($$select t.pfup('E', 'pb1', 'f2.pdf', 1000)$$, '42501', 'B13-1: … only into their own folder');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.pf('B', 'pb1', 'sub/f3.pdf'), t.id('B'), '{"size": 1}')$$,
                '42501', 'B13-1: … exactly <circle>/prop/<me>/<suggestion>/<file>');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.pf('B', 'pb1', 'f4.txt'), t.id('B'), '{"size": 1}')$$,
                '42501', 'B13-1: … a PDF name');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cPF') || '/b1.pdf', t.id('B'), '{"size": 1}')$$,
                '42501', 'B13-1: a plain member still uploads no circle book file');
select t.is(t.pfsees(t.pf('B', 'pb1', 'f1.pdf')), 1, 'B13-1: the suggester reads their file');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb1',
                 '{"by": "%s", "title": "B''s pick", "votes": {}, "pages": 40, "bytes": 5000000,
                   "file": {"parts": [{"id": "%s", "from": 1, "to": 40, "bytes": 5000000}], "size": [400, 600], "fp": "x", "lang": "ar"}}')$$,
                 t.v('B'), t.pf('B', 'pb1', 'f1.pdf')),
               'B13-1: … and saves the suggestion naming it');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb2',
                  '{"by": "%s", "title": "no file", "file": {"parts": [{"id": "%s"}]}}')$$, t.v('B'), t.pf('B', 'pb2', 'none.pdf')),
                '42501', 'B13-1: a suggestion cannot name a file that was not uploaded');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb2',
                  '{"by": "%s", "title": "other folder", "file": {"parts": [{"id": "%s"}]}}')$$, t.v('B'), t.pf('B', 'pb1', 'f1.pdf')),
                '42501', 'B13-1: … nor the file of another suggestion');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb2',
                  '{"by": "%s", "title": "bad", "file": {"parts": []}}')$$, t.v('B')),
                '22023', 'B13-1: … nor an empty file');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb2',
                 '{"by": "%s", "title": "B''s plain pick", "votes": {}}')$$, t.v('B')),
               'B13-1: a suggestion without a file works as before');
commit;
begin;
select t.login('E');
select t.is(t.pfsees(t.pf('B', 'pb1', 'f1.pdf')), 0, 'B13-1: another plain member cannot read the waiting file');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pe1',
                  '{"by": "%s", "title": "E''s", "file": {"parts": [{"id": "%s"}]}}')$$, t.v('E'), t.pf('B', 'pb1', 'f1.pdf')),
                '42501', 'B13-1: … nor put it on a suggestion of theirs');
select t.throws($$select t.pfup('E', 'pb1', 'f9.pdf', 1000)$$, '42501', 'B13-1: … nor upload into someone else''s suggestion');
select t.throws(format($$select doc_merge(t.id('cPF'), 'proposals', 'pb2', '{"file": {"parts": [{"id": "%s"}]}}')$$, t.pf('B', 'pb1', 'f1.pdf')),
                '42501', 'B13-1: … nor add a file to someone else''s suggestion');
commit;
begin; select t.login('C'); select t.is(t.pfsees(t.pf('B', 'pb1', 'f1.pdf')), 0, 'B13-1: an outsider cannot read it'); commit;
begin; select t.login('D'); select t.is(t.pfsees(t.pf('B', 'pb1', 'f1.pdf')), 1, 'B13-1: an admin reads it, to decide'); commit;
begin;
select t.login('A');
select t.is(t.pfsees(t.pf('B', 'pb1', 'f1.pdf')), 1, 'B13-1: the owner reads it');
select t.is((book_files_usage(t.id('cPF')) ->> 'bytes')::bigint, 5000000::bigint, 'B13-1: it counts toward the circle''s 400 MB');
commit;

-- the cap: a suggestion's file can't go past it, and a suggestion naming files is refused while the circle is over it
begin;
select t.login('B');
select t.throws($$select t.pfup('B', 'pb3', 'big.pdf', 415000000)$$, '42501', 'B13-1: a file that would pass 400 MB is refused');
select t.lives($$select t.pfup('B', 'pb3', 'ok.pdf', 1000000)$$, 'B13-1: one that fits goes up');
commit;
insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cPF') || '/huge.pdf', t.id('A'), '{"size": 419430400}');
begin;
select t.login('B');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb3',
                  '{"by": "%s", "title": "over", "file": {"parts": [{"id": "%s"}]}}')$$, t.v('B'), t.pf('B', 'pb3', 'ok.pdf')),
                '42501', 'B13-1: a suggestion naming its file is refused while the circle is over its cap');
select t.throws($$select t.pfup('B', 'pb3', 'more.pdf', 10)$$, '42501', 'B13-1: … and no upload goes up then');
commit;
delete from storage.objects where bucket_id = 'books' and name = t.v('cPF') || '/huge.pdf';

-- once decided, the file stays as it was, and nothing more goes into its folder
begin; select t.login('D'); select t.lives(format($$select doc_merge(t.id('cPF'), 'proposals', 'pb2', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('D')), 'B13-1: (setup) the admin accepts pb2 (no file)'); commit;
begin;
select t.login('B');
select t.throws($$select t.pfup('B', 'pb2', 'late.pdf', 1000)$$, '42501', 'B13-1: no upload into a decided suggestion''s folder');
commit;

-- ---------------------------------------------------------------------
-- B13-2: «اقبله» publishes it: the book from that file, the suggester its adder, every member reads it
-- ---------------------------------------------------------------------
create or replace function t.pfdoc(p_uid text, p_prop text, p_file text) returns text language sql as $$
  select format('{"by": "%s", "title": "%s", "votes": {}, "pages": 10, "file": {"parts": [{"id": "%s", "from": 1, "to": 10}], "size": [400, 600]}}',
                t.v(p_uid), p_prop, t.pf(p_uid, p_prop, p_file))
$$;
create or replace function t.pfbook(p_id text, p_by text, p_prop text, p_part text) returns text language sql as $$
  select format($q$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'books', '%s',
                 '{"title": "%s", "addedBy": "%s", "proposal": "%s", "parts": [{"id": "%s", "from": 1, "to": 10}], "status": "planned", "wirds": []}')$q$,
                p_id, p_prop, t.v(p_by), p_prop, p_part)
$$;
begin;
select t.login('B');
select t.lives($$select t.pfup('B', 'pb4', 'f.pdf', 1000)$$, 'B13-2: (setup) B uploads pb4''s file');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb4', t.pfdoc('B', 'pb4', 'f.pdf')::jsonb)$$, 'B13-2: (setup) B suggests pb4 with it');
select t.lives($$select t.pfup('B', 'pb5', 'f.pdf', 1000)$$, 'B13-2: (setup) B uploads pb5''s file');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb5', t.pfdoc('B', 'pb5', 'f.pdf')::jsonb)$$, 'B13-2: (setup) B suggests pb5 with it');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb6', '{"by": "%s", "title": "pb6", "votes": {}}')$$, t.v('B')), 'B13-2: (setup) B suggests pb6, no file');
commit;
begin;
select t.login('E');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pe2', '{"by": "%s", "title": "pe2", "votes": {}}')$$, t.v('E')), 'B13-2: (setup) E suggests pe2, no file');
commit;
begin;
select t.login('D');
select t.throws(t.pfbook('bkX', 'E', 'pb4', t.pf('B', 'pb4', 'f.pdf')), '42501', 'B13-2: an admin cannot name anyone but the suggester as the adder');
select t.throws(t.pfbook('bkX', 'D', 'pb6', t.pf('B', 'pb5', 'f.pdf')), '42501', 'B13-2: a book cannot take another suggestion''s file');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'books', 'bkX',
                  '{"title": "x", "addedBy": "%s", "parts": [{"id": "%s"}], "wirds": []}')$$, t.v('D'), t.pf('B', 'pb5', 'f.pdf')),
                '42501', 'B13-2: … nor a book naming no suggestion');
select t.lives(t.pfbook('bk4', 'B', 'pb4', t.pf('B', 'pb4', 'f.pdf')), 'B13-2: «اقبله»: the admin writes the book from the file, the suggester its adder');
select t.is((select data ->> 'chosen' from docs where circle_id = t.id('cPF') and col = 'proposals' and id = 'pb4'), 'bk4', 'B13-2: … the suggestion is chosen in the same write');
select t.is((select data -> 'ok' ->> 'by' from docs where circle_id = t.id('cPF') and col = 'proposals' and id = 'pb4'), t.v('D'), 'B13-2: … and accepted, by the admin');
select t.ok((select data -> 'ok' ->> 'at' from docs where circle_id = t.id('cPF') and col = 'proposals' and id = 'pb4') ~ '^\d{4}-\d\d-\d\dT', 'B13-2: … with its time');
select t.throws(t.pfbook('bk4b', 'B', 'pb4', t.pf('B', 'pb4', 'f.pdf')), '42501', 'B13-2: once its book is there, no second book from it');
commit;
begin;
select t.login('E');
select t.is(t.pfsees(t.pf('B', 'pb4', 'f.pdf')), 1, 'B13-2: every member reads the published book''s file');
select t.is(t.pfsees(t.pf('B', 'pb5', 'f.pdf')), 0, 'B13-2: … not a file still waiting');
commit;
begin; select t.login('D'); select t.lives(format($$select doc_merge(t.id('cPF'), 'proposals', 'pe2', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('D')), 'B13-2: (setup) the admin accepts pe2'); commit;
begin;
select t.login('E');
select t.throws(t.pfbook('bkE', 'E', 'pe2', t.pf('B', 'pb5', 'f.pdf')), '42501', 'B13-2: a member with an accepted suggestion cannot publish someone else''s waiting file');
commit;
begin;
select t.login('B');
select t.lives($$select doc_merge(t.id('cPF'), 'books', 'bk4', '{"status": "reading", "wirds": [{"id": "w1", "due": "2026-12-20"}]}')$$, 'B13-2: the suggester plans the published book (its adder)');
commit;
-- (council b1214) a book's adder cannot point their book at someone's waiting suggestion to open its file
begin;
select t.login('E');
select t.lives($$select t.pfup('E', 'pe3', 'f.pdf', 1000)$$, 'B13-2: (setup) E uploads pe3''s file');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pe3', t.pfdoc('E', 'pe3', 'f.pdf')::jsonb)$$, 'B13-2: (setup) E suggests pe3 with it');
commit;
begin;
select t.login('B');
select t.throws(format($$select doc_merge(t.id('cPF'), 'books', 'bk4', '{"proposal": "pe3", "parts": [{"id": "%s", "from": 1, "to": 10}]}')$$, t.pf('E', 'pe3', 'f.pdf')),
                '42501', 'B13-2: the adder cannot re-point their book at a waiting suggestion and its file');
select t.throws($$select doc_merge(t.id('cPF'), 'books', 'bk4', '{"proposal": "pe3"}')$$, '42501', 'B13-2: … nor change the suggestion a book came from');
select t.lives(format($$select doc_merge(t.id('cPF'), 'books', 'bk4', '{"parts": [{"id": "%s", "from": 1, "to": 12}]}')$$, t.pf('B', 'pb4', 'f.pdf')),
               'B13-2: … while changing its parts with its own suggestion''s file still works');
commit;
begin;
select t.login('D');
select t.throws(format($$select doc_merge(t.id('cPF'), 'books', 'bk4', '{"proposal": "pe3", "parts": [{"id": "%s", "from": 1, "to": 10}]}')$$, t.pf('E', 'pe3', 'f.pdf')),
                '42501', 'B13-2: … not even an admin');
commit;
begin;
select t.login('E');
select t.is(t.pfsees(t.pf('E', 'pe3', 'f.pdf')), 1, 'B13-2: (check) the suggester still reads their waiting file');
commit;
begin;
select t.login('B');
select t.is(t.pfsees(t.pf('E', 'pe3', 'f.pdf')), 0, 'B13-2: … and the others still don''t');
commit;
-- a book takes only a file its suggestion names, not another file left in the same folder
begin;
select t.login('B');
select t.lives($$select t.pfup('B', 'pb12', 'a.pdf', 1000)$$, 'B13-2: (setup) B uploads pb12''s file');
select t.lives($$select t.pfup('B', 'pb12', 'b.pdf', 1000)$$, 'B13-2: (setup) … and a second file into the same folder');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb12', t.pfdoc('B', 'pb12', 'a.pdf')::jsonb)$$, 'B13-2: (setup) B suggests pb12 naming a.pdf');
commit;
begin;
select t.login('D');
select t.throws(t.pfbook('bk12', 'B', 'pb12', t.pf('B', 'pb12', 'b.pdf')), '42501', 'B13-2: the book cannot take a file its suggestion does not name');
commit;
-- … nor a file that is gone (deleted while the suggestion stayed)
delete from storage.objects where bucket_id = 'books' and name = t.pf('B', 'pb12', 'a.pdf');
begin;
select t.login('D');
select t.throws(t.pfbook('bk12', 'B', 'pb12', t.pf('B', 'pb12', 'a.pdf')), '42501', 'B13-2: … nor a file that is no longer there');
commit;
delete from storage.objects where bucket_id = 'books' and name like t.v('cPF') || '/prop/%' and (name like '%/pb12/%' or name like '%/pe3/%');
update docs set deleted = true where circle_id = t.id('cPF') and col = 'proposals' and id in ('pb12', 'pe3');
-- an older admin app accepts without publishing (only `ok`): the suggester (or an admin) publishes it from the file
begin; select t.login('D'); select t.lives(format($$select doc_merge(t.id('cPF'), 'proposals', 'pb5', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('D')), 'B13-2: (setup) an older admin app accepts pb5 only'); commit;
begin;
select t.login('B');
select t.lives(t.pfbook('bk5', 'B', 'pb5', t.pf('B', 'pb5', 'f.pdf')), 'B13-2: the suggester publishes their accepted suggestion from its file');
select t.is((select data ->> 'chosen' from docs where circle_id = t.id('cPF') and col = 'proposals' and id = 'pb5'), 'bk5', 'B13-2: … chosen with it');
select t.is((select data -> 'ok' ->> 'at' from docs where circle_id = t.id('cPF') and col = 'proposals' and id = 'pb5'), 'x', 'B13-2: … its acceptance untouched');
commit;

-- ---------------------------------------------------------------------
-- B13-3: «مش دلوقتي» or a deleted suggestion deletes its file; the owner's sweep finds what's left
-- ---------------------------------------------------------------------
begin;
select t.login('B');
select t.lives($$select t.pfup('B', 'pb7', 'f.pdf', 1000)$$, 'B13-3: (setup) B uploads pb7''s file');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb7', t.pfdoc('B', 'pb7', 'f.pdf')::jsonb)$$, 'B13-3: (setup) B suggests pb7 with it');
select t.lives($$select t.pfup('B', 'pb8', 'f.pdf', 1000)$$, 'B13-3: (setup) B uploads pb8''s file');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb8', t.pfdoc('B', 'pb8', 'f.pdf')::jsonb)$$, 'B13-3: (setup) B suggests pb8 with it');
select t.lives($$select t.pfup('B', 'pb9', 'f.pdf', 1000)$$, 'B13-3: (setup) B uploads pb9''s file (never saved: a lost suggestion)');
select t.lives($$select t.pfup('B', 'pb10', 'f.pdf', 1000)$$, 'B13-3: (setup) … and pb10''s, just now');
commit;
begin;
select t.login('E');
delete from storage.objects where bucket_id = 'books' and name = t.pf('B', 'pb7', 'f.pdf');
commit;
select t.is(t.pfsees(t.pf('B', 'pb7', 'f.pdf')), 1, 'B13-3: another plain member cannot delete a suggestion''s file');
begin;
select t.login('D');
select t.lives(format($$select doc_merge(t.id('cPF'), 'proposals', 'pb7', '{"no": {"by": "%s", "at": "x"}, "chosen": "no"}')$$, t.v('D')), 'B13-3: «مش دلوقتي» on pb7');
select t.lives($$delete from storage.objects where bucket_id = 'books' and name = t.pf('B', 'pb7', 'f.pdf')$$, 'B13-3: … and the admin deletes its file');
commit;
select t.is(t.pfsees(t.pf('B', 'pb7', 'f.pdf')), 0, 'B13-3: … gone from storage');
begin;
select t.login('B');
select t.lives($$delete from storage.objects where bucket_id = 'books' and name = t.pf('B', 'pb3', 'ok.pdf')$$, 'B13-3: the suggester deletes their own file');
commit;
select t.is(t.pfsees(t.pf('B', 'pb3', 'ok.pdf')), 0, 'B13-3: … gone from storage');
-- left behind: pb8 turned down by an older app (its file stays), pb9 never saved; all but pb10 an hour old
begin; select t.login('A'); select t.lives(format($$select doc_merge(t.id('cPF'), 'proposals', 'pb8', '{"chosen": "no", "no": {"by": "%s", "at": "x"}}')$$, t.v('A')), 'B13-3: (setup) pb8 turned down, its file left'); commit;
update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'books' and name like t.v('cPF') || '/prop/%' and name not like '%/pb10/%';
begin;
select t.login('A');
select t.is((select array_agg(x ->> 'name' order by x ->> 'name') from jsonb_array_elements(prop_files_stray(t.id('cPF'))) x),
            array[t.pf('B', 'pb8', 'f.pdf'), t.pf('B', 'pb9', 'f.pdf')],
            'B13-3: the sweep lists a turned-down suggestion''s file and one no suggestion names, not a waiting one, a published one or a new one');
select t.is((prop_files_stray(t.id('cPF')) -> 0 ->> 'size')::int, 1000, 'B13-3: … with their sizes');
select t.lives($$delete from storage.objects where bucket_id = 'books' and name = t.pf('B', 'pb8', 'f.pdf')$$, 'B13-3: the owner deletes them');
commit;
begin; select t.login('D'); select t.lives($$select prop_files_stray(t.id('cPF'))$$, 'B13-3: an admin may list them too'); commit;
begin; select t.login('E'); select t.throws($$select prop_files_stray(t.id('cPF'))$$, '42501', 'B13-3: a plain member may not'); commit;

-- ---------------------------------------------------------------------
-- B13-4: B1-8b's upload after acceptance only for a suggestion that came without its file
-- ---------------------------------------------------------------------
-- (the server can't tell which suggestion an upload is for: a member with any accepted suggestion without its file
-- may upload; so pb2 — B's, accepted in B13-1's setup — gets its book first)
begin;
select t.login('B');
select t.lives($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cPF') || '/b2.pdf', t.id('B'), '{"size": 1000}')$$,
               'B13-4: one accepted without a file: the suggester uploads it (B1-8b)');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'books', 'bk2',
                 '{"title": "pb2", "addedBy": "%s", "proposal": "pb2", "parts": [{"id": "%s"}], "wirds": []}')$$, t.v('B'), t.v('cPF') || '/b2.pdf'),
               'B13-4: … and adds its book');
select t.lives($$select t.pfup('B', 'pb11', 'f.pdf', 1000)$$, 'B13-4: (setup) B uploads pb11''s file');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cPF'), 'proposals', 'pb11', t.pfdoc('B', 'pb11', 'f.pdf')::jsonb)$$, 'B13-4: (setup) B suggests pb11 with it');
commit;
begin; select t.login('D'); select t.lives(format($$select doc_merge(t.id('cPF'), 'proposals', 'pb11', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('D')), 'B13-4: (setup) pb11 accepted (an older app: only ok)'); commit;
begin;
select t.login('B');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cPF') || '/b11.pdf', t.id('B'), '{"size": 1000}')$$,
                '42501', 'B13-4: an accepted suggestion with its file opens no second upload');
select t.lives(t.pfbook('bk11', 'B', 'pb11', t.pf('B', 'pb11', 'f.pdf')), 'B13-4: … it is published from its file');
commit;
