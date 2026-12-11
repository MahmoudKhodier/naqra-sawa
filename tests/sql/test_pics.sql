-- =====================================================================
-- Pictures (supabase/migrations/20261204000000_pics.sql): the private bucket 'pics' and its policies, the
-- daily cap and the two budgets, pics_usage / pics_files, the docs guard of col 'pics', and the re-created
-- author guard (a message's `pics`). Runs after test.sql (schema t, users A–D).
-- Cast: A owns cQ, B is a member who adds book bk1 (and bkGone), D is an admin, K and M are plain members,
-- C is an outsider. M also carries the daily cap. cQ2 (A owner, B member) holds the 200 MB / 50 MB budgets.
-- L owns cU, used for pics_usage / pics_files. N, O and S are plain members of cQ for the backstop (pic_admit):
-- N fills the 30 a day, O mixes circle and «صوري» pictures, S tries file names, missing files and captions.
-- =====================================================================

\set K '00000000-0000-4000-8000-0000000000b1'
\set L '00000000-0000-4000-8000-0000000000b2'
\set M '00000000-0000-4000-8000-0000000000b3'
\set N '00000000-0000-4000-8000-0000000000b4'
\set O '00000000-0000-4000-8000-0000000000b5'
\set S '00000000-0000-4000-8000-0000000000b6'
insert into auth.users (id, email) values (:'K', 'k@test'), (:'L', 'l@test'), (:'M', 'm@test'), (:'N', 'n@test'), (:'O', 'o@test'), (:'S', 's@test');
insert into t.vars values ('K', :'K'), ('L', :'L'), ('M', :'M'), ('N', :'N'), ('O', :'O'), ('S', :'S');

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
-- a file put straight into the bucket past RLS, the way Storage writes it for a signed upload URL (as the logged-in
-- user's file). Dated before today unless told otherwise, so it leaves the upload policy's day count alone.
create function t.pic_put(p_name text, p_size bigint default 1000, p_at timestamptz default null) returns void
language sql security definer as $$
  insert into storage.objects (bucket_id, name, owner, metadata, created_at)
  values ('pics', p_name, auth.uid(), jsonb_build_object('size', p_size), coalesce(p_at, public.pic_day_start() - interval '2 hours'))
  on conflict (bucket_id, name) do nothing
$$;
-- a new circle picture as the app sends it: its two files, then the doc's data ({b, by, at, path, th, …})
create function t.pdx(p_c text, p_b text, p_who text, p_id text, p_fs bigint default 1000, p_ts bigint default 100,
                      p_extra jsonb default '{}') returns jsonb language plpgsql as $$
begin
  perform t.pic_put(t.pc(p_c, p_b, p_who, p_id || '.webp'), p_fs);
  perform t.pic_put(t.pc(p_c, p_b, p_who, p_id || '_t.webp'), p_ts);
  return jsonb_build_object('b', p_b, 'by', t.v(p_who), 'at', '2026-12-04T10:00:00Z',
                            'path', t.pc(p_c, p_b, p_who, p_id || '.webp'), 'th', t.pc(p_c, p_b, p_who, p_id || '_t.webp'),
                            'w', 1200, 'h', 900, 'kb', 1, 'pl', '{"k": "book"}'::jsonb) || p_extra;
end $$;
-- … of cQ, with t.pd's data
create function t.pn(p_b text, p_who text, p_id text, p_extra jsonb default '{}') returns jsonb language plpgsql as $$
begin
  perform t.pdx('cQ', p_b, p_who, p_id);
  return t.pd(p_b, p_who, p_id, p_extra);
end $$;
-- a new «صوري» picture (data/users/<uid>/my/pics): its two files, then the doc's data
create function t.ppx(p_c text, p_who text, p_id text, p_fs bigint default 1000, p_ts bigint default 100,
                      p_extra jsonb default '{}') returns jsonb language plpgsql as $$
begin
  perform t.pic_put(t.pp(p_c, p_who, p_id || '.webp'), p_fs);
  perform t.pic_put(t.pp(p_c, p_who, p_id || '_t.webp'), p_ts);
  return jsonb_build_object('b', 'my-book1', 'by', t.v(p_who), 'at', '2026-12-04T10:00:00Z',
                            'path', t.pp(p_c, p_who, p_id || '.webp'), 'th', t.pp(p_c, p_who, p_id || '_t.webp'),
                            'w', 1200, 'h', 900, 'kb', 1, 'pl', '{"k": "book"}'::jsonb) || p_extra;
end $$;
-- the names in pics_files' lists
create function t.names(p jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(e ->> 'name' order by e ->> 'name'), '{}') from jsonb_array_elements(p) e
$$;
create function t.ids(p jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(e ->> 'id' order by e ->> 'id'), '{}') from jsonb_array_elements(p) e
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
                     and allowed_mime_types @> '{image/webp,image/jpeg,image/png}'
                     and not allowed_mime_types && '{image/gif,image/svg+xml,text/html}'),
            'pics: (structure) private pics bucket (2 MB, webp/jpeg/png; audio for voice notes: test_voice.sql)');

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
select set_config('role', 'supabase_admin', true), set_config('request.jwt.claim.sub', '', true); -- as the service: a plain member no longer adds books (notes63 B1-7)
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
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0001', t.pn('bk1', 'K', 'pk-0001'))$$,
               'pics doc: K posts a picture in their own name');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0002', t.pn('bkA', 'K', 'pk-0002'))$$,
               'pics doc: (setup) K on bkA');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0004', t.pn('bkA', 'K', 'pk-0004'))$$,
               'pics doc: (setup) pk-0004');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0005', t.pn('bkA', 'K', 'pk-0005'))$$,
               'pics doc: (setup) pk-0005');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pg-0001', t.pn('bkGone', 'K', 'pg-0001'))$$,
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
                 t.pn('bk1', 'K', 'pl-0001', '{"pl": {"k": "p", "from": 3, "to": 5}}'))$$, 'pics doc: a place of pages');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-0002',
                 t.pn('bk1', 'K', 'pl-0002', '{"pl": {"k": "w", "wid": "w3", "from": 3, "to": 3}}'))$$, 'pics doc: a portion''s place');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-0003',
                 t.pn('bk1', 'K', 'pl-0003', '{"pl": {"k": "r", "from": 7, "to": 9, "of": {"t": "x", "y": 0.2}}}'))$$, 'pics doc: a range with of');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pl-0004',
                 t.pn('bk1', 'K', 'pl-0004', '{"pl": {"k": "r", "from": 7, "to": 9}}'))$$, 'pics doc: a range without of');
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
                 t.pn('bk1', 'K', 'pn-0001', '{"pin": false}'))$$, 'pics doc: pin false is fine');
commit;

begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-0002',
                 t.pn('bk1', 'B', 'pn-0002', '{"pin": "2026-12-04T10:00:00Z"}'))$$, 'pics doc: the book''s adder pins on posting');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-bad2',
                  t.pd('bkA', 'B', 'pn-bad2', '{"pin": true}'))$$, '42501', 'pics doc: … but not on someone else''s book');
commit;
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-0003',
                 t.pn('bk1', 'A', 'pn-0003', '{"pin": true}'))$$, 'pics doc: the owner pins on posting');
commit;
begin;
select t.login('D');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pn-0004',
                 t.pn('bkA', 'D', 'pn-0004', '{"pin": true}'))$$, 'pics doc: an admin pins on posting');
commit;
begin;
select t.login('M');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0003', t.pn('bk1', 'M', 'pk-0003'))$$,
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
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pk-0002', t.pn('bkA', 'K', 'pk-0002'))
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
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pb-0001', t.pn('bk1', 'B', 'pb-0001', '{"msg": "mk-2"}'))$$,
               'msg pics: (setup) B''s picture for mk-2');
commit;
begin;
select t.login('K');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'pics', id, t.pn('bk1', 'K', id, jsonb_build_object('msg', m))
                   from (values ('pm-0001', 'mk-1'), ('pm-0002', 'mk-1'), ('pm-0003', 'mk-other'), ('pm-0004', 'mk-4')) v (id, m)$$,
               'msg pics: (setup) K''s pictures');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pm-0005', t.pn('bkA', 'K', 'pm-0005', '{"msg": "mk-5"}'))$$,
               'msg pics: (setup) K''s picture on bkA');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'pics', 'px-' || lpad(g::text, 4, '0'), t.pn('bk1', 'K', 'px-' || lpad(g::text, 4, '0'), '{"msg": "mk-6"}')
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
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mp-3', '{"text": "no author"}')$$, '42501',
                'msgs: a new message without by is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mp-3', '{"by": null, "text": "no author"}')$$, '42501',
                'msgs: … by null too');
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
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-030_t.webp'), 1)$$, '42501', 'pics cap: a thumbnail without its full file is refused');
-- the 61st file: a full file deleted gives back a full slot (29 + 1 private), not a file slot
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'M', 'cap-029.webp')$$), 1::bigint,
            'pics cap: (setup) M deletes a full file (59 files today)');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-041.webp'), 10)$$, 'pics cap: the 30th full picture again (60 files)');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'M', 'cap-041_t.webp'), 1)$$, '42501', 'pics cap: the 61st file of the day is refused');
select t.is((select (pics_usage(t.id('cQ')) ->> 'today')::int), 30, 'pics cap: thumbnails are not in today''s count');
commit;
begin;
select t.login('K');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'kcap-01.webp'), 10)$$, 'pics cap: the cap is per member (K still uploads)');
commit;
-- yesterday's don't count (as the maintenance user, outside the login)
update storage.objects set created_at = public.pic_day_start() - interval '1 hour'
 where bucket_id = 'pics' and name like t.pc('cQ', 'bk1', 'M', 'cap-00%');   -- cap-001..009 and their thumbnails
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name like '%/' || t.v('M') || '/cap-%'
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
select t.is(pics_usage(t.id('cU')), '{"bytes": 330, "max": 209715200, "mine": 550, "mineMax": 52428800, "today": 3, "dayMax": 1000000, "dayFree": true}'::jsonb,
            'pics usage: bytes (circle only), mine (private), today (full pictures, private included); the owner has no day cap');
commit;
update storage.objects set created_at = public.pic_day_start() - interval '1 hour'
 where bucket_id = 'pics' and name = t.pc('cU', 'bu', 'L', 'u-0002.webp');
begin;
select t.login('L');
select t.is(pics_usage(t.id('cU')) -> 'today', '2'::jsonb, 'pics usage: yesterday''s picture leaves today');
select t.is(pics_usage(t.id('cU')) -> 'bytes', '330'::jsonb, 'pics usage: … but still counts in the budget');
select t.is(jsonb_array_length(pics_files(t.id('cU'), 'bu') -> 'files'), 4,
            'pics files: with its book, the owner gets the book''s 4 files at any age (no private ones)');
select t.is((select sum((e ->> 'size')::bigint) from jsonb_array_elements(pics_files(t.id('cU'), 'bu') -> 'files') e), 330::numeric,
            'pics files: … with their sizes');
select t.is(pics_files(t.id('cU'), 'bu') -> 'files' -> 0 ->> 'name', t.pc('cU', 'bu', 'L', 'u-0002.webp'), 'pics files: oldest first');
select t.is(t.names(pics_files(t.id('cU')) -> 'files'), array[t.pc('cU', 'bu', 'L', 'u-0002.webp')],
            'pics files: without a book, only orphan files an hour old at least (younger ones may be a picture being sent)');
select t.is(pics_files(t.id('cU')) -> 'docs', '[]'::jsonb, 'pics files: no picture doc to remove');
select t.is(t.names(pics_files(t.id('cU'), 'private') -> 'files'), array[t.pc('cU', 'bu', 'L', 'u-0002.webp')],
            'pics files: private files are left out (even asked as a book: only the old orphan elsewhere)');
commit;
begin;
select t.login('A');  -- a plain member of cU
select t.is(pics_usage(t.id('cU')) - 'today', '{"bytes": 330, "max": 209715200, "mine": 0, "mineMax": 52428800, "dayMax": 30}'::jsonb,
            'pics usage: a member sees the circle''s bytes and their own private total');
select t.throws($$select pics_files(t.id('cU'))$$, '42501', 'pics files: a plain member cannot list');
select t.throws($$select pics_files(t.id('cU'), 'bu')$$, '42501', 'pics files: … nor with a book');
commit;
begin;
select t.login('C');
select t.throws($$select pics_usage(t.id('cU'))$$, '42501', 'pics usage: an outsider is refused');
select t.throws($$select pics_files(t.id('cU'))$$, '42501', 'pics files: an outsider is refused');
commit;
begin;
select t.login('L');
select t.lives($$select set_member_role(t.id('cU'), t.id('A'), 'admin')$$, 'pics usage: (setup) A becomes admin of cU');
commit;
begin;
select t.login('A');
select t.is(jsonb_array_length(pics_files(t.id('cU'), 'bu') -> 'files'), 4, 'pics files: an admin lists');
select t.is((select count(*) from jsonb_array_elements(pics_files(t.id('cQ')) -> 'files') e where e ->> 'name' like '%/private/%'), 0::bigint,
            'pics files: the owner of cQ sees no private files');
select t.ok(jsonb_array_length(pics_files(t.id('cQ')) -> 'files') > 0,
            'pics files: … but the circle''s pictures no live doc names (the files of deleted pictures)');
commit;
begin;
select t.login('B');
select t.throws($$select pics_files(t.id('cQ'), 'bk1')$$, '42501', 'pics files: the book''s adder (a plain member) cannot list');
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

-- =====================================================================
-- 10. a live picture is judged on its stored book, never on the `b` the caller sends
-- =====================================================================
begin;
select set_config('role', 'supabase_admin', true), set_config('request.jwt.claim.sub', '', true); -- as the service: a plain member no longer adds books (notes63 B1-7)
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'books', 'bkM', '{"title": "M''s", "addedBy": "%s"}')$$, t.v('M')),
               'pics book: (setup) M adds bkM');
select t.login('M');
select t.throws($$update docs set deleted = true, data = '{"b": "no-such-book"}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'$$, '42501',
                'pics book: a plain member cannot delete someone''s live picture by sending a made-up book');
select t.throws($$update docs set deleted = true, data = '{"b": "bkM"}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'$$, '42501',
                'pics book: … nor by sending a book they added');
select t.throws($$update docs set deleted = true, data = '{"b": "bkGone"}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'$$, '42501',
                'pics book: … nor by sending a deleted book');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0001', '{"b": "bkM", "pl": {"k": "p", "from": 1, "to": 1}}')$$, '42501',
                'pics book: … nor move it to their own book to change its place');
select t.is((select deleted from docs where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'), false, 'pics book: K''s picture is still there');
commit;
begin;
select t.login('B');  -- bk1's adder, not bkA's
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pk-0002', '{"b": "bk1", "pin": true}')$$, '42501',
                'pics book: another book''s adder cannot pin a picture by sending their book');
select t.throws($$update docs set deleted = true, data = '{"b": "bk1"}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0002'$$, '42501',
                'pics book: … nor delete it so');
commit;
begin;
select t.login('K');
select t.is(t.affected($$update docs set deleted = true, data = '{"b": "no-such-book"}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0001'$$), 1::bigint,
            'pics book: the author still deletes their picture (whatever b is sent)');
commit;
begin;
select t.login('A');
select t.is(t.affected($$update docs set deleted = true, data = '{"b": "no-such-book"}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0002'$$), 1::bigint,
            'pics book: … and so does the owner');
commit;

-- =====================================================================
-- 11. no doc moves to another col, circle or id (docs_key_freeze)
-- =====================================================================
begin;
select t.login('M');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'zzz', 'mv-1', t.pd('bk1', 'K', 'mv-1'))$$,
               'doc move: (setup) M writes a forged picture in K''s name in an unguarded col');
select t.throws($$update docs set col = 'pics' where circle_id = t.id('cQ') and col = 'zzz' and id = 'mv-1'$$, '42501',
                'doc move: it cannot move into pics', '%cannot move%');
select t.throws($$update docs set col = 'msgs' where circle_id = t.id('cQ') and col = 'zzz' and id = 'mv-1'$$, '42501',
                'doc move: … nor into msgs', '%cannot move%');
select t.throws($$update docs set col = 'notes' where circle_id = t.id('cQ') and col = 'zzz' and id = 'mv-1'$$, '42501',
                'doc move: … nor into notes', '%cannot move%');
commit;
begin;
select t.login('K');
select t.throws($$update docs set col = 'zzz' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mk-1'$$, '42501',
                'doc move: a message cannot move out of msgs (even by its author)', '%cannot move%');
select t.throws($$update docs set col = 'zzz' where circle_id = t.id('cQ') and col = 'pics' and id = 'pk-0005'$$, '42501',
                'doc move: … nor a deleted picture out of pics', '%cannot move%');
commit;
begin;
select t.login('A');  -- a member of cQ and cQ2
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'zzz', 'mv-2', '{"x": 1}')$$, 'doc move: (setup) A writes a plain doc');
select t.throws($$update docs set circle_id = t.id('cQ2') where circle_id = t.id('cQ') and col = 'zzz' and id = 'mv-2'$$, '42501',
                'doc move: a doc cannot move to another circle', '%cannot move%');
select t.throws($$update docs set id = 'mv-2b' where circle_id = t.id('cQ') and col = 'zzz' and id = 'mv-2'$$, '42501',
                'doc move: … nor to another id', '%cannot move%');
select t.is(t.affected($$update docs set data = '{"x": 2}' where circle_id = t.id('cQ') and col = 'zzz' and id = 'mv-2'$$), 1::bigint,
            'doc move: an ordinary update still works');
select t.lives($$select doc_merge(t.id('cQ'), 'zzz', 'mv-2', '{"y": 3}')$$, 'doc move: … and doc_merge');
select t.is((select data from docs where circle_id = t.id('cQ') and col = 'zzz' and id = 'mv-2'), '{"x": 2, "y": 3}'::jsonb, 'doc move: the doc is as written');
commit;

-- =====================================================================
-- 12. msgs: the author and the pictures of a message
-- =====================================================================
-- an old message without an author (from before every app wrote `by`), as the maintenance user
insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mo-1', '{"text": "old, no author", "b": "bk1"}');
begin;
select t.login('K');
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mo-1', '{"pics": ["pm-0003"]}')$$, '42501',
                'msgs: no pictures added to an old message without an author', '%pictures of a message%');
select t.throws($$update docs set data = data || '{"pics": ["pm-0003"]}' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mo-1'$$, '42501',
                'msgs: … by a plain update either', '%pictures of a message%');
select t.lives($$select doc_merge(t.id('cQ'), 'msgs', 'mo-1', '{"text": "old, edited"}')$$, 'msgs: … its text still changes as before');
select t.throws($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"b": "bkA"}')$$, '42501',
                'msgs: a message with pictures stays on its book (even for its author)', '%stays on its book%');
select t.throws($$update docs set data = data - 'b' where circle_id = t.id('cQ') and col = 'msgs' and id = 'mk-1'$$, '42501',
                'msgs: … nor drops its book', '%stays on its book%');
select t.lives($$select doc_merge(t.id('cQ'), 'msgs', 'mk-1', '{"text": "look again", "edited": "y"}')$$, 'msgs: … its text still changes');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'msgs', 'mk-6', '{"text": "back, no author"}')
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, '42501',
                'msgs: a deleted id written again without by is refused', '%your own name%');
commit;

-- =====================================================================
-- 13. the definer helpers answer only about your own circle
-- =====================================================================
begin;
select t.login('K');
select t.is(msg_pics_ok(t.id('cQ'), 'mk-1', t.md('K', 'bk1', '["pm-0001", "pm-0002"]'), t.v('K')), true,
            'msg_pics_ok: (control) K about K''s own message');
select t.throws($$select pic_live_book(t.id('cQ'), 'bk1')$$, '42501', 'pic_live_book: a member cannot call it');
select t.throws($$select count(*) from pic_admits$$, '42501', 'pic_admits: a member cannot read it');
commit;
begin;
select t.login('B');
select t.is(msg_pics_ok(t.id('cQ'), 'mk-1', t.md('K', 'bk1', '["pm-0001", "pm-0002"]'), t.v('K')), false,
            'msg_pics_ok: a member asking about someone else gets false');
commit;
begin;
select t.login('C');
select t.is(msg_pics_ok(t.id('cQ'), 'mk-1', t.md('K', 'bk1', '["pm-0001", "pm-0002"]'), t.v('K')), false,
            'msg_pics_ok: an outsider asking about another circle gets false');
select t.is(msg_pics_ok(t.id('cQ'), 'mk-1', t.md('C', 'bk1', '["pm-0001"]'), t.v('C')), false,
            'msg_pics_ok: … in their own name too');
select t.throws($$select pic_live_book(t.id('cQ'), 'bk1')$$, '42501', 'pic_live_book: an outsider cannot call it (which books a circle has)');
commit;
select t.ok(not has_function_privilege('authenticated', 'public.pic_live_book(uuid, text)', 'execute'),
            'pic_live_book: (structure) not executable by authenticated');

-- =====================================================================
-- 14. thumbnails and file names (S)
-- =====================================================================
begin; select t.login('S'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics names: (setup) S joins cQ'); commit;
begin;
select t.login('S');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'S', 'pu-0001_t.webp'), 100)$$, '42501',
                'pics upload: a thumbnail with no full file is refused (_t files were a way round the 30)');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'S', 'pu-0001.webp'), 1000)$$, 'pics upload: (setup) S uploads a full file');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'S', 'pu-0001_t.jpg'), 100)$$, '42501', 'pics upload: … not a thumbnail in another format');
select t.throws($$select t.pic_up(t.pc('cQ', 'bkA', 'S', 'pu-0001_t.webp'), 100)$$, '42501', 'pics upload: … nor in another folder');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'S', 'pu-0001_t.webp'), 262145)$$, '42501', 'pics upload: a thumbnail over 256 KB is refused');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'S', 'pu-0001_t.webp'), 262144)$$, 'pics upload: … 256 KB passes');
select t.throws($$select t.pic_up(t.pp('cQ', 'S', 'pu-0002_t.webp'), 100)$$, '42501', 'pics upload: a private thumbnail with no full file is refused');

-- the doc: its files must be there
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0001', t.pd('bk1', 'S', 'pt-0001'))$$, '42501',
                'pics backstop: a picture whose files were never uploaded is refused', '%not uploaded%');
select t.lives($$select t.pic_put(t.pc('cQ', 'bk1', 'S', 'pt-0002.webp'))$$, 'pics backstop: (setup) only the full file of pt-0002');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0002', t.pd('bk1', 'S', 'pt-0002'))$$, '42501',
                'pics backstop: … without its thumbnail it is refused', '%thumbnail is not uploaded%');
select t.lives($$select t.pic_put(t.pc('cQ', 'bk1', 'S', 'pt-0002_t.webp'), 262145)$$, 'pics backstop: (setup) a big thumbnail put past the policy');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0002', t.pd('bk1', 'S', 'pt-0002'))$$, '42501',
                'pics backstop: a thumbnail over 256 KB is refused', '%256 KB%');
-- the thumbnail is exactly <id>_t.<same ext>
select t.lives($$select t.pic_put(t.pc('cQ', 'bk1', 'S', f)) from unnest(array['pt-0003.webp', 'pt-0003_t.webp', 'pt-0004_t.webp', 'pt-0003_t.jpg']) f$$,
               'pics backstop: (setup) S''s files for the names');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0003', t.pd('bk1', 'S', 'pt-0003',
                    jsonb_build_object('path', t.pc('cQ', 'bk1', 'S', 'pt-0003_t.webp'), 'th', t.pc('cQ', 'bk1', 'S', 'pt-0003_t.webp'))))$$, '42501',
                'pics backstop: a picture whose path is a _t file is refused', '%its thumbnail (<id>_t)%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0003', t.pd('bk1', 'S', 'pt-0003',
                    jsonb_build_object('th', t.pc('cQ', 'bk1', 'S', 'pt-0004_t.webp'))))$$, '42501',
                'pics backstop: a thumbnail of another id is refused', '%its thumbnail (<id>_t)%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0003', t.pd('bk1', 'S', 'pt-0003',
                    jsonb_build_object('th', t.pc('cQ', 'bk1', 'S', 'pt-0003_t.jpg'))))$$, '42501',
                'pics backstop: … of another format', '%its thumbnail (<id>_t)%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0003', t.pd('bk1', 'S', 'pt-0003',
                    jsonb_build_object('th', t.pc('cQ', 'bk1', 'S', 'pt-0003.webp'))))$$, '42501',
                'pics backstop: … or the full file itself', '%its thumbnail (<id>_t)%');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0003', t.pd('bk1', 'S', 'pt-0003'))$$,
               'pics backstop: with <id>_t of the same format it passes');

-- captions: absent, null, or a string of 300 characters at most (on posting and on every change)
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0005', t.pn('bk1', 'S', 'pt-0005', jsonb_build_object('cap', repeat('ق', 301))))$$,
                '22023', 'pics cap: a caption of 301 characters is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0005', t.pn('bk1', 'S', 'pt-0005', '{"cap": 5}'))$$,
                '22023', 'pics cap: a caption that is not a string is refused');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0005', t.pn('bk1', 'S', 'pt-0005', '{"cap": ["a"]}'))$$,
                '22023', 'pics cap: … a list neither');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0005', t.pn('bk1', 'S', 'pt-0005', jsonb_build_object('cap', repeat('ق', 300))))$$,
               'pics cap: 300 characters pass (Arabic: characters, not bytes)');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pt-0006', t.pn('bk1', 'S', 'pt-0006', '{"cap": null}'))$$,
               'pics cap: a null caption passes');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pt-0006', jsonb_build_object('cap', repeat('x', 301)))$$, '22023',
                'pics cap: … changed to 301 characters it is refused');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'pt-0006', '{"cap": {"t": "x"}}')$$, '22023', 'pics cap: … changed to an object too');
select t.lives($$select doc_merge(t.id('cQ'), 'pics', 'pt-0006', jsonb_build_object('cap', repeat('x', 300)))$$, 'pics cap: … changed to 300 it passes');
commit;

-- =====================================================================
-- 15. the backstop's 30 a day (N, O): the files land (signed upload URLs skip RLS), the 31st doc does not
-- =====================================================================
begin; select t.login('N'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics day: (setup) N joins cQ'); commit;
begin; select t.login('O'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics day: (setup) O joins cQ'); commit;
begin;
select t.login('N');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'pics', 'pd-' || lpad(g::text, 4, '0'), t.pn('bk1', 'N', 'pd-' || lpad(g::text, 4, '0')) from generate_series(1, 30) g$$,
               'pics day: 30 pictures today');
select t.lives($$select t.pdx('cQ', 'bk1', 'N', 'pd-0031')$$, 'pics day: (setup) the 31st picture''s files are in the bucket');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pd-0031', t.pd('bk1', 'N', 'pd-0031'))$$, '42501',
                'pics day: the 31st picture is refused though its files are there', '%30 pictures%');
select t.is((pics_usage(t.id('cQ')) ->> 'today')::int, 30, 'pics usage: today counts the pictures admitted (their files came past the policy)');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id in ('pd-0001', 'pd-0002', 'pd-0003')$$), 3::bigint,
            'pics day: (setup) N deletes 3 of them');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pd-0031', t.pd('bk1', 'N', 'pd-0031'))$$, '42501',
                'pics day: deleting gives no slot back', '%30 pictures%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pd-0001', t.pd('bk1', 'N', 'pd-0001'))
                  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false$$, '42501',
                'pics day: … nor writing a deleted picture again', '%30 pictures%');
select t.is((pics_usage(t.id('cQ')) ->> 'today')::int, 30, 'pics usage: today counts deleted pictures');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'data/users/' || t.v('N') || '/my/pics', 'pd-p01', t.ppx('cQ', 'N', 'pd-p01'))$$, '42501',
                'pics day: «صوري» pictures are in the same 30', '%30 pictures%');
select t.throws($$select pic_admit(t.id('cQ'), 'c', t.pc('cQ', 'bk1', 'N', 'pd-0031.webp'), t.pc('cQ', 'bk1', 'N', 'pd-0031_t.webp'))$$, '42501',
                'pics day: calling pic_admit itself is refused too', '%30 pictures%');
commit;
-- two of N's admissions move to before today, one of them past 3 days (as the maintenance user)
update public.pic_admits set at = public.pic_day_start() - interval '1 hour'
 where id in (select id from public.pic_admits where uid = t.id('N') order by id limit 2);
update public.pic_admits set at = now() - interval '4 days'
 where id = (select min(id) from public.pic_admits where uid = t.id('N'));
begin;
select t.login('N');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pd-0031', t.pd('bk1', 'N', 'pd-0031'))$$,
               'pics day: yesterday''s pictures leave the day');
select t.is((pics_usage(t.id('cQ')) ->> 'today')::int, 29, 'pics usage: 29 today');
commit;
select t.is((select count(*) from public.pic_admits where uid = t.id('N') and at < now() - interval '3 days'), 0::bigint,
            'pics day: admissions over 3 days old are pruned');
select t.is((select count(*) from public.pic_admits where uid = t.id('N')), 30::bigint, 'pics day: … the others are kept');

begin;
select t.login('O');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'pics', 'po-' || lpad(g::text, 4, '0'), t.pn('bk1', 'O', 'po-' || lpad(g::text, 4, '0')) from generate_series(1, 29) g$$,
               'pics day: (setup) O posts 29 circle pictures');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'data/users/' || t.v('O') || '/my/pics', 'po-p01', t.ppx('cQ', 'O', 'po-p01'))$$,
               'pics day: a «صوري» picture is O''s 30th');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'po-0030', t.pn('bk1', 'O', 'po-0030'))$$, '42501',
                'pics day: so a 31st circle picture is refused', '%30 pictures%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'data/users/' || t.v('O') || '/my/pics', 'po-p02', t.ppx('cQ', 'O', 'po-p02'))$$, '42501',
                'pics day: … a 31st «صوري» one too', '%30 pictures%');
select t.throws($$update docs set data = data || jsonb_build_object('cap', repeat('ق', 301))
                    where circle_id = t.id('cQ') and col = 'data/users/' || t.v('O') || '/my/pics' and id = 'po-p01'$$, '22023',
                'pics cap: a «صوري» caption of 301 characters is refused');
select t.is(t.affected($$update docs set data = data || jsonb_build_object('cap', repeat('ق', 300))
                         where circle_id = t.id('cQ') and col = 'data/users/' || t.v('O') || '/my/pics' and id = 'po-p01'$$), 1::bigint,
            'pics cap: … 300 pass');
commit;

-- =====================================================================
-- 16. the backstop's bytes: only the files live picture docs name (cQ2: its bucket is full of files no doc names)
-- =====================================================================
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'pics', 'qb-0001', t.pdx('cQ2', 'bq', 'B', 'qb-0001', 1000, 100))$$,
               'pics room: files no doc names don''t count (the bucket holds 200 MB of them)');
commit;
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'pics', 'qa-0001', t.pdx('cQ2', 'bq', 'A', 'qa-0001', 209714000, 100))$$,
               'pics room: the live pictures'' files reach 200 MB exactly');
commit;
begin;
select t.login('B');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'pics', 'qb-0002', t.pdx('cQ2', 'bq', 'B', 'qb-0002', 1, 1))$$, '42501',
                'pics room: at the line, a new picture is refused even with tiny files', '%no room%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'pics', 'qb-0002', t.pdx('cQ2', 'bq', 'B', 'qb-0002', 0, 0))$$, '42501',
                'pics room: … or files of no size yet', '%no room%');
commit;
begin;
select t.login('A');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ2') and col = 'pics' and id = 'qa-0001'$$), 1::bigint,
            'pics room: (setup) A deletes the big picture');
commit;
begin;
select t.login('B');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'pics', 'qb-0002', t.pdx('cQ2', 'bq', 'B', 'qb-0002', 1, 1))$$,
               'pics room: a deleted picture''s files no longer count');
-- «صوري»: 50 MB of my own, over every circle
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'data/users/' || t.v('B') || '/my/pics', 'qp-0001', t.ppx('cQ2', 'B', 'qp-0001', 1000, 100))$$,
               'pics room: a «صوري» picture passes though B''s private files no doc names are at 50 MB');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'data/users/' || t.v('B') || '/my/pics', 'qp-0002', t.ppx('cQ2', 'B', 'qp-0002', 52427600, 100))$$,
               'pics room: «صوري» reaches 50 MB exactly');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'data/users/' || t.v('B') || '/my/pics', 'qp-0003', t.ppx('cQ2', 'B', 'qp-0003', 1, 1))$$, '42501',
                'pics room: … then a «صوري» picture is refused', '%no room%');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'data/users/' || t.v('B') || '/my/pics', 'qp-0004', t.ppx('cQ', 'B', 'qp-0004', 1, 1))$$, '42501',
                'pics room: … in any circle', '%no room%');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'qb-0003', t.pn('bk1', 'B', 'qb-0003'))$$,
               'pics room: a full «صوري» leaves circle pictures alone');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ2') and col = 'data/users/' || t.v('B') || '/my/pics' and id = 'qp-0002'$$), 1::bigint,
            'pics room: (setup) B deletes the big «صوري» picture');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ2'), 'data/users/' || t.v('B') || '/my/pics', 'qp-0003', t.ppx('cQ2', 'B', 'qp-0003', 1, 1))$$,
               'pics room: … then there is room again');
commit;

-- =====================================================================
-- 17. pics_files is worked out on the server: a phone's stale copy can't make it list a live picture (cU)
-- =====================================================================
begin;
select t.login('A');  -- an admin of cU
select t.lives($$select t.pic_up(t.pc('cU', 'bu', 'A', 'ua-0001.webp'), 400)$$, 'pics files: (setup) A uploads a picture');
select t.lives($$select t.pic_up(t.pc('cU', 'bu', 'A', 'ua-0001_t.webp'), 40)$$, 'pics files: (setup) … and its thumbnail');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'pics', 'ua-0001', t.pdx('cU', 'bu', 'A', 'ua-0001'))$$,
               'pics files: (setup) … and posts it');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'pics', 'ua-0002', t.pdx('cU', 'bu', 'A', 'ua-0002', 300, 30, '{"msg": "mu-1"}'))$$,
               'pics files: (setup) a picture for message mu-1');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'msgs', 'mu-1', t.md('A', 'bu', '["ua-0002"]'))$$,
               'pics files: (setup) the message');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cU') and col = 'msgs' and id = 'mu-1'$$), 1::bigint,
            'pics files: (setup) A deletes the message');
commit;
begin;
select t.login('L');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'books', 'bu2', '{"title": "u2", "addedBy": "%s"}')$$, t.v('L')),
               'pics files: (setup) L adds bu2');
commit;
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'pics', 'ua-0004', t.pdx('cU', 'bu2', 'A', 'ua-0004', 500, 50))$$,
               'pics files: (setup) A posts a picture on bu2');
commit;
begin;
select t.login('L');
select t.lives($$update docs set deleted = true, data = '{}' where circle_id = t.id('cU') and col = 'books' and id = 'bu2'$$, 'pics files: (setup) L removes bu2');
select t.ok(not (t.names(pics_files(t.id('cU')) -> 'files') && array[t.pc('cU', 'bu', 'A', 'ua-0001.webp'), t.pc('cU', 'bu', 'A', 'ua-0001_t.webp')]),
            'pics files: another member''s new live picture is not in files');
select t.ok(not (t.names(pics_files(t.id('cU'), 'bu') -> 'files') && array[t.pc('cU', 'bu', 'A', 'ua-0001.webp'), t.pc('cU', 'bu', 'A', 'ua-0001_t.webp')]),
            'pics files: … not even when its book is going');
select t.is(t.ids(pics_files(t.id('cU')) -> 'docs'), array['ua-0004'],
            'pics files: docs = the live picture whose book is gone (at once); not the one whose message went a moment ago');
select t.is(pics_files(t.id('cU')) -> 'docs' -> 0, jsonb_build_object('id', 'ua-0004', 'path', t.pc('cU', 'bu2', 'A', 'ua-0004.webp'),
                                                                        'th', t.pc('cU', 'bu2', 'A', 'ua-0004_t.webp'), 'size', 550),
            'pics files: … with its files and their size');
select t.is(t.names(pics_files(t.id('cU'), 'bu2') -> 'files'), array[t.pc('cU', 'bu', 'L', 'u-0002.webp')],
            'pics files: a live doc''s files are never in files, its book going or not (only the old orphan elsewhere)');
commit;
-- an hour later (as the maintenance user): the files and the doc age
begin;
set local session_replication_role = replica;
update docs set updated_at = now() - interval '2 hours' where circle_id = t.id('cU') and col = 'pics' and id in ('ua-0001', 'ua-0002');
update storage.objects set created_at = now() - interval '2 hours'
 where bucket_id = 'pics' and name in (t.pc('cU', 'bu', 'A', 'ua-0001.webp'), t.pc('cU', 'bu', 'A', 'ua-0001_t.webp'));
commit;
begin;
select t.login('L');
select t.is(t.ids(pics_files(t.id('cU')) -> 'docs'), array['ua-0002', 'ua-0004'],
            'pics files: an hour on, the picture whose message was deleted is in docs; the live one never');
select t.is((select e ->> 'size' from jsonb_array_elements(pics_files(t.id('cU')) -> 'docs') e where e ->> 'id' = 'ua-0002'), '330',
            'pics files: … with its size');
select t.is(t.names(pics_files(t.id('cU')) -> 'files'), array[t.pc('cU', 'bu', 'L', 'u-0002.webp')],
            'pics files: files = only the orphan an hour old (old files of live docs are never in it)');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cU') and col = 'pics' and id = 'ua-0004'$$), 1::bigint,
            'pics files: (setup) the owner deletes the gone book''s picture doc');
select t.is(t.names(pics_files(t.id('cU'), 'bu2') -> 'files'),
            array[t.pc('cU', 'bu', 'L', 'u-0002.webp'), t.pc('cU', 'bu2', 'A', 'ua-0004.webp'), t.pc('cU', 'bu2', 'A', 'ua-0004_t.webp')],
            'pics files: … then its files are in files for the book''s removal');
commit;

-- =====================================================================
-- 18. round 2 (PX, a plain member of cQ): an upsert of a picture that is there is a change, not a new picture; a name a
-- live picture names is never uploaded again; the upload check counts the pictures admitted today; a picture with an
-- empty `msg` isn't a stray; my own private leftovers (pics_my_stray)
-- =====================================================================
\set PX '00000000-0000-4000-8000-0000000000b7'
insert into auth.users (id, email) values (:'PX', 'px@test');
insert into t.vars values ('PX', :'PX');
begin; select t.login('PX'); select t.lives($$select join_circle(t.v('codeQ'))$$, 'pics r2: (setup) P joins cQ'); commit;
-- the app's D.set: INSERT … ON CONFLICT DO UPDATE on the key
create function t.upsert(p_col text, p_id text, p_data jsonb, p_c text default 'cQ') returns void language sql as $$
  insert into public.docs (circle_id, col, id, data, deleted) values (t.id(p_c), p_col, p_id, p_data, false)
  on conflict (circle_id, col, id) do update set data = excluded.data, deleted = excluded.deleted
$$;
grant execute on all functions in schema t to public;
begin;
select t.login('PX');
select t.lives($$select t.upsert('pics', 'pr-0001', t.pn('bk1', 'PX', 'pr-0001'))$$, 'pics upsert: P posts a picture with the app''s upsert');
select t.is((pics_usage(t.id('cQ')) ->> 'today')::int, 1, 'pics upsert: (check) one picture today');
select t.lives($$select t.upsert('pics', 'pr-0001', t.pd('bk1', 'PX', 'pr-0001'))$$, 'pics upsert: the same picture written again (a retry)');
select t.lives($$select t.upsert('pics', 'pr-0001', t.pd('bk1', 'PX', 'pr-0001', '{"cap": "new words"}'))$$, 'pics upsert: … and with a new caption');
select t.is((pics_usage(t.id('cQ')) ->> 'today')::int, 1, 'pics upsert: neither spent a slot of the day');
select t.is((select data ->> 'cap' from docs where circle_id = t.id('cQ') and col = 'pics' and id = 'pr-0001'), 'new words', 'pics upsert: the caption changed');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'pr-0001', t.pd('bk1', 'PX', 'pr-0001'))$$, '23505',
                'pics upsert: a plain INSERT of that key still fails on the key');
select t.throws($$select t.upsert('pics', 'pr-0001', t.pd('bk1', 'PX', 'pr-0001', '{"cap": "new words", "kb": 999}'))$$, '42501',
                'pics upsert: an upsert is judged as a change (kb can''t change)', '%"kb"%');
commit;
begin;
select t.login('A');
select t.lives($$select t.upsert('pics', 'pr-0001', t.pd('bk1', 'PX', 'pr-0001', '{"cap": "new words", "pin": true}'))$$,
               'pics upsert: the owner pins it with a whole-doc upsert (not taken for a picture in someone else''s name)');
commit;
begin;
select t.login('K');
select t.throws($$select t.upsert('pics', 'pr-0001', t.pd('bk1', 'PX', 'pr-0001', '{"cap": "new words", "pin": false}'))$$, '42501',
                'pics upsert: a plain member can''t unpin it that way', '%"pin"%');
commit;
begin;
select t.login('PX');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pr-0001'$$), 1::bigint,
            'pics upsert: (setup) P deletes it');
select t.lives($$select t.upsert('pics', 'pr-0001', t.pd('bk1', 'PX', 'pr-0001'))$$, 'pics upsert: P writes the deleted picture again');
select t.is((pics_usage(t.id('cQ')) ->> 'today')::int, 2, 'pics upsert: … a new picture, admitted once (not twice)');
-- a message: an upsert of it with one of its pictures since deleted is an edit, not a new message
select t.lives($$select t.upsert('pics', 'pr-0002', t.pn('bk1', 'PX', 'pr-0002', '{"msg": "mp-0001"}'))$$, 'pics upsert: (setup) a picture for mp-0001');
select t.lives($$select t.upsert('msgs', 'mp-0001', t.md('PX', 'bk1', '["pr-0002"]'))$$, 'pics upsert: (setup) the message');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pr-0002'$$), 1::bigint,
            'pics upsert: (setup) P deletes the message''s picture in the viewer');
select t.lives($$select t.upsert('msgs', 'mp-0001', t.md('PX', 'bk1', '["pr-0002"]', '{"text": "edited"}'))$$,
               'pics upsert: the message upserted with new words passes (judged as an edit)');
select t.throws($$select t.upsert('msgs', 'mp-0001', t.md('PX', 'bk1', '["pr-0002", "pr-0001"]'))$$, '42501',
                'pics upsert: … its pictures still can''t change that way', '%cannot change%');
commit;
begin;
select t.login('K');
select t.throws($$select t.upsert('msgs', 'mp-0001', t.md('PX', 'bk1', '["pr-0002"]', '{"text": "K was here"}'))$$, '42501',
                'pics upsert: another member''s upsert of the message is refused');
commit;
-- an item from before authors (as the maintenance user): nobody puts someone else's name on it
insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'notes', 'old-n01', '{"b": "bk1", "page": 1, "text": "old"}');
begin;
select t.login('K');
select t.throws($$update docs set data = data || jsonb_build_object('by', t.v('A')) where circle_id = t.id('cQ') and col = 'notes' and id = 'old-n01'$$, '42501',
                'authorless: another member''s name can''t be put on an old item', '%own name%');
select t.throws($$select t.upsert('notes', 'old-n01', jsonb_build_object('b', 'bk1', 'page', 1, 'text', 'old', 'by', t.v('A')))$$, '42501',
                'authorless: … nor by upsert', '%own name%');
commit;

-- a sent picture's file can't be swapped: delete it and upload another under its name → refused
begin;
select t.login('PX');
select t.lives($$select t.upsert('pics', 'pr-0003', t.pn('bk1', 'PX', 'pr-0003'))$$, 'pics swap: (setup) P posts pr-0003');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'PX', 'pr-0003_t.webp')$$), 1::bigint,
            'pics swap: (setup) P deletes the thumbnail''s file');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'PX', 'pr-0003_t.webp'), 100)$$, '42501', 'pics swap: a new thumbnail under its name is refused');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cQ', 'bk1', 'PX', 'pr-0003.webp')$$), 1::bigint,
            'pics swap: (setup) P deletes the full file');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'PX', 'pr-0003.webp'), 2000000)$$, '42501', 'pics swap: a new full file under its name is refused');
select t.lives($$select t.upsert('data/users/' || t.v('PX') || '/my/pics', 'pq-0001', t.ppx('cQ', 'PX', 'pq-0001'))$$, 'pics swap: (setup) a «صوري» picture');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pp('cQ', 'PX', 'pq-0001.webp')$$), 1::bigint,
            'pics swap: (setup) P deletes its file');
select t.throws($$select t.pic_up(t.pp('cQ', 'PX', 'pq-0001.webp'), 1000)$$, '42501', 'pics swap: … «صوري» refuses a new one under its name too');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id = 'pr-0003'$$), 1::bigint,
            'pics swap: (setup) P deletes the picture');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'PX', 'pr-0003.webp'), 1000)$$, 'pics swap: once no live picture names it, the name is free');
commit;

-- my own private leftovers: files in my «صوري» folders no live doc of mine names, an hour old
begin;
select t.login('PX');
select t.lives($$select t.pic_up(t.pp('cQ', 'PX', 'ps-0001.webp'), 700)$$, 'pics mine: (setup) a «صوري» file whose doc never came');
select t.lives($$select t.pic_up(t.pp('cQ', 'PX', 'ps-0001_t.webp'), 70)$$, 'pics mine: (setup) … and its thumbnail');
select t.lives($$select t.pic_up(t.pp('cQ', 'PX', 'ps-0003.webp'), 300)$$, 'pics mine: (setup) a stray file just uploaded');
select t.is(pics_my_stray(), '[]'::jsonb, 'pics mine: nothing under an hour old');
commit;
begin;
set local session_replication_role = replica;
update storage.objects set created_at = now() - interval '2 hours'
 where bucket_id = 'pics' and name like t.v('cQ') || '/private/' || t.v('PX') || '/pics/%' and name not like '%ps-0003%';
commit;
begin;
select t.login('PX');
select t.is(t.names(pics_my_stray()), array[t.pp('cQ', 'PX', 'ps-0001.webp'), t.pp('cQ', 'PX', 'ps-0001_t.webp')],
            'pics mine: an hour on, my private files no live doc names (not my live picture''s, not the new one)');
select t.is((select (e ->> 'size')::int from jsonb_array_elements(pics_my_stray()) e where e ->> 'name' like '%ps-0001.webp'), 700, 'pics mine: … with their size');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name in (t.pp('cQ', 'PX', 'ps-0001.webp'), t.pp('cQ', 'PX', 'ps-0001_t.webp'))$$), 2::bigint,
            'pics mine: P removes them');
select t.is(pics_my_stray(), '[]'::jsonb, 'pics mine: … then nothing is left');
commit;
begin;
select t.login('K');
select t.ok(not (pics_my_stray()::text like '%' || t.v('PX') || '%'), 'pics mine: another member never sees P''s private files');
commit;
begin;
select t.login('anon');
select t.throws($$select pics_my_stray()$$, '42501', 'pics mine: not without signing in');
commit;

-- the upload check counts the pictures admitted today: deleting pictures doesn't open the bucket for 30 more
begin;
select t.login('PX');
select t.lives($$insert into docs (circle_id, col, id, data)
                 select t.id('cQ'), 'pics', 'pf-' || lpad(g::text, 4, '0'), t.pn('bk1', 'PX', 'pf-' || lpad(g::text, 4, '0'))
                   from generate_series(1, 30 - (pics_usage(t.id('cQ')) ->> 'today')::int) g$$,
               'pics day upload: (setup) P reaches 30 pictures today (their files came past the policy)');
select t.is(t.affected($$update docs set deleted = true, data = '{}' where circle_id = t.id('cQ') and col = 'pics' and id like 'pf-%'$$) > 3, true,
            'pics day upload: (setup) P deletes them');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'PX', 'pg-0001.webp'), 1000)$$, '42501',
                'pics day upload: a new file is refused at upload (30 admitted today, deleted ones included)');
commit;

-- a picture whose `msg` is null or empty belongs to no message: never a stray for that
begin;
select t.login('A');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'pics', 'ua-0010', t.pdx('cU', 'bu', 'A', 'ua-0010', 100, 10, '{"msg": null}'))$$,
               'pics msg: (setup) a picture with msg null');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cU'), 'pics', 'ua-0011', t.pdx('cU', 'bu', 'A', 'ua-0011', 100, 10, '{"msg": ""}'))$$,
               'pics msg: (setup) … and one with msg ""');
commit;
begin;
set local session_replication_role = replica;
update docs set updated_at = now() - interval '2 hours' where circle_id = t.id('cU') and col = 'pics' and id in ('ua-0010', 'ua-0011');
commit;
begin;
select t.login('L');
select t.ok(not (t.ids(pics_files(t.id('cU')) -> 'docs') && array['ua-0010', 'ua-0011']),
            'pics msg: an hour on, pictures with msg null or "" are not in docs');
commit;

-- an old book with no adder (as the maintenance user): nobody pins as its planner
insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'books', 'bkOld', '{"title": "old, no adder"}');
begin;
select t.login('K');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'po-pin1', t.pn('bkOld', 'K', 'po-pin1', '{"pin": true}'))$$, '42501',
                'pics pin: on a book with no adder a plain member cannot pin on posting', '%pins a picture%');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'po-pin2', t.pn('bkOld', 'K', 'po-pin2'))$$,
               'pics pin: (setup) K posts a picture there');
select t.throws($$select doc_merge(t.id('cQ'), 'pics', 'po-pin2', '{"pin": true}')$$, '42501', 'pics pin: … nor pin it afterwards');
commit;

-- =====================================================================
-- the owner and admins have no day cap (20261208000000_pics_owner_free.sql): at the upload (30 pictures, 60 files)
-- and at the backstop (pic_admit); a plain member keeps the 30; the circle's 200 MB still holds for the owner
-- =====================================================================
insert into public.pic_admits (uid, circle_id, kind) select t.id(w), t.id('cQ'), 'c' from unnest(array['A', 'D', 'K']) w, generate_series(1, 30);
begin;
select t.login('A');
select t.is(pics_usage(t.id('cQ')) -> 'dayFree', 'true'::jsonb, 'pics free day: the owner''s pics_usage says dayFree');
select t.ok((pics_usage(t.id('cQ')) ->> 'dayMax')::int >= 1000000, 'pics free day: … and a dayMax no one reaches (apps from before dayFree)');
select t.ok((pics_usage(t.id('cQ')) ->> 'today')::int >= 30, 'pics free day: (setup) the owner is at 30 today');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'A', 'fo-' || lpad(g::text, 4, '0') || s || '.webp'), 100)
                   from generate_series(1, 35) g, unnest(array['', '_t']) s$$,
               'pics free day: the owner uploads 35 more pictures (70 files) in a day');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'fo-0001', t.pd('bk1', 'A', 'fo-0001'))$$,
               'pics free day: … and its doc passes the backstop past 30');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'data/users/' || t.v('A') || '/my/pics', 'fo-p01', t.ppx('cQ', 'A', 'fo-p01'))$$,
               'pics free day: … a «صوري» picture too');
select t.ok((pics_usage(t.id('cQ')) ->> 'today')::int >= 36, 'pics free day: today still counts them');
select t.throws($$select t.pic_up(t.pc('cQ2', 'bq', 'A', 'own-002.webp'), 1)$$, '42501', 'pics free day: the circle''s 200 MB still holds for the owner');
commit;
begin;
select t.login('D');
select t.is(pics_usage(t.id('cQ')) -> 'dayFree', 'true'::jsonb, 'pics free day: an admin has no day cap either');
select t.lives($$select t.pic_up(t.pc('cQ', 'bk1', 'D', 'fd-0001' || s || '.webp'), 100) from unnest(array['', '_t']) s$$,
               'pics free day: the admin uploads a 31st picture');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'fd-0001', t.pd('bk1', 'D', 'fd-0001'))$$,
               'pics free day: … and its doc passes the backstop');
commit;
begin;
select t.login('K');
select t.ok(pics_usage(t.id('cQ')) ->> 'dayMax' = '30' and pics_usage(t.id('cQ')) -> 'dayFree' is null,
            'pics free day: a plain member keeps the 30 (no dayFree)');
select t.throws($$select t.pic_up(t.pc('cQ', 'bk1', 'K', 'fk-0001.webp'), 100)$$, '42501', 'pics free day: a plain member at 30 is refused at the upload');
select t.lives($$select t.pdx('cQ', 'bk1', 'K', 'fk-0002')$$, 'pics free day: (setup) the member''s files past the policy');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cQ'), 'pics', 'fk-0002', t.pd('bk1', 'K', 'fk-0002'))$$, '42501',
                'pics free day: … and at the backstop', '%30 pictures%');
commit;
