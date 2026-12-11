-- =====================================================================
-- notes63 B1 (supabase/migrations/20261212000000_members_guard.sql): what a plain member may still do on their own.
-- Runs after test.sql (users A–E, schema t). Cast: A owns cMG, D is an admin there, B and E are plain members,
-- C is an outsider. Setup writes that a member can no longer make (books by B) go in as the service (no login).
-- =====================================================================

begin;
select t.login('A');
select t.set('cMG', c.id::text) from create_circle('members guard') c;
commit;
select t.set('codeMG', invite_code) from circles where id = t.id('cMG');
begin; select t.login('B'); select t.lives($$select join_circle(t.v('codeMG'))$$, 'members guard: (setup) B joins cMG'); commit;
begin; select t.login('D'); select t.lives($$select join_circle(t.v('codeMG'))$$, 'members guard: (setup) D joins cMG'); commit;
begin; select t.login('E'); select t.lives($$select join_circle(t.v('codeMG'))$$, 'members guard: (setup) E joins cMG'); commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cMG'), t.id('D'), 'admin')$$, 'members guard: (setup) D becomes admin');
commit;

-- the service adds A's book bk1 (no contents yet) and B's book bkB
begin;
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bk1',
                 '{"title": "A''s book", "addedBy": "%s", "status": "reading", "wirds": [{"id": "w1", "due": "2026-12-01"}]}')$$, t.v('A')),
               'members guard: (setup) A''s book bk1');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkB',
                 '{"title": "B''s book", "addedBy": "%s", "status": "reading", "wirds": []}')$$, t.v('B')),
               'members guard: (setup) B''s book bkB');
commit;

-- ---------------------------------------------------------------------
-- B1-1: status, doneAt and toc are the planners'
-- ---------------------------------------------------------------------
begin;
select t.login('B');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"title": "A''s book (2nd ed.)", "author": "X", "lang": "ar", "cover": null}')$$,
               'B1-1: a plain member still edits the title, author, language and cover');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "planned"}')$$, '42501',
                'B1-1: a plain member cannot move a book to «الجاي»');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "done", "doneAt": "2026-12-11T10:00:00Z"}')$$, '42501',
                'B1-1: … nor to «خلّصناها» while nobody finished it');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"doneAt": "2026-12-11T10:00:00Z"}')$$, '42501',
                'B1-1: … nor set its finished date');
select t.throws($$update docs set data = data || '{"status": "done"}' where circle_id = t.id('cMG') and col = 'books' and id = 'bk1'$$, '42501',
                'B1-1: … not by a plain update either');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"toc": [{"t": "Chapter 1", "p": 1, "d": 0}]}')$$,
               'B1-1: a plain member fills an empty contents (the reader saves the file''s outline)');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"toc": [{"t": "Mine", "p": 1, "d": 0}]}')$$, '42501',
                'B1-1: … but cannot change contents already there');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"toc": null}')$$, '42501',
                'B1-1: … nor empty them');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bkB', '{"status": "planned", "toc": [{"t": "x", "p": 2}]}')$$,
               'B1-1: the adder still changes their own book''s status and contents');
commit;
begin;
select t.login('D');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "planned", "toc": [{"t": "Chapter one", "p": 1, "d": 0}]}')$$,
               'B1-1: an admin changes the status and the contents');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "reading"}')$$, 'B1-1: (setup) the admin puts it back');
commit;

-- «انقلوه على «خلّصناها»»: once everyone reading it finished it (and two at least), any member may
begin; select t.login('A'); select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'prog', 'bk1~%s',
  '{"u": "%s", "finished": "2026-12-10T10:00:00Z"}')$$, t.v('A'), t.v('A')), 'B1-1: (setup) A finished bk1'); commit;
begin;
select t.login('B');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "done", "doneAt": "2026-12-11T10:00:00Z"}')$$, '42501',
                'B1-1: one member finished is not «everyone»');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'prog', 'bk1~%s',
  '{"u": "%s", "finished": "2026-12-11T09:00:00Z", "in": 1}')$$, t.v('B'), t.v('B')), 'B1-1: (setup) B finished bk1');
commit;
begin; select t.login('E'); select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'prog', 'bk1~%s',
  '{"u": "%s", "in": "2026-12-05T10:00:00Z", "seen": [1, 2]}')$$, t.v('E'), t.v('E')), 'B1-1: (setup) E reads bk1, not finished'); commit;
begin;
select t.login('B');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "done", "doneAt": "2026-12-11T10:00:00Z"}')$$, '42501',
                'B1-1: a reader who hasn''t finished keeps it from «خلّصناها»');
commit;
begin; select t.login('E'); select t.lives($$select doc_merge(t.id('cMG'), 'prog', 'bk1~' || t.v('E'), '{"in": 0}')$$, 'B1-1: (setup) E stops reading bk1 («مش هكمّل دلوقتي»)'); commit;
begin;
select t.login('B');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "done"}')$$, '42501',
                'B1-1: «خلّصناها» needs its finished date');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "planned", "doneAt": "2026-12-11T10:00:00Z"}')$$, '42501',
                'B1-1: everyone finished opens «خلّصناها» only, not another status');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "done", "doneAt": "2026-12-11T10:00:00Z"}')$$,
               'B1-1: everyone reading it finished: a plain member moves it to «خلّصناها»');
select t.throws($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"status": "reading"}')$$, '42501',
                'B1-1: … but cannot move it back');
commit;

-- ---------------------------------------------------------------------
-- B1-2: who uploads a circle book's PDF, and the circle's 400 MB for them
-- ---------------------------------------------------------------------
select t.ok(not has_function_privilege('authenticated', 'public.book_files_bytes(uuid)', 'execute'),
            'B1-2: book_files_bytes is for the definer helpers only');
begin;
select t.login('B');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/m1.pdf', t.id('B'), '{"size": 1000}')$$,
                '42501', 'B1-2: a plain member cannot upload a circle book''s file');
select t.login('E');
select t.lives($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/private/' || t.v('E') || '/p1.pdf', t.id('E'), '{"size": 300000000}')$$,
               'B1-2: … a member''s private books are as before (and not counted)');
commit;
begin;
select t.login('D');
select t.lives($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/d1.pdf', t.id('D'), '{"size": 300000000}')$$,
               'B1-2: an admin uploads (300 MB)');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/sub/d2.pdf', t.id('D'), '{"size": 10}')$$,
                '42501', 'B1-2: only right in the circle''s folder');
select t.is((book_files_usage(t.id('cMG')) ->> 'bytes')::bigint, 300000000::bigint, 'B1-2: book_files_usage counts the circle''s book files, not private ones');
select t.is((book_files_usage(t.id('cMG')) ->> 'max')::bigint, 419430400::bigint, 'B1-2: … and says the cap (400 MB)');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/d2.pdf', t.id('D'), '{"size": 150000000}')$$,
                '42501', 'B1-2: a file that would pass 400 MB is refused');
select t.lives($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/d3.pdf', t.id('D'), '{"size": 100000000}')$$,
               'B1-2: one that fits goes up');
commit;
begin;
select t.login('A');
select t.lives($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/a9.pdf', t.id('A'), '{}')$$,
               'B1-2: (setup) a file whose size isn''t known yet (signed-URL style) slips in under the line');
commit;
-- the backstop: the circle is over 400 MB once d4 lands (as the service, past the policy)
insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/d4.pdf', t.id('D'), '{"size": 30000000}');
begin;
select t.login('A');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/a10.pdf', t.id('A'), '{}')$$,
                '42501', 'B1-2: over the line nothing goes up, even with no size');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkOver',
                  '{"title": "too much", "addedBy": "%s", "parts": [{"id": "x/d4.pdf"}]}')$$, t.v('A')), '42501',
                'B1-2: a book naming files is refused while the circle is over the cap (backstop)');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkNoFile',
                 '{"title": "no file", "addedBy": "%s", "parts": [], "wirds": []}')$$, t.v('A')),
               'B1-2: … a book without a file still goes in');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"title": "A''s book, renamed"}')$$,
               'B1-2: … and books already there still change');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'books' and name in (t.v('cMG') || '/d1.pdf', t.v('cMG') || '/d3.pdf')$$), 2::bigint,
            'B1-2: (setup) the owner deletes two files');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkOver',
                 '{"title": "fits now", "addedBy": "%s", "parts": [{"id": "x/d4.pdf"}]}')$$, t.v('A')),
               'B1-2: under the cap again, a book with a file goes in');
commit;
begin;
select t.login('C');
select t.throws($$select book_files_usage(t.id('cMG'))$$, '42501', 'B1-2: an outsider gets no numbers');
commit;

-- ---------------------------------------------------------------------
-- B1-3: col 'gone' (what a removed book earned)
-- ---------------------------------------------------------------------
-- the service adds bkG (B's, with a plan) and bkH (A's)
begin;
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkG',
                 '{"title": "G", "addedBy": "%s", "wirds": [{"id": "w1", "from": 1, "to": 10, "due": "2026-12-01"}]}')$$, t.v('B')),
               'B1-3: (setup) B''s book bkG');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkH',
                 '{"title": "H", "addedBy": "%s"}')$$, t.v('A')), 'B1-3: (setup) A''s book bkH (no plan)');
commit;
begin;
select t.login('E');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'gone', 'bkG', '{"title": "G", "wirds": [{"id": "w1", "from": 1, "to": 10, "due": "2026-12-01"}]}')$$,
                '42501', 'B1-3: a member who can''t remove the book cannot write its gone/<id>');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'gone', 'fake', '{"title": "made up", "wirds": [{"id": "w1", "from": 1, "to": 500}]}')$$,
                '42501', 'B1-3: … nor one for a book that isn''t there');
commit;
begin;
select t.login('B');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'gone', 'bkG', '{"title": "G", "wirds": [{"id": "w1", "from": 1, "to": 999}]}')$$,
                '42501', 'B1-3: the adder cannot make up portions (wirds must be the book''s)');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'gone', 'bkH', '{"title": "H", "wirds": []}')$$,
                '42501', 'B1-3: a plain member cannot write gone for someone else''s book');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'gone', 'bkG', '{"title": "G", "wirds": [{"id": "w1", "from": 1, "to": 10, "due": "2026-12-01"}], "at": "2026-12-11T10:00:00Z"}')$$,
               'B1-3: the adder writes gone/<id> with the book''s own portions (V.deleteBook)');
select t.lives($$update docs set deleted = true, data = '{}' where circle_id = t.id('cMG') and col = 'gone' and id = 'bkG'$$,
               'B1-3: … and takes it back while the book is still there (a failed removal)');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'gone', 'bkG', '{"title": "G", "wirds": [{"id": "w1", "from": 1, "to": 10, "due": "2026-12-01"}]}')
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$,
               'B1-3: (setup) written again');
select t.lives($$update docs set deleted = true, data = '{}' where circle_id = t.id('cMG') and col = 'books' and id = 'bkG'$$,
               'B1-3: (setup) B removes the book');
select t.throws($$update docs set deleted = true, data = '{}' where circle_id = t.id('cMG') and col = 'gone' and id = 'bkG'$$,
                '42501', 'B1-3: once the book is gone the adder cannot take its XP away');
select t.throws($$select doc_merge(t.id('cMG'), 'gone', 'bkG', '{"wirds": []}')$$,
                '42501', 'B1-3: … nor change it');
commit;
begin;
select t.login('E');
select t.throws($$update docs set deleted = true, data = '{}' where circle_id = t.id('cMG') and col = 'gone' and id = 'bkG'$$,
                '42501', 'B1-3: a plain member cannot delete gone/<id> (everyone''s XP on that book)');
commit;
begin;
select t.login('D');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'gone', 'bkH', '{"title": "H", "wirds": []}')$$,
               'B1-3: an admin writes gone for any live book (no plan stored = [])');
select t.lives($$update docs set deleted = true, data = '{}' where circle_id = t.id('cMG') and col = 'gone' and id = 'bkG'$$,
               'B1-3: … and may delete one');
commit;

-- ---------------------------------------------------------------------
-- B1-4: suggestions: who decides (chosen, ok, no)
-- ---------------------------------------------------------------------
begin;
select t.login('E');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pE',
                 '{"by": "%s", "title": "E''s pick", "votes": {"%s": "2026-12-11"}, "at": "2026-12-11T10:00:00Z"}')$$, t.v('E'), t.v('E')),
               'B1-4: a member suggests a book');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pE2',
                 '{"by": "%s", "title": "pre-approved", "ok": {"by": "%s", "at": "x"}}')$$, t.v('E'), t.v('E')), '42501',
                'B1-4: … but not one already accepted');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pE3',
                 '{"by": "%s", "title": "pre-chosen", "chosen": "bk1"}')$$, t.v('E')), '42501',
                'B1-4: … nor one already chosen');
commit;
begin;
select t.login('B');
select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"votes": {"%s": "2026-12-11"}}')$$, t.v('B')),
               'B1-4: another member votes');
select t.throws(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"votes": {"%s": false}}')$$, t.v('E')), '42501',
                'B1-4: … only their own vote');
select t.throws($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"chosen": "x"}')$$, '42501',
                'B1-4: a member cannot hide someone else''s suggestion (chosen)');
select t.throws(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('B')), '42501',
                'B1-4: … nor accept it');
select t.throws(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"no": {"by": "%s", "at": "x"}, "chosen": "no"}')$$, t.v('B')), '42501',
                'B1-4: … nor turn it down');
commit;
begin;
select t.login('E');
select t.throws(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('E')), '42501',
                'B1-4: the author cannot accept their own suggestion');
select t.throws($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"chosen": "bk1"}')$$, '42501',
                'B1-4: … nor mark it chosen before it is accepted');
select t.lives($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"note": "really good", "edited": "x"}')$$,
               'B1-4: the author still edits it');
commit;
begin;
select t.login('D');
select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"ok": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('D')),
               'B1-4: an admin accepts it');
commit;
begin;
select t.login('E');
select t.throws($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"ok": null}')$$, '42501', 'B1-4: the author cannot take the acceptance off');
select t.throws($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"chosen": "bk1"}')$$, '42501',
                'B1-4: accepted, the author marks it chosen only with a book made from it (bk1 isn''t)');
commit;
-- a book made from it (as the service), then the author may point chosen at it
insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkFromE', jsonb_build_object('title', 'E''s pick', 'addedBy', t.v('E'), 'proposal', 'pE'));
begin;
select t.login('E');
select t.lives($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"chosen": "bkFromE"}')$$,
               'B1-4: accepted and published: the author marks it chosen with its book');
select t.throws($$select doc_merge(t.id('cMG'), 'proposals', 'pE', '{"chosen": null}')$$, '42501',
                'B1-4: … and cannot take that back');
commit;
begin;
select t.login('A');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pA',
                 '{"by": "%s", "title": "the owner''s", "votes": {}}')$$, t.v('A')), 'B1-4: (setup) the owner suggests one');
select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pA', '{"no": {"by": "%s", "at": "x", "why": "later"}, "chosen": "no"}')$$, t.v('A')),
               'B1-4: the owner turns one down');
commit;

-- ---------------------------------------------------------------------
-- B1-6: col 'offs' (news lines of days off and plan changes) needs the right it reports
-- ---------------------------------------------------------------------
begin;
select t.login('E');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oE1',
                  '{"by": "%s", "at": "2026-12-11T10:00:00Z", "add": true, "date": "2026-12-12"}')$$, t.v('E')), '42501',
                'B1-6: a plain member cannot announce a circle day off');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oE2',
                  '{"by": "%s", "at": "x", "kind": "plan", "b": "bk1", "what": {"k": "pages", "n": 2}}')$$, t.v('E')), '42501',
                'B1-6: … nor a plan change of someone else''s book');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oE3',
                  '{"by": "%s", "at": "x", "kind": "plan", "b": "nope", "what": {"k": "off", "add": true, "date": "2026-12-12"}}')$$, t.v('E')), '42501',
                'B1-6: … nor a day off of a book that isn''t there');
commit;
begin;
select t.login('B');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oB1',
                 '{"by": "%s", "at": "x", "kind": "plan", "b": "bkB", "what": {"k": "pages", "n": 1}, "end0": "", "end1": ""}')$$, t.v('B')),
               'B1-6: the adder announces a plan change of their own book (V.savePlan)');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oB2',
                 '{"by": "%s", "at": "x", "kind": "plan", "b": "bkB", "what": {"k": "off", "add": true, "date": "2026-12-12"}}')$$, t.v('B')),
               'B1-6: … and its own day off');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oB3',
                  '{"by": "%s", "at": "x", "add": true, "wd": 5}')$$, t.v('B')), '42501',
                'B1-6: … but not a day off for the whole circle');
select t.lives($$update docs set deleted = true, data = '{}' where circle_id = t.id('cMG') and col = 'offs' and id = 'oB1'$$,
               'B1-6: the author takes their line back («رجّعها»)');
commit;
begin;
select t.login('D');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oD1',
                 '{"by": "%s", "at": "x", "add": true, "date": "2026-12-12"}')$$, t.v('D')),
               'B1-6: an admin announces a circle day off');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'offs', 'oD2',
                 '{"by": "%s", "at": "x", "kind": "plan", "b": "bk1", "what": {"k": "pages", "n": 1}}')$$, t.v('D')),
               'B1-6: … and a plan change of any book');
commit;

-- ---------------------------------------------------------------------
-- B1-7: who adds a circle book (a plain member suggests instead)
-- ---------------------------------------------------------------------
begin;
select t.login('E');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkE',
                  '{"title": "E''s", "addedBy": "%s", "parts": [], "wirds": []}')$$, t.v('E')), '42501',
                'B1-7: a plain member''s direct add is refused');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkE',
                  '{"title": "E''s", "addedBy": "%s"}') on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, t.v('E')), '42501',
                'B1-7: … by an upsert too');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkE',
                  '{"title": "E''s", "addedBy": "%s", "proposal": "pE"}')$$, t.v('E')), '42501',
                'B1-7: … naming a suggestion that already has its book doesn''t help');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkG', '{"title": "back", "addedBy": "%s"}')
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, t.v('E')), '42501',
                'B1-7: … nor bring back a removed book''s id');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'data/users/%s/my/books', 'my-e1',
                 '{"title": "mine", "pages": 10}')$$, t.v('E')),
               'B1-7: a private book is still added directly');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bk1', '{"title": "A''s book"}')$$,
               'B1-7: books already there still take a member''s details');
commit;
begin;
select t.login('D');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkD',
                 '{"title": "D''s", "addedBy": "%s", "parts": [], "wirds": []}')$$, t.v('D')),
               'B1-7: an admin adds a book');
commit;
begin;
select t.login('A');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkA2',
                 '{"title": "A''s second", "addedBy": "%s", "parts": [], "wirds": []}')$$, t.v('A')),
               'B1-7: the owner adds a book');
commit;

-- ---------------------------------------------------------------------
-- B1-8: publishing an accepted suggestion marks it, in the same write; one book per suggestion
-- ---------------------------------------------------------------------
begin;
select t.login('B');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pB',
                 '{"by": "%s", "title": "B''s pick", "votes": {}, "at": "2026-12-11T10:00:00Z"}')$$, t.v('B')), 'B1-8: (setup) B suggests pB');
commit;
begin;
select t.login('D');
select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pB', '{"ok": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('D')),
               'B1-8: the admin accepts pB');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkPB',
                 '{"title": "B''s pick", "addedBy": "%s", "proposal": "pB", "parts": [], "wirds": []}')$$, t.v('D')),
               'B1-8: the admin publishes it (the book names its suggestion)');
select t.is((select data ->> 'chosen' from docs where circle_id = t.id('cMG') and col = 'proposals' and id = 'pB'), 'bkPB',
            'B1-8: … and the suggestion is marked chosen with the book, in the same write');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkPB2',
                  '{"title": "again", "addedBy": "%s", "proposal": "pB", "parts": [], "wirds": []}')$$, t.v('D')), '42501',
                'B1-8: one suggestion makes one book at most');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkPX',
                  '{"title": "x", "addedBy": "%s", "proposal": "no-such", "parts": [], "wirds": []}')$$, t.v('D')), '42501',
                'B1-8: a book cannot name a suggestion that isn''t there');
commit;
-- a failed save marks nothing: the book is refused (the circle over its cap), the suggestion stays waiting for it
begin;
select t.login('B');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pB2',
                 '{"by": "%s", "title": "B''s second", "votes": {}}')$$, t.v('B')), 'B1-8: (setup) B suggests pB2');
commit;
begin; select t.login('A'); select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pB2', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('A')), 'B1-8: (setup) the owner accepts pB2'); commit;
insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/huge.pdf', t.id('A'), '{"size": 419430400}');
begin;
select t.login('A');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkPB3',
                  '{"title": "B''s second", "addedBy": "%s", "proposal": "pB2", "parts": [{"id": "huge"}], "wirds": []}')$$, t.v('A')), '42501',
                'B1-8: (setup) the book''s save fails');
select t.is((select data -> 'chosen' from docs where circle_id = t.id('cMG') and col = 'proposals' and id = 'pB2'), null::jsonb,
            'B1-8: … and its suggestion is not marked (no half state)');
commit;
delete from storage.objects where bucket_id = 'books' and name = t.v('cMG') || '/huge.pdf';
begin; select t.login('A'); select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pB2', '{"no": {"by": "%s", "at": "z"}, "chosen": "no"}')$$, t.v('A')), 'B1-8: (setup) the owner turns pB2 down after all'); commit;

-- ---------------------------------------------------------------------
-- B1-8b: the suggester uploads the file of their own accepted suggestion (and becomes the book's adder)
-- ---------------------------------------------------------------------
begin;
select t.login('E');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pE5',
                 '{"by": "%s", "title": "E''s fifth", "votes": {}}')$$, t.v('E')), 'B1-8b: (setup) E suggests pE5');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/e5.pdf', t.id('E'), '{"size": 1000}')$$,
                '42501', 'B1-8b: before it is accepted E cannot upload');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkE5',
                  '{"title": "E''s fifth", "addedBy": "%s", "proposal": "pE5", "parts": [], "wirds": []}')$$, t.v('E')), '42501',
                'B1-8b: … nor add its book');
commit;
begin; select t.login('D'); select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE5', '{"ok": {"by": "%s", "at": "x"}}')$$, t.v('D')), 'B1-8b: (setup) the admin accepts pE5'); commit;
begin;
select t.login('B');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/b5.pdf', t.id('B'), '{"size": 1000}')$$,
                '42501', 'B1-8b: another plain member still cannot upload');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkB5',
                  '{"title": "E''s fifth", "addedBy": "%s", "proposal": "pE5", "parts": [], "wirds": []}')$$, t.v('B')), '42501',
                'B1-8b: … nor add a book on E''s accepted suggestion');
commit;
begin;
select t.login('E');
select t.lives($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/e5.pdf', t.id('E'), '{"size": 1000}')$$,
               'B1-8b: accepted: E uploads its file');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/sub/e5.pdf', t.id('E'), '{"size": 1000}')$$,
                '42501', 'B1-8b: … only right in the circle''s folder');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkE5x',
                  '{"title": "something else", "addedBy": "%s", "parts": [], "wirds": []}')$$, t.v('E')), '42501',
                'B1-8b: … but no other book without naming it');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'books', 'bkE5',
                 '{"title": "E''s fifth", "addedBy": "%s", "proposal": "pE5", "parts": [{"id": "e5.pdf"}], "wirds": []}')$$, t.v('E')),
               'B1-8b: E adds the book of their accepted suggestion');
select t.is((select data ->> 'chosen' from docs where circle_id = t.id('cMG') and col = 'proposals' and id = 'pE5'), 'bkE5',
            'B1-8b: … the suggestion is marked chosen with it');
select t.lives($$select doc_merge(t.id('cMG'), 'books', 'bkE5', '{"wirds": [{"id": "w1", "due": "2026-12-20"}], "status": "reading"}')$$,
               'B1-8b: E is the book''s adder, so plans it');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/e6.pdf', t.id('E'), '{"size": 1000}')$$,
                '42501', 'B1-8b: once its book is there E uploads nothing more');
commit;
-- a refused suggestion opens nothing
begin;
select t.login('E');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cMG'), 'proposals', 'pE6',
                 '{"by": "%s", "title": "E''s sixth", "votes": {}}')$$, t.v('E')), 'B1-8b: (setup) E suggests pE6');
commit;
begin; select t.login('A'); select t.lives(format($$select doc_merge(t.id('cMG'), 'proposals', 'pE6', '{"ok": {"by": "%s", "at": "x"}, "no": {"by": "%s", "at": "y"}}')$$, t.v('A'), t.v('A')), 'B1-8b: (setup) accepted then turned down (no chosen)'); commit;
begin;
select t.login('E');
select t.throws($$insert into storage.objects (bucket_id, name, owner, metadata) values ('books', t.v('cMG') || '/e7.pdf', t.id('E'), '{"size": 1000}')$$,
                '42501', 'B1-8b: a turned-down suggestion uploads nothing');
commit;
