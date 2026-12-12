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
