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
