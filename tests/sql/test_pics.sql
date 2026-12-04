-- =====================================================================
-- Pictures (supabase/migrations/20261204000000_pics.sql): the private bucket 'pics' and its policies, the
-- daily cap and the two budgets, pics_usage / pics_files, the docs guard of col 'pics', and the re-created
-- author guard (a message's `pics`). Runs after test.sql (schema t, users A–D).
-- Cast: A owns cQ, B is a member who adds book bk1 (and bkGone), D is an admin, K and M are plain members,
-- C is an outsider. M also carries the daily cap. cQ2 (A owner, B member) holds the 200 MB / 50 MB budgets.
-- L owns cU, used for pics_usage / pics_files.
-- =====================================================================

\set K '00000000-0000-4000-8000-0000000000b1'
\set L '00000000-0000-4000-8000-0000000000b2'
\set M '00000000-0000-4000-8000-0000000000b3'
insert into auth.users (id, email) values (:'K', 'k@test'), (:'L', 'l@test'), (:'M', 'm@test');
insert into t.vars values ('K', :'K'), ('L', :'L'), ('M', :'M');

-- '<circle>/<book>/<uid>/<file>' and '<circle>/private/<uid>/pics/<file>'
create function t.pc(p_c text, p_b text, p_who text, p_f text) returns text language sql stable as $$
  select t.v(p_c) || '/' || p_b || '/' || t.v(p_who) || '/' || p_f
$$;
create function t.pp(p_c text, p_who text, p_f text) returns text language sql stable as $$
  select t.v(p_c) || '/private/' || t.v(p_who) || '/pics/' || p_f
$$;
-- an upload as the logged-in user, the way Storage writes the row (owner + metadata.size)
create function t.pic_up(p_name text, p_size bigint default 1000) returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('pics', p_name, auth.uid(), jsonb_build_object('size', p_size))
$$;
-- a pics doc of cQ as the app writes it
create function t.pd(p_b text, p_who text, p_id text, p_extra jsonb default '{}') returns jsonb language sql stable as $$
  select jsonb_build_object('b', p_b, 'by', t.v(p_who), 'at', '2026-12-04T10:00:00Z',
                            'path', t.pc('cQ', p_b, p_who, p_id || '.webp'), 'th', t.pc('cQ', p_b, p_who, p_id || '_t.webp'),
                            'w', 1200, 'h', 900, 'kb', 180, 'pl', '{"k": "book"}'::jsonb) || p_extra
$$;
-- a message of cQ with pictures
create function t.md(p_who text, p_b text, p_pics jsonb, p_extra jsonb default '{}') returns jsonb language sql stable as $$
  select jsonb_build_object('by', t.v(p_who), 'b', p_b, 'text', 'look', 'at', '2026-12-04T10:00:00Z', 'pics', p_pics) || p_extra
$$;
-- objects visible to the logged-in user
create function t.seen(p_name text) returns bigint language sql stable as $$
  select count(*) from storage.objects where bucket_id = 'pics' and name = p_name
$$;
grant execute on all functions in schema t to public;

select t.ok(exists (select 1 from storage.buckets where id = 'pics' and public = false and file_size_limit = 2097152
                     and allowed_mime_types = '{image/webp,image/jpeg,image/png}'),
            'pics: (structure) private pics bucket (2 MB, webp/jpeg/png)');

-- ---------------------------------------------------------------------
-- setup
-- ---------------------------------------------------------------------
begin;
select t.login('A');
select t.set('cQ', c.id::text) from create_circle('pics') c;
commit;
select t.set('codeQ', invite_code) from circles where id = t.id('cQ');
begin; select t.login('B'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics: (setup) B joins cQ'); commit;
begin; select t.login('D'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics: (setup) D joins cQ'); commit;
begin; select t.login('K'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics: (setup) K joins cQ'); commit;
begin; select t.login('M'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics: (setup) M joins cQ'); commit;
begin;
select t.login('A');
select t.lives($$select set_member_role(t.id('cQ'), t.id('D'), 'admin')$$, 'pics: (setup) D becomes admin');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'books', 'bkA', '{"title": "A''s", "addedBy": "%s"}')$$, t.v('A')),
               'pics: (setup) A adds bkA');
commit;
begin;
select t.login('B');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'books', 'bk1', '{"title": "B''s", "addedBy": "%s"}')$$, t.v('B')),
               'pics: (setup) B adds bk1');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'books', 'bkGone', '{"title": "soon gone", "addedBy": "%s"}')$$, t.v('B')),
               'pics: (setup) B adds bkGone');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'books', 'bk..x', '{"title": "dots", "addedBy": "%s"}')$$, t.v('B')),
               'pics: (setup) B adds a book whose id has two dots');
commit;

-- =====================================================================
-- 1. storage paths, upload and read
-- =====================================================================
begin;
select t.login('K');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic-01.webp'), 1000)$$, 'pics upload: K, a circle picture in their own folder of a live book');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic-01_t.webp'), 100)$$, 'pics upload: … and its thumbnail');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic-02.jpg'), 1000)$$, 'pics upload: a .jpg');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic-03.png'), 1000)$$, 'pics upload: a .png');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic-07.webp'), 1000)$$, 'pics upload: (setup) kpic-07');
select t.lives($$select t.pic_up(t.pc('cQ', 'bkA', 'K', 'kpic-10.webp'), 1000)$$, 'pics upload: K on A''s book');
select t.lives($$select t.pic_up(t.pc('cQ', 'bkGone', 'K', 'kgone-1.webp'), 1000)$$, 'pics upload: (setup) K on bkGone');
select t.lives($$select t.pic_up(t.pp('cQ', 'K', 'kpriv-1.webp'), 500)$$, 'pics upload: a private picture in their own folder');
select t.lives($$select t.pic_up(t.pp('cQ', 'K', 'kpriv-1_t.webp'), 50)$$, 'pics upload: … and its thumbnail');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic-04.gif'))$$, '42501', 'pics upload: a wrong extension is refused');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic-04.webp.exe'))$$, '42501', 'pics upload: … a second extension too');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'ab.webp'))$$, '42501', 'pics upload: a too-short id is refused');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kpic 04.webp'))$$, '42501', 'pics upload: a space in the name is refused');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk..x', 'K', 'kpic-04.webp'))$$, '42501', 'pics upload: ''..'' in the path is refused (even on a live book)');
select t.throws($$select t.pic_up(t.v('cQ') || '/bk1/../bk1/' || t.v('K') || '/kpic-04.webp')$$, '42501', 'pics upload: a ''..'' segment is refused');
select t.throws($$select t.pic_up(t.v('cQ') || '/bk1/kpic-04.webp')$$, '42501', 'pics upload: no uid folder (too shallow) is refused');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'sub/kpic-04.webp'))$$, '42501', 'pics upload: a deeper folder is refused');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'B', 'kpic-04.webp'))$$, '42501', 'pics upload: someone else''s folder is refused');
select t.throws($$select t.pic_up(t.v('cQ') || '/bk1/' || upper(t.v('K')) || '/kpic-04.webp')$$, '42501', 'pics upload: the uid must be exact (lower case)');
select t.throws($$select t.pic_up(t.pc('cQ', 'bkNone', 'K', 'kpic-04.webp'))$$, '42501', 'pics upload: a missing book is refused');
select t.throws($$select t.pic_up(t.pp('cQ', 'B', 'kpic-04.webp'))$$, '42501', 'pics upload: someone else''s private folder is refused');
select t.throws($$select t.pic_up(t.v('cQ') || '/private/' || t.v('K') || '/kpic-04.webp')$$, '42501', 'pics upload: a private picture outside pics/ is refused');
select t.throws($$select t.pic_up(t.v('cQ') || '/private/' || t.v('K') || '/other/kpic-04.webp')$$, '42501', 'pics upload: … or in another private sub-folder');
select t.throws($$select t.pic_up(t.v('cC') || '/bk1/' || t.v('K') || '/kpic-04.webp')$$, '42501', 'pics upload: not in a circle you are not in');
select t.throws($$select t.pic_up('not-a-uuid/bk1/' || t.v('K') || '/kpic-04.webp')$$, '42501', 'pics upload: not under a non-circle folder');
select t.is(t.affected($$update storage.objects set metadata = '{"size": 1}' where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'K', 'kpic-01.webp')$$),
            0::bigint, 'pics upload: a picture''s row cannot be updated (no UPDATE policy)');
commit;

begin;
select t.login('B');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'B', 'bpic-01.webp'), 1000)$$, 'pics upload: (setup) B on bk1');
select t.lives($$select t.pic_up(t.pc('cQ', 'bkA', 'B', 'bpic-02.webp'), 1000)$$, 'pics upload: (setup) B on bkA');
select t.lives($$select t.pic_up(t.pc('cQ', 'bkGone', 'B', 'bgone-1.webp'), 1000)$$, 'pics upload: (setup) B on bkGone');
commit;
begin;
select t.login('A');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'A', 'apic-01.webp'), 1000)$$, 'pics upload: (setup) the owner on B''s book');
commit;

begin;
select t.login('C');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'C', 'cpic-01.webp'))$$, '42501', 'pics upload: an outsider cannot upload into the circle');
select t.throws($$select t.pic_up(t.pp('cQ', 'C', 'cpic-01.webp'))$$, '42501', 'pics upload: … nor into a private folder of it');
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name like t.v('cQ') || '/%'), 0::bigint,
            'pics read: an outsider sees none of the circle''s pictures');
commit;

begin;
select t.login('B');
select t.is(t.seen(t.pc('cQ', 'bk1', 'K', 'kpic-01.webp')), 1::bigint, 'pics read: a member reads another member''s circle picture');
select t.is(t.seen(t.pc('cQ', 'bk1', 'K', 'kpic-01_t.webp')), 1::bigint, 'pics read: … and its thumbnail');
select t.is(t.seen(t.pp('cQ', 'K', 'kpriv-1.webp')), 0::bigint, 'pics read: a member cannot read someone''s private picture');
commit;
begin;
select t.login('A');
select t.is(t.seen(t.pp('cQ', 'K', 'kpriv-1.webp')), 0::bigint, 'pics read: not even the circle''s owner reads a private picture');
commit;
begin;
select t.login('D');
select t.is(t.seen(t.pp('cQ', 'K', 'kpriv-1.webp')), 0::bigint, 'pics read: … nor an admin');
commit;
begin;
select t.login('K');
select t.is(t.seen(t.pp('cQ', 'K', 'kpriv-1.webp')), 1::bigint, 'pics read: the owner of a private picture reads it');
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name like t.v('cQ') || '/%'), 13::bigint,
            'pics read: K sees the circle''s 11 files and their own 2 private files');
commit;

-- =====================================================================
-- 2. delete (book still live)
-- =====================================================================
begin;
select t.login('K');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'B', 'bpic-01.webp')$$), 0::bigint,
            'pics delete: a plain member cannot delete another''s picture');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bkGone', 'B', 'bgone-1.webp')$$), 0::bigint,
            'pics delete: … not on a live book either (bkGone, still there)');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'K', 'kpic-01_t.webp')$$), 1::bigint,
            'pics delete: the uploader deletes their own');
commit;
begin;
select t.login('B');  -- the adder of bk1
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'K', 'kpic-07.webp')$$), 1::bigint,
            'pics delete: the book''s adder deletes a member''s picture in that book');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'A', 'apic-01.webp')$$), 1::bigint,
            'pics delete: … the owner''s too');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bkA', 'K', 'kpic-10.webp')$$), 0::bigint,
            'pics delete: … but not in someone else''s book');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pp('cQ', 'K', 'kpriv-1.webp')$$), 0::bigint,
            'pics delete: a member cannot delete someone''s private picture');
commit;
begin;
select t.login('A');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bkA', 'B', 'bpic-02.webp')$$), 1::bigint,
            'pics delete: the owner deletes a member''s picture');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pp('cQ', 'K', 'kpriv-1.webp')$$), 0::bigint,
            'pics delete: the owner cannot delete a private picture');
commit;
begin;
select t.login('D');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'K', 'kpic-02.jpg')$$), 1::bigint,
            'pics delete: an admin deletes a member''s picture');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pp('cQ', 'K', 'kpriv-1_t.webp')$$), 0::bigint,
            'pics delete: an admin cannot delete a private picture');
commit;
begin;
select t.login('C');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name like t.v('cQ') || '/%'$$), 0::bigint,
            'pics delete: an outsider deletes nothing');
commit;
begin;
select t.login('K');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pp('cQ', 'K', 'kpriv-1_t.webp')$$), 1::bigint,
            'pics delete: the owner of a private picture deletes it');
commit;

-- =====================================================================
-- 3. col 'pics': the docs guard
-- =====================================================================
begin;
select t.login('K');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0001', t.pd('bk1', 'K', 'pk-0001'))$$,
               'pics doc: K posts a picture in their own name');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0002', t.pd('bkA', 'K', 'pk-0002'))$$,
               'pics doc: (setup) K on bkA');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0004', t.pd('bkA', 'K', 'pk-0004'))$$,
               'pics doc: (setup) pk-0004');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0005', t.pd('bkA', 'K', 'pk-0005'))$$,
               'pics doc: (setup) pk-0005');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pg-0001', t.pd('bkGone', 'K', 'pg-0001'))$$,
               'pics doc: (setup) K on bkGone');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad1', t.pd('bk1', 'B', 'px-bad1'))$$, '42501',
                'pics doc: not in someone else''s name');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad2',
                  t.pd('bk1', 'K', 'px-bad2') - 'by')$$, '42501', 'pics doc: not without a name');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad3', t.pd('bkNone', 'K', 'px-bad3'))$$, '42501',
                'pics doc: not on a missing book');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad4', t.pd('bk1', 'K', 'px-bad4') - 'b')$$, '42501',
                'pics doc: not without a book');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad5',
                  t.pd('bk1', 'K', 'px-bad5', jsonb_build_object('path', t.pc('cQ', 'bk1', 'B', 'px-bad5.webp'))))$$, '42501',
                'pics doc: the file must be in your own folder');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad6',
                  t.pd('bk1', 'K', 'px-bad6', jsonb_build_object('th', t.pc('cQ', 'bk1', 'B', 'px-bad6_t.webp'))))$$, '42501',
                'pics doc: … the thumbnail too');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad7',
                  t.pd('bk1', 'K', 'px-bad7', jsonb_build_object('path', t.pc('cQ', 'bkA', 'K', 'px-bad7.webp'))))$$, '42501',
                'pics doc: the file must be in the folder of the picture''s book');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad8',
                  t.pd('bk1', 'K', 'px-bad8', jsonb_build_object('th', t.pc('cQ', 'bk1', 'K', 'px-bad8_t.gif'))))$$, '42501',
                'pics doc: a bad file name is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad9',
                  t.pd('bk1', 'K', 'px-bad9', jsonb_build_object('path', t.pc('cQ', 'bk1', 'K', 'sub/px-bad9.webp'))))$$, '42501',
                'pics doc: a deeper path is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad10',
                  t.pd('bk1', 'K', 'px-bad10', '{"path": 5}'))$$, '42501', 'pics doc: a path that is not a string is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad11',
                  t.pd('bk1', 'K', 'px-bad11') - 'th')$$, '42501', 'pics doc: a thumbnail is required');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'px-bad12',
                  t.pd('bk1', 'K', 'px-bad12', jsonb_build_object('path', t.pp('cQ', 'K', 'px-bad12.webp'))))$$, '42501',
                'pics doc: a private file is not a circle picture');
-- places
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-0001',
                 t.pd('bk1', 'K', 'pl-0001', '{"pl": {"k": "p", "from": 3, "to": 5}}'))$$, 'pics doc: a place of pages');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-0002',
                 t.pd('bk1', 'K', 'pl-0002', '{"pl": {"k": "w", "wid": "w3", "from": 3, "to": 3}}'))$$, 'pics doc: a portion''s place');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-0003',
                 t.pd('bk1', 'K', 'pl-0003', '{"pl": {"k": "r", "from": 7, "to": 9, "of": {"t": "x", "y": 0.2}}}'))$$, 'pics doc: a range with of');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-0004',
                 t.pd('bk1', 'K', 'pl-0004', '{"pl": {"k": "r", "from": 7, "to": 9}}'))$$, 'pics doc: a range without of');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad1',
                  t.pd('bk1', 'K', 'pl-bad1', '{"pl": {"k": "p", "from": 5, "to": 3}}'))$$, '22023', 'pics doc: a place with from > to is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad2',
                  t.pd('bk1', 'K', 'pl-bad2', '{"pl": {"k": "p", "from": 1.5, "to": 3}}'))$$, '22023', 'pics doc: a non-integer page is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad3',
                  t.pd('bk1', 'K', 'pl-bad3', '{"pl": {"k": "p", "from": "3", "to": 3}}'))$$, '22023', 'pics doc: a page as a string is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad4',
                  t.pd('bk1', 'K', 'pl-bad4', '{"pl": {"k": "w", "from": 3, "to": 4}}'))$$, '22023', 'pics doc: a portion place without wid is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad5',
                  t.pd('bk1', 'K', 'pl-bad5', '{"pl": {"k": "z", "from": 3, "to": 4}}'))$$, '22023', 'pics doc: an unknown kind of place is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad6',
                  t.pd('bk1', 'K', 'pl-bad6') - 'pl')$$, '22023', 'pics doc: a place is required');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad7',
                  t.pd('bk1', 'K', 'pl-bad7', '{"pl": {"k": "p", "from": 0, "to": 3}}'))$$, '22023', 'pics doc: page 0 is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad8',
                  t.pd('bk1', 'K', 'pl-bad8', '{"pl": {"k": "r", "from": 1, "to": 2, "of": "x"}}'))$$, '22023', 'pics doc: a range''s of must be an object');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-bad9',
                  t.pd('bk1', 'K', 'pl-bad9', '{"pl": "book"}'))$$, '22023', 'pics doc: a place that is not an object is refused');
-- pin on insert
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-bad1',
                  t.pd('bk1', 'K', 'pn-bad1', '{"pin": true}'))$$, '42501', 'pics doc: a plain member cannot pin on posting');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-0001',
                 t.pd('bk1', 'K', 'pn-0001', '{"pin": false}'))$$, 'pics doc: pin false is fine');
commit;

begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-0002',
                 t.pd('bk1', 'B', 'pn-0002', '{"pin": "2026-12-04T10:00:00Z"}'))$$, 'pics doc: the book''s adder pins on posting');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-bad2',
                  t.pd('bkA', 'B', 'pn-bad2', '{"pin": true}'))$$, '42501', 'pics doc: … but not on someone else''s book');
commit;
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-0003',
                 t.pd('bk1', 'A', 'pn-0003', '{"pin": true}'))$$, 'pics doc: the owner pins on posting');
commit;
begin;
select t.login('D');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-0004',
                 t.pd('bkA', 'D', 'pn-0004', '{"pin": true}'))$$, 'pics doc: an admin pins on posting');
commit;
begin;
select t.login('M');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0003', t.pd('bk1', 'M', 'pk-0003'))$$,
               'pics doc: (setup) M on bk1');
commit;
begin;
select t.login('C');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pc-0001', t.pd('bk1', 'C', 'pc-0001'))$$, '42501',
                'pics doc: an outsider cannot post');
commit;

-- updates
begin;
select t.login('K');  -- the author
select t.lives($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"cap": "a nice page"}')$$, 'pics doc: the author changes the caption');
select t.lives($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"pl": {"k": "p", "from": 2, "to": 2}}')$$, 'pics doc: the author changes the place');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"pl": {"k": "p", "from": 2, "to": 1}}')$$, '22023',
                'pics doc: … but not to a bad place');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"pin": true}')$$, '42501', 'pics doc: a plain author cannot pin');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', jsonb_build_object('path', t.pc('cQ', 'bk1', 'K', 'kpic-03.png')))$$, '42501',
                'pics doc: the path never changes');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', jsonb_build_object('th', t.pc('cQ', 'bk1', 'K', 'kpic-03.png')))$$, '42501',
                'pics doc: the thumbnail never changes');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"b": "bkA"}')$$, '42501', 'pics doc: the book never changes');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"msg": "mk-9"}')$$, '42501', 'pics doc: the message never changes');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"w": 10}')$$, '42501', 'pics doc: the size never changes');
select t.throws(format($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"by": "%s"}')$$, t.v('B')), '42501', 'pics doc: who posted never changes');
select t.throws($$update docs set id = 'pk-0001b' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'$$, '42501',
                'pics doc: a picture cannot move to another id');
select t.throws($$update docs set col = 'notes' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'$$, '42501',
                'pics doc: … nor to another collection');
commit;
begin;
select t.login('B');  -- bk1's adder
select t.lives($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"pl": {"k": "book"}}')$$, 'pics doc: the book''s adder changes the place');
select t.lives($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"pin": true}')$$, 'pics doc: the book''s adder pins');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"cap": "mine now"}')$$, '42501', 'pics doc: … but cannot change the caption');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', '{"pin": true}')$$, '42501', 'pics doc: no pin on someone else''s book');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', '{"pl": {"k": "p", "from": 1, "to": 1}}')$$, '42501',
                'pics doc: … nor a place');
commit;
begin;
select t.login('A');  -- owner
select t.lives($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', '{"pin": true, "pl": {"k": "p", "from": 4, "to": 6}}')$$,
               'pics doc: the owner changes pin and place');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', '{"cap": "owner says"}')$$, '42501', 'pics doc: the owner cannot change the caption');
select t.throws(format($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', '{"by": "%s"}')$$, t.v('A')), '42501', 'pics doc: … nor who posted');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', jsonb_build_object('path', t.pc('cQ', 'bkA', 'K', 'other-1.webp')))$$, '42501',
                'pics doc: … nor the path');
commit;
begin;
select t.login('D');  -- admin
select t.lives($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', '{"pin": false}')$$, 'pics doc: an admin unpins');
commit;
begin;
select t.login('M');  -- plain member, not the author
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"pl": {"k": "p", "from": 1, "to": 1}}')$$, '42501', 'pics doc: a plain member cannot change the place');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"cap": "x"}')$$, '42501', 'pics doc: … nor the caption');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"pin": false}')$$, '42501', 'pics doc: … nor the pin');
select t.is((select data -> 'pl' ->> 'k' from docs where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'), 'book',
            'pics doc: the place is as the adder left it');
select t.is((select data ->> 'cap' from docs where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'), 'a nice page',
            'pics doc: the caption is as the author left it');
commit;

-- deletes
begin;
select t.login('M');
select t.throws($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0002'$$, '42501',
                'pics doc: a plain member cannot delete someone else''s');
commit;
begin;
select t.login('K');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0002'$$), 1::bigint,
            'pics doc: the author deletes their own');
commit;
begin;
select t.login('M');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0002', t.pd('bkA', 'K', 'pk-0002'))
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$), '42501',
                'pics doc: a deleted id cannot come back in someone else''s name');
commit;
begin;
select t.login('K');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0002', t.pd('bkA', 'K', 'pk-0002', '{"pl": {"k": "p", "from": 9, "to": 1}}'))
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, '22023',
                'pics doc: a deleted id written again is checked like a new one');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0002', t.pd('bkA', 'K', 'pk-0002'))
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$,
               'pics doc: … and in your own name it comes back');
commit;
begin;
select t.login('B');  -- bk1's adder deletes M's picture in bk1
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0003'$$), 1::bigint,
            'pics doc: the book''s adder deletes a member''s picture');
select t.throws($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0004'$$, '42501',
                'pics doc: … but not in someone else''s book');
commit;
begin;
select t.login('A');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0004'$$), 1::bigint,
            'pics doc: the owner deletes a member''s picture');
commit;
begin;
select t.login('D');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0005'$$), 1::bigint,
            'pics doc: an admin deletes a member''s picture');
commit;

-- =====================================================================
-- 4. msgs: a message's pictures
-- =====================================================================
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pb-0001', t.pd('bk1', 'B', 'pb-0001', '{"msg": "mk-2"}'))$$,
               'msg pics: (setup) B''s picture for mk-2');
commit;
begin;
select t.login('K');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'pics', id, t.pd('bk1', 'K', id, jsonb_build_object('msg', m))
                   from (values ('pm-0001', 'mk-1'), ('pm-0002', 'mk-1'), ('pm-0003', 'mk-other'), ('pm-0004', 'mk-4')) v (id, m)$$,
               'msg pics: (setup) K''s pictures');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pm-0005', t.pd('bkA', 'K', 'pm-0005', '{"msg": "mk-5"}'))$$,
               'msg pics: (setup) K''s picture on bkA');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'pics', 'px-' || lpad(g::text, 4, '0'), t.pd('bk1', 'K', 'px-' || lpad(g::text, 4, '0'), '{"msg": "mk-6"}')
                   from generate_series(1, 11) g$$,
               'msg pics: (setup) 11 pictures for mk-6');
select t.lives($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pm-0004'$$,
               'msg pics: (setup) K deletes pm-0004');

select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-2', t.md('K', 'bk1', '["pb-0001"]'))$$, '42501',
                'msg pics: not someone else''s picture');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-3', t.md('K', 'bk1', '["pm-0003"]'))$$, '42501',
                'msg pics: not a picture made for another message');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-4', t.md('K', 'bk1', '["pm-0004"]'))$$, '42501',
                'msg pics: not a deleted picture');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-5', t.md('K', 'bk1', '["pm-0005"]'))$$, '42501',
                'msg pics: not a picture of another book');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-1', t.md('K', 'bk1', '["pm-0001", "pm-nope"]'))$$, '42501',
                'msg pics: not a picture that does not exist');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6',
                  t.md('K', 'bk1', (select jsonb_agg('px-' || lpad(g::text, 4, '0')) from generate_series(1, 11) g)))$$, '42501',
                'msg pics: not 11 pictures');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6', t.md('K', 'bk1', '["px-0001", "px-0001"]'))$$, '42501',
                'msg pics: no duplicates');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6', t.md('K', 'bk1', '"px-0001"'))$$, '42501',
                'msg pics: pics must be an array');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6', t.md('K', 'bk1', '[]'))$$, '42501',
                'msg pics: not an empty list');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6', t.md('K', 'bk1', '[1]'))$$, '42501',
                'msg pics: ids are strings');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6',
                  t.md('K', 'bk1', (select jsonb_agg('px-' || lpad(g::text, 4, '0')) from generate_series(1, 10) g)) - 'b')$$, '42501',
                'msg pics: a message with pictures names its book');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6',
                 t.md('K', 'bk1', (select jsonb_agg('px-' || lpad(g::text, 4, '0')) from generate_series(1, 10) g)))$$,
               'msg pics: 10 pictures pass');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-1', t.md('K', 'bk1', '["pm-0001", "pm-0002"]'))$$,
               'msg pics: K sends a message with their own two pictures');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-n', t.md('K', 'bk1', 'null'))$$,
               'msg pics: pics null is the same as none');
-- once sent
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"pics": ["pm-0001"]}')$$, '42501', 'msg pics: the author cannot change the pictures');
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"pics": null}')$$, '42501', 'msg pics: … nor drop them');
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mk-n', '{"pics": ["pm-0003"]}')$$, '42501', 'msg pics: … nor add them later');
select t.lives($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"text": "look, edited", "edited": "x"}')$$, 'msg pics: the author still edits the text');
select t.lives($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"pt": {"p": 3}}')$$, 'msg pics: … and pt');
commit;
begin;
select t.login('B');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-7', t.md('K', 'bk1', '["pm-0003"]'))$$), '42501',
                'msg pics: not in someone else''s name');
select t.lives(format($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"react": {"❤️": {"%s": true}}}')$$, t.v('B')), 'msg pics: B reacts to K''s message');
select t.throws(format($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"react": {"❤️": {"%s": true}}}')$$, t.v('K')), '42501',
                'msg pics: … not in K''s name');
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"text": "hacked"}')$$, '42501', 'msg pics: B cannot edit K''s message');
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"pics": ["pb-0001"]}')$$, '42501', 'msg pics: B cannot change its pictures');
select t.throws($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mk-1'$$, '42501',
                'msg pics: B cannot delete K''s message');
commit;
begin;
select t.login('K');
select t.is((select data from docs where circle_id = t.id('cQ') and col = 'msgs' and id = 'mk-1') - 'at',
            jsonb_build_object('by', t.v('K'), 'b', 'bk1', 'text', 'look, edited', 'edited', 'x', 'pt', '{"p": 3}'::jsonb,
                               'pics', '["pm-0001", "pm-0002"]'::jsonb, 'react', jsonb_build_object('❤️', jsonb_build_object(t.v('B'), true))),
            'msg pics: the message is as K and B left it');
commit;
begin;
select t.login('A');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mk-1'$$), 1::bigint,
            'msg pics: the owner deletes K''s message');
commit;
begin;
select t.login('D');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mk-6'$$), 1::bigint,
            'msg pics: an admin deletes K''s message');
commit;
begin;
select t.login('B');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-1', t.md('K', 'bk1', '["pm-0001", "pm-0002"]'))
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, '42501',
                'msg pics: a deleted id cannot come back in someone else''s name');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-1', t.md('B', 'bk1', '["pm-0001", "pm-0002"]'))
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, '42501',
                'msg pics: … nor in your own name with someone else''s pictures');
commit;
begin;
select t.login('K');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-1', t.md('K', 'bk1', '["pm-0001", "pm-0002"]'))
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$,
               'msg pics: the author writes a deleted id again with its pictures');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6', t.md('K', 'bk1', '["pm-0003"]'))
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, '42501',
                'msg pics: a deleted id written again has its pictures checked');
commit;

-- a message without pictures, as before
begin;
select t.login('K');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mp-1', '{"by": "%s", "text": "hi", "react": {}}')$$, t.v('K')),
               'msgs: a message without pictures (or a book)');
select t.lives($$select doc_merge(t.id('cQ'), 'msgs', 'mp-1', '{"text": "hi!", "edited": "x"}')$$, 'msgs: the author edits it');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mp-2', '{"by": "%s", "text": "forged"}')$$, t.v('B')), '42501',
                'msgs: not in someone else''s name');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mp-3', '{"text": "no author (older app)"}')$$,
               'msgs: a message without by still passes');
commit;
begin;
select t.login('B');
select t.lives(format($$select doc_merge(t.id('cQ'), 'msgs', 'mp-1', '{"react": {"🔥": {"%s": true}}}')$$, t.v('B')), 'msgs: B reacts');
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mp-1', '{"text": "hacked"}')$$, '42501', 'msgs: B cannot edit K''s message');
select t.throws($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mp-1'$$, '42501',
                'msgs: B cannot delete K''s message');
commit;
begin;
select t.login('K');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mp-1'$$), 1::bigint,
            'msgs: the author deletes their own');
commit;
begin;
select t.login('B');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mp-1', '{"by": "%s", "text": "back"}')
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, t.v('K')), '42501',
                'msgs: a deleted id cannot come back in someone else''s name (no pictures)');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mp-1', '{"by": "%s", "text": "mine now"}')
                 on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, t.v('B')),
               'msgs: … in your own name it is a new message');
commit;

-- =====================================================================
-- 5. the book is gone: its leftovers
-- =====================================================================
begin;
select t.login('B');
select t.lives($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'books' and id = 'bkGone'$$,
               'pics gone: (setup) B removes bkGone');
commit;
begin;
select t.login('K');
select t.throws($$select t.pic_up(t.pc('cQ', 'bkGone', 'K', 'kgone-2.webp'))$$, '42501', 'pics gone: no upload on a deleted book');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pg-0002', t.pd('bkGone', 'K', 'pg-0002'))$$, '42501',
                'pics gone: no picture doc on a deleted book');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bkGone', 'B', 'bgone-1.webp')$$), 1::bigint,
            'pics gone: any member deletes the leftover files of a deleted book');
commit;
begin;
select t.login('M');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bkGone', 'K', 'kgone-1.webp')$$), 1::bigint,
            'pics gone: … whoever uploaded them');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pg-0001'$$), 1::bigint,
            'pics gone: any member deletes a picture doc of a deleted book');
commit;
begin;
select t.login('C');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name like t.v('cQ') || '/bkGone/%'$$), 0::bigint,
            'pics gone: an outsider deletes nothing, even of a deleted book');
commit;

-- =====================================================================
-- 6. the daily cap (M, Cairo's day)
-- =====================================================================
begin;
select t.login('M');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-' || lpad(g::text, 3, '0') || '.webp'), 10) from generate_series(1, 29) g$$,
               'pics cap: 29 full pictures today');
select t.lives($$select t.pic_up(t.pp('cQ', 'M', 'cap-p01.webp'), 10)$$, 'pics cap: a private one makes 30');
select t.is((select (pics_usage(t.id('cQ')) ->> 'today')::int), 30, 'pics cap: pics_usage says 30 today');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-031.webp'), 10)$$, '42501', 'pics cap: the 31st full picture is refused');
select t.throws($$select t.pic_up(t.pp('cQ', 'M', 'cap-p02.webp'), 10)$$, '42501', 'pics cap: … a private one too');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-031.jpg'), 10)$$, '42501', 'pics cap: … in any format');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-' || lpad(g::text, 3, '0') || '_t.webp'), 1) from generate_series(1, 29) g$$,
               'pics cap: thumbnails don''t count toward the 30 (59 files)');
select t.lives($$select t.pic_up(t.pp('cQ', 'M', 'cap-p01_t.webp'), 1)$$, 'pics cap: the 60th file');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-030_t.webp'), 1)$$, '42501', 'pics cap: the 61st file of the day is refused');
select t.is((select (pics_usage(t.id('cQ')) ->> 'today')::int), 30, 'pics cap: thumbnails are not in today''s count');
commit;
begin;
select t.login('K');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kcap-01.webp'), 10)$$, 'pics cap: the cap is per member (K still uploads)');
commit;
-- yesterday's don't count (as the maintenance user, outside the login)
update storage.objects set created_at = public.pic_day_start() - interval '1 hour'
 where bucket_id = 'pics' and name like t.pc('cQ', 'bk1', 'M', 'cap-00%');   -- cap-001..009 and their thumbnails
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name like '%/' || t.v('M') || '/%'
              and created_at < public.pic_day_start()), 18::bigint, 'pics cap: (setup) 9 pictures and 9 thumbnails moved to yesterday');
begin;
select t.login('M');
select t.is((select (pics_usage(t.id('cQ')) ->> 'today')::int), 21, 'pics cap: yesterday''s pictures leave today''s count');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-040.webp'), 10)$$, 'pics cap: so a new full picture passes again');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-040_t.webp'), 1)$$, 'pics cap: … and its thumbnail');
select t.is((select (pics_usage(t.id('cQ')) ->> 'today')::int), 22, 'pics cap: 22 today');
commit;
-- the day starts at midnight in Cairo
select t.is(public.pic_day_start(), (date_trunc('day', now() at time zone 'Africa/Cairo')) at time zone 'Africa/Cairo',
            'pics cap: the day starts at midnight in Cairo');

-- =====================================================================
-- 7. the circle's 200 MB and the private 50 MB
-- =====================================================================
begin;
select t.login('A');
select t.set('cQ2', c.id::text) from create_circle('pics budget') c;
commit;
select t.set('codeQ2', invite_code) from circles where id = t.id('cQ2');
begin; select t.login('B'); select t.lives($$select join_circle(t.v('codeQ2'))$$, 'pics budget: (setup) B joins cQ2'); commit;
begin;
select t.login('A');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'books', 'bq', '{"title": "q", "addedBy": "%s"}')$$, t.v('A')),
               'pics budget: (setup) A adds bq');
commit;
begin;
select t.login('B');
select t.lives($$select t.pic_up(t.pc('cQ2', 'bq', 'B', 'big-001.webp'), 209715000)$$, 'pics budget: a big file that fits');
select t.throws($$select t.pic_up(t.pc('cQ2', 'bq', 'B', 'big-002.webp'), 300)$$, '42501', 'pics budget: a file past the circle''s 200 MB is refused');
select t.lives($$select t.pic_up(t.pc('cQ2', 'bq', 'B', 'big-002.webp'), 200)$$, 'pics budget: a file that just fits passes (200 MB exactly)');
select t.throws($$select t.pic_up(t.pc('cQ2', 'bq', 'B', 'big-002_t.webp'), 1)$$, '42501', 'pics budget: a full circle takes no more, thumbnails neither');
commit;
begin;
select t.login('A');
select t.throws($$select t.pic_up(t.pc('cQ2', 'bq', 'A', 'own-001.webp'), 1)$$, '42501', 'pics budget: the budget is the circle''s, not the member''s');
select t.lives($$select t.pic_up(t.pc('cQ', 'bkA', 'A', 'own-001.webp'), 1)$$, 'pics budget: another circle has its own budget');
commit;
begin;
select t.login('B');
select t.lives($$select t.pic_up(t.pp('cQ2', 'B', 'priv-001.webp'), 52428000)$$, 'pics budget: private pictures have their own budget (the circle is full)');
select t.throws($$select t.pic_up(t.pp('cQ2', 'B', 'priv-002.webp'), 1000)$$, '42501', 'pics budget: a private file past 50 MB is refused');
select t.lives($$select t.pic_up(t.pp('cQ2', 'B', 'priv-002.webp'), 800)$$, 'pics budget: a private file that just fits passes (50 MB exactly)');
select t.throws($$select t.pic_up(t.pp('cQ', 'B', 'priv-003.webp'), 1)$$, '42501', 'pics budget: the private budget is the member''s, in every circle');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'B', 'bpic-09.webp'), 1000)$$, 'pics budget: a full private budget leaves circle pictures alone');
select t.is(pics_usage(t.id('cQ2')) - 'today', '{"bytes": 209715200, "max": 209715200, "mine": 52428800, "mineMax": 52428800, "dayMax": 30}'::jsonb,
            'pics budget: pics_usage shows both budgets full');
commit;
begin;
select t.login('K');
select t.lives($$select t.pic_up(t.pp('cQ', 'K', 'kpriv-2.webp'), 1000)$$, 'pics budget: another member''s private budget is separate');
commit;
-- a file whose size Storage has not written yet counts as 0
begin;
select t.login('A');
select t.lives($$insert into storage.objects (bucket_id, name, owner, metadata) values ('pics', t.pc('cQ', 'bkA', 'A', 'own-002.webp'), auth.uid(), null)$$,
               'pics budget: a file without a size yet passes (counted as 0)');
commit;

-- =====================================================================
-- 8. pics_usage and pics_files (L owns cU)
-- =====================================================================
begin;
select t.login('L');
select t.set('cU', c.id::text) from create_circle('pics usage') c;
commit;
select t.set('codeU', invite_code) from circles where id = t.id('cU');
begin; select t.login('A'); select t.lives($$select join_circle(t.v('codeU'))$$, 'pics usage: (setup) A joins cU'); commit;
begin;
select t.login('L');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'books', 'bu', '{"title": "u", "addedBy": "%s"}')$$, t.v('L')),
               'pics usage: (setup) L adds bu');
select t.lives($$select t.pic_up(n, s) from (values
                   (t.pc('cU', 'bu', 'L', 'u-0001.webp'), 100), (t.pc('cU', 'bu', 'L', 'u-0001_t.webp'), 10),
                   (t.pc('cU', 'bu', 'L', 'u-0002.webp'), 200), (t.pc('cU', 'bu', 'L', 'u-0002_t.webp'), 20),
                   (t.pp('cU', 'L', 'u-0003.webp'), 500), (t.pp('cU', 'L', 'u-0003_t.webp'), 50)) v (n, s)$$,
               'pics usage: (setup) L uploads 2 circle and 1 private picture');
select t.is(pics_usage(t.id('cU')), '{"bytes": 330, "max": 209715200, "mine": 550, "mineMax": 52428800, "today": 3, "dayMax": 30}'::jsonb,
            'pics usage: bytes (circle only), mine (private), today (full pictures, private included)');
commit;
update storage.objects set created_at = public.pic_day_start() - interval '1 hour'
 where bucket_id = 'pics' and name = t.pc('cU', 'bu', 'L', 'u-0002.webp');
begin;
select t.login('L');
select t.is(pics_usage(t.id('cU')) -> 'today', '2'::jsonb, 'pics usage: yesterday''s picture leaves today');
select t.is(pics_usage(t.id('cU')) -> 'bytes', '330'::jsonb, 'pics usage: … but still counts in the budget');
select t.is((select count(*) from jsonb_to_recordset(pics_files(t.id('cU'))) as f(name text, size bigint, created_at timestamptz)), 4::bigint, 'pics files: the owner lists the circle''s 4 files (no private ones)');
select t.is((select sum(size) from jsonb_to_recordset(pics_files(t.id('cU'))) as f(name text, size bigint, created_at timestamptz)), 330::numeric, 'pics files: … with their sizes');
select t.is((select array_agg(name order by name) from jsonb_to_recordset(pics_files(t.id('cU'))) as f(name text, size bigint, created_at timestamptz) where name like '%/private/%'), null::text[],
            'pics files: private files are left out');
select t.is((select name from jsonb_to_recordset(pics_files(t.id('cU'))) as f(name text, size bigint, created_at timestamptz) order by created_at limit 1), t.pc('cU', 'bu', 'L', 'u-0002.webp'),
            'pics files: oldest first');
commit;
begin;
select t.login('A');  -- a plain member of cU
select t.is(pics_usage(t.id('cU')) - 'today', '{"bytes": 330, "max": 209715200, "mine": 0, "mineMax": 52428800, "dayMax": 30}'::jsonb,
            'pics usage: a member sees the circle''s bytes and their own private total');
select t.throws($$select * from jsonb_to_recordset(pics_files(t.id('cU'))) as f(name text, size bigint, created_at timestamptz)$$, '42501', 'pics files: a plain member cannot list');
commit;
begin;
select t.login('C');
select t.throws($$select pics_usage(t.id('cU'))$$, '42501', 'pics usage: an outsider is refused');
select t.throws($$select * from jsonb_to_recordset(pics_files(t.id('cU'))) as f(name text, size bigint, created_at timestamptz)$$, '42501', 'pics files: an outsider is refused');
commit;
begin;
select t.login('L');
select t.lives($$select set_member_role(t.id('cU'), t.id('A'), 'admin')$$, 'pics usage: (setup) A becomes admin of cU');
commit;
begin;
select t.login('A');
select t.is((select count(*) from jsonb_to_recordset(pics_files(t.id('cU'))) as f(name text, size bigint, created_at timestamptz)), 4::bigint, 'pics files: an admin lists');
select t.is((select count(*) from jsonb_to_recordset(pics_files(t.id('cQ'))) as f(name text, size bigint, created_at timestamptz) where name like '%/private/%'), 0::bigint, 'pics files: the owner of cQ sees no private files');
select t.ok((select count(*) from jsonb_to_recordset(pics_files(t.id('cQ'))) as f(name text, size bigint, created_at timestamptz)) > 0, 'pics files: … but the circle''s pictures');
commit;
begin;
select t.login('B');
select t.throws($$select * from jsonb_to_recordset(pics_files(t.id('cQ'))) as f(name text, size bigint, created_at timestamptz)$$, '42501', 'pics files: the book''s adder (a plain member) cannot list');
commit;
begin;
select t.login('anon');
select t.throws($$select pics_usage(t.id('cU'))$$, '42501', 'pics usage: not for anon');
commit;

-- =====================================================================
-- 9. regression: the author guard's older rules, in cQ
-- =====================================================================
begin;
select t.login('K');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'notes', 'rn-1',
                 '{"by": "%s", "text": "K''s note", "likes": {}, "replies": {}}')$$, t.v('K')), 'regression: K posts a note');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'proposals', 'rp-1',
                 '{"by": "%s", "title": "A book", "votes": {}}')$$, t.v('K')), 'regression: K suggests a book');
commit;
begin;
select t.login('B');
select t.lives(format($$select doc_merge(t.id('cQ'), 'notes', 'rn-1', '{"likes": {"%s": "x"}, "rx": {"%s": "😂"}}')$$, t.v('B'), t.v('B')),
               'regression: B likes and reacts to K''s note');
select t.throws(format($$select doc_merge(t.id('cQ'), 'notes', 'rn-1', '{"rx": {"%s": "😂"}}')$$, t.v('M')), '42501',
                'regression: not a reaction in M''s name');
select t.lives(format($$select doc_merge(t.id('cQ'), 'notes', 'rn-1', '{"replies": {"r1": {"by": "%s", "text": "yes"}}, "rrx": {"r1": {"%s": "🔥"}}}')$$, t.v('B'), t.v('B')),
               'regression: B replies and reacts to a reply');
select t.throws(format($$select doc_merge(t.id('cQ'), 'notes', 'rn-1', '{"replies": {"r2": {"by": "%s", "text": "fake"}}}')$$, t.v('M')), '42501',
                'regression: not a reply in M''s name');
select t.throws($$select doc_merge(t.id('cQ'), 'notes', 'rn-1', '{"text": "hacked"}')$$, '42501', 'regression: B cannot edit K''s note');
select t.lives(format($$select doc_merge(t.id('cQ'), 'proposals', 'rp-1', '{"votes": {"%s": "x"}}')$$, t.v('B')), 'regression: B votes');
select t.throws(format($$select doc_merge(t.id('cQ'), 'proposals', 'rp-1', '{"votes": {"%s": "x"}}')$$, t.v('K')), '42501',
                'regression: not a vote in K''s name');
commit;
begin;
select t.login('K');
select t.throws(format($$select doc_merge(t.id('cQ'), 'notes', 'rn-1', '{"likes": {"%s": null}}')$$, t.v('B')), '42501',
                'regression: the author cannot remove B''s like');
select t.lives($$select doc_merge(t.id('cQ'), 'notes', 'rn-1', '{"text": "K''s note, edited"}')$$, 'regression: the author edits the note');
commit;
begin;
select t.login('D');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'notes' and id = 'rn-1'$$), 1::bigint,
            'regression: an admin deletes a member''s note');
commit;
