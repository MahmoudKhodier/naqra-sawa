-- =====================================================================
-- notes63 B2 (supabase/migrations/20261212010000_asks.sql): col 'asks' (requests from members to the admins) and
-- table pace_votes + pace_tally (the anonymous «الورد تقيل؟»). Runs after test.sql.
-- Cast: A owns cK, B (a member) added book bB, D is an admin, E is a plain member, C is an outsider.
-- =====================================================================

begin;
select t.login('A');
select t.set('cK', c.id::text) from create_circle('asks') c;
commit;
select t.set('codeK', invite_code) from circles where id = t.id('cK');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeK'))$$, 'asks: (setup) B joins cK');
select set_config('role', 'supabase_admin', true), set_config('request.jwt.claim.sub', '', true); -- as the service: a plain member no longer adds books (notes63 B1-7)
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'books', 'bB', '{"title": "كتاب ب", "addedBy": "%s"}')$$, t.v('B')),
               'asks: (setup) B adds book bB');
commit;
begin;
select t.login('D');
select t.lives($$select join_circle(t.v('codeK'))$$, 'asks: (setup) D joins cK');
commit;
begin;
select t.login('E');
select t.lives($$select join_circle(t.v('codeK'))$$, 'asks: (setup) E joins cK');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'notes', 'nE', '{"b": "bB", "kind": "note", "text": "حلوة", "by": "%s"}')$$, t.v('E')),
               'asks: (setup) E writes note nE');
commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cK'), t.id('D'), 'admin')$$, 'asks: (setup) D becomes admin');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'books', 'bA', '{"title": "كتاب أ", "addedBy": "%s"}')$$, t.v('A')),
               'asks: (setup) A adds book bA');
commit;

-- ---------- asking ----------
begin;
select t.login('E');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k1',
                 '{"k": "more", "b": "bB", "w": "w3", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: a member asks for a day more');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k2',
                 '{"k": "more", "b": "bB", "w": "w4", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')), '42501',
                'asks: … one open request per member, kind and book');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k2',
                 '{"k": "more", "b": "bA", "w": "w1", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: … another book is another request');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k3',
                 '{"k": "heavy", "b": "bB", "w": "w3", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: … and another kind too');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "off", "d": "2026-12-20", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('B')), '42501',
                'asks: never in someone else''s name');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "off", "d": "2026-12-20", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "yes"}')$$, t.v('E')), '42501',
                'asks: a request starts open');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "off", "d": "2026-12-20", "by": "%s", "st": "open", "ans": {"by": "%s", "at": "x"}}')$$, t.v('E'), t.v('E')), '42501',
                'asks: … unanswered');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "nuke", "by": "%s", "st": "open"}')$$, t.v('E')), '42501',
                'asks: only the kinds there are');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "off", "d": "soon", "by": "%s", "st": "open"}')$$, t.v('E')), '42501',
                'asks: a day off needs a real date');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "more", "b": "gone", "w": "w1", "by": "%s", "st": "open"}')$$, t.v('E')), '42501',
                'asks: a book request needs a book of the circle');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "page", "b": "bB", "p": 7, "r": "miss", "note": "%s", "by": "%s", "st": "open"}')$$, repeat('x', 301), t.v('E')), '42501',
                'asks: a note of 300 letters at most');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k4',
                 '{"k": "off", "d": "2026-12-20", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: a day off for every book (no b)');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k5',
                 '{"k": "off", "d": "2026-12-21", "b": "bB", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: … and one for one book');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k6',
                 '{"k": "page", "b": "bB", "p": 7, "r": "blur", "note": "مش واضحة", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: a page report');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k7',
                 '{"k": "pin", "nid": "nope", "b": "bB", "by": "%s", "st": "open"}')$$, t.v('E')), '42501',
                'asks: a pin request needs a note of the circle');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k7',
                 '{"k": "pin", "nid": "nE", "b": "bB", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: a pin nomination');
commit;
begin;
select t.login('C');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'kc',
                 '{"k": "off", "d": "2026-12-20", "by": "%s", "st": "open"}')$$, t.v('C')), '42501',
                'asks: an outsider cannot ask');
select t.is((select count(*) from docs where circle_id = t.id('cK') and col = 'asks'), 0::bigint,
            'asks: … nor sees any');
commit;

-- ---------- the requester ----------
begin;
select t.login('E');
select t.lives($$select doc_merge(t.id('cK'), 'asks', 'k6', '{"note": "ناقصة نصها"}')$$, 'asks: the requester changes their note');
select t.throws($$select doc_merge(t.id('cK'), 'asks', 'k6', '{"p": 8}')$$, '42501', 'asks: … not the page');
select t.throws($$select doc_merge(t.id('cK'), 'asks', 'k6', '{"b": "bA"}')$$, '42501', 'asks: … nor the book');
select t.throws($$select doc_merge(t.id('cK'), 'asks', 'k6', '{"k": "heavy"}')$$, '42501', 'asks: … nor the kind');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k6', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('E')), '42501',
                'asks: … nor grants it');
select t.lives($$select doc_merge(t.id('cK'), 'asks', 'k2', '{"st": "gone"}')$$, 'asks: the requester withdraws one');
select t.throws($$select doc_merge(t.id('cK'), 'asks', 'k2', '{"st": "open"}')$$, '42501', 'asks: … which stays withdrawn');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cK'), 'asks', 'k8',
                 '{"k": "more", "b": "bA", "w": "w2", "by": "%s", "at": "2026-12-11T10:00:00Z", "st": "open"}')$$, t.v('E')),
               'asks: after withdrawing, the same kind and book may be asked again');
commit;

-- ---------- answering ----------
begin;
select t.login('B');  -- bB's adder: answers bB's book requests, not the circle's
select t.lives(format($$select doc_merge(t.id('cK'), 'asks', 'k1', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')),
               'asks: the book''s adder grants a day more');
select t.lives(format($$select doc_merge(t.id('cK'), 'asks', 'k6', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')),
               'asks: … and marks a page report fixed');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k8', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')), '42501',
                'asks: … not another book''s');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k4', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')), '42501',
                'asks: … nor a day off');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k5', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')), '42501',
                'asks: … not even a day off for their own book');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k7', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')), '42501',
                'asks: … nor a pin');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k3', '{"st": "no", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('D')), '42501',
                'asks: an answer is in your own name');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k3', '{"st": "no", "w": "w9", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')), '42501',
                'asks: an answer changes nothing else');
select t.throws(format($$select doc_merge(t.id('cK'), 'asks', 'k3', '{"st": "gone", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('B')), '42501',
                'asks: an answer is yes or no');
select t.lives(format($$select doc_merge(t.id('cK'), 'asks', 'k3', '{"st": "no", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z", "why": "الأسبوع الجاي"}}')$$, t.v('B')),
               'asks: «مش دلوقتي» with a reason');
commit;
begin;
select t.login('D');  -- admin
select t.lives(format($$select doc_merge(t.id('cK'), 'asks', 'k4', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('D')),
               'asks: an admin grants a day off');
select t.lives(format($$select doc_merge(t.id('cK'), 'asks', 'k7', '{"st": "no", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('D')),
               'asks: … and answers a pin');
select t.lives(format($$select doc_merge(t.id('cK'), 'asks', 'k8', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('D')),
               'asks: … and any book''s request');
commit;
begin;
select t.login('A');  -- owner
select t.lives(format($$select doc_merge(t.id('cK'), 'asks', 'k5', '{"st": "yes", "ans": {"by": "%s", "at": "2026-12-11T11:00:00Z"}}')$$, t.v('A')),
               'asks: the owner grants a day off for one book');
commit;
begin;
select t.login('E');
select t.throws($$select doc_merge(t.id('cK'), 'asks', 'k1', '{"st": "gone"}')$$, '42501', 'asks: an answered request is not withdrawn');
select t.is((select data ->> 'st' from docs where circle_id = t.id('cK') and col = 'asks' and id = 'k3'), 'no', 'asks: the requester reads the answer');
select t.is((select data -> 'ans' ->> 'why' from docs where circle_id = t.id('cK') and col = 'asks' and id = 'k3'), 'الأسبوع الجاي', 'asks: … with its reason');
select t.lives($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cK'), 'asks', 'k3', '{}', true)
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = true$$,
               'asks: the requester deletes their own');
commit;
begin;
select t.login('B');
select t.throws($$insert into docs (circle_id, col, id, data, deleted) values (t.id('cK'), 'asks', 'k6', '{}', true)
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = true$$, '42501',
                'asks: a planner who is not an admin does not delete one');
commit;

-- ---------- pace_votes ----------
select t.set('wk', (((now() at time zone 'Africa/Cairo')::date) - 1)::text);
begin;
select t.login('E');
select t.lives($$insert into pace_votes (circle_id, book, wk, v) values (t.id('cK'), 'bB', t.v('wk')::date, 3)$$, 'pace: a member answers');
select t.lives($$insert into pace_votes (circle_id, book, wk, v) values (t.id('cK'), 'bB', t.v('wk')::date, 2)
                 on conflict (circle_id, book, wk, uid) do update set v = excluded.v, at = now()$$, 'pace: … and changes the answer');
select t.throws(format($$insert into pace_votes (circle_id, book, wk, uid, v) values (t.id('cK'), 'bB', t.v('wk')::date, '%s', 3)$$, t.v('B')), '42501',
                'pace: never in someone else''s name');
select t.throws($$insert into pace_votes (circle_id, book, wk, v) values (t.id('cK'), 'gone', t.v('wk')::date, 3)$$, '42501',
                'pace: a book of the circle');
select t.throws($$insert into pace_votes (circle_id, book, wk, v) values (t.id('cK'), 'bB', '2025-01-04', 3)$$, '42501',
                'pace: a week near today');
select t.throws($$insert into pace_votes (circle_id, book, wk, v) values (t.id('cK'), 'bA', t.v('wk')::date, 7)$$, '23514',
                'pace: 1, 2 or 3');
select t.throws($$select pace_tally(t.id('cK'), 'bB')$$, '42501', 'pace: a plain member sees no tally');
commit;
begin;
select t.login('B');
select t.is(pace_tally(t.id('cK'), 'bB'), jsonb_build_object('wk', t.v('wk'), 'few', true), 'pace: one answer: no counts yet');
select t.lives($$insert into pace_votes (circle_id, book, wk, v) values (t.id('cK'), 'bB', t.v('wk')::date, 3)$$, 'pace: the adder answers too');
select t.is((select count(*) from pace_votes), 1::bigint, 'pace: a member reads only their own answer');
select t.is(pace_tally(t.id('cK'), 'bB'), jsonb_build_object('wk', t.v('wk'), 'n', 2, 'light', 0, 'ok', 1, 'heavy', 1), 'pace: two answers: the counts');
select t.throws($$select pace_tally(t.id('cK'), 'bA')$$, '42501', 'pace: … only for a book they plan');
select t.is(t.affected($$update pace_votes set v = 1 where uid <> auth.uid()$$), 0::bigint, 'pace: … and never change another''s');
select t.is(t.affected($$delete from pace_votes where uid <> auth.uid()$$), 0::bigint, 'pace: … nor delete it');
commit;
begin;
select t.login('A');  -- the owner: counts, never who
select t.is((select count(*) from pace_votes), 0::bigint, 'pace: the owner reads nobody''s answer');
select t.is(pace_tally(t.id('cK'), 'bA'), '{}'::jsonb, 'pace: no answers: {}');
select t.ok(pace_tally(t.id('cK'), 'bB') ->> 'n' = '2', 'pace: the owner sees the counts');
commit;
begin;
select t.login('C');
select t.throws($$select pace_tally(t.id('cK'), 'bB')$$, '42501', 'pace: an outsider sees no tally');
select t.throws($$insert into pace_votes (circle_id, book, wk, v) values (t.id('cK'), 'bB', t.v('wk')::date, 3)$$, '42501', 'pace: … and cannot answer');
commit;
begin;
select t.login('anon');
select t.throws($$select pace_tally(t.id('cK'), 'bB')$$, '42501', 'pace: anon cannot call the tally');
commit;
