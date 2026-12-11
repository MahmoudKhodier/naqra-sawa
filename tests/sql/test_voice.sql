-- =====================================================================
-- Voice notes (supabase/migrations/20261204120000_voice.sql): audio in the 'pics' bucket, pic_path_kind's audio
-- names, the msgs guard for `aud` (aud_admit: the file, 30 a day with the pictures, the circle's 200 MB), pics_files
-- keeping live voice notes' files. Runs after test_pics.sql (its helpers t.pc, t.pic_up, t.pic_put, t.names).
-- Cast: VA owns cV, VB is a member who adds book bkV, VD is an admin, VK a plain member, VC an outsider (a circle of
-- their own). VB carries the 200 MB, VK the 30 a day.
-- =====================================================================

\set VA '00000000-0000-4000-8000-0000000000e1'
\set VB '00000000-0000-4000-8000-0000000000e2'
\set VD '00000000-0000-4000-8000-0000000000e3'
\set VK '00000000-0000-4000-8000-0000000000e4'
\set VC '00000000-0000-4000-8000-0000000000e5'
insert into auth.users (id, email) values (:'VA', 'va@test'), (:'VB', 'vb@test'), (:'VD', 'vd@test'), (:'VK', 'vk@test'), (:'VC', 'vc@test');
insert into t.vars values ('VA', :'VA'), ('VB', :'VB'), ('VD', :'VD'), ('VK', :'VK'), ('VC', :'VC');

-- a voice message of cV as the app writes it (id, book, author, the file's extension)
create function t.vm(p_id text, p_b text, p_who text, p_ext text default 'webm', p_extra jsonb default '{}') returns jsonb language sql stable as $$
  select jsonb_build_object('b', p_b, 'ch', 'gen', 'by', t.v(p_who), 'text', '🎙 رسالة صوتية', 'pt', 1, 'at', '2026-12-04T10:00:00Z',
                            're', '', 'react', '{}'::jsonb,
                            'aud', jsonb_build_object('p', t.pc('cV', p_b, p_who, p_id || '.' || p_ext), 'sec', 42, 'kb', 160)) || p_extra
$$;
create function t.vins(p_id text, p_data jsonb) returns void language sql as $$
  insert into public.docs (circle_id, col, id, data) values (t.id('cV'), 'msgs', p_id, p_data)
$$;
create function t.admits(p_who text) returns bigint language sql stable security definer as $$
  select count(*) from public.pic_admits where uid = t.id(p_who) and at >= public.pic_day_start()
$$;
grant execute on all functions in schema t to public;

select t.ok(exists (select 1 from storage.buckets where id = 'pics' and file_size_limit = 2097152
                     and allowed_mime_types @> '{audio/webm,audio/ogg,audio/mp4,image/webp,image/jpeg,image/png}'),
            'voice: (structure) the pics bucket takes audio/webm, audio/ogg, audio/mp4 (and still the pictures)');

-- ---------------------------------------------------------------------
-- setup
-- ---------------------------------------------------------------------
begin;
select t.login('VA');
select t.set('cV', c.id::text) from create_circle('voice') c;
commit;
begin;
select t.login('VC');
select t.set('cVC', c.id::text) from create_circle('voice outsider') c;
commit;
select t.set('codeV', invite_code) from circles where id = t.id('cV');
begin; select t.login('VB'); select t.lives($$select join_circle(t.v('codeV'))$$, 'voice: (setup) VB joins cV'); commit;
begin; select t.login('VD'); select t.lives($$select join_circle(t.v('codeV'))$$, 'voice: (setup) VD joins cV'); commit;
begin; select t.login('VK'); select t.lives($$select join_circle(t.v('codeV'))$$, 'voice: (setup) VK joins cV'); commit;
begin;
select t.login('VA');
select t.lives($$select set_member_role(t.id('cV'), t.id('VD'), 'admin')$$, 'voice: (setup) VD becomes admin');
commit;
begin;
select set_config('role', 'supabase_admin', true), set_config('request.jwt.claim.sub', '', true); -- as the service: a plain member no longer adds books (notes63 B1-7)
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cV'), 'books', 'bkV', '{"title": "voice book", "addedBy": "%s"}')$$, t.v('VB')),
               'voice: (setup) VB adds bkV');
select t.lives(format($$insert into docs (circle_id, col, id, data) values (t.id('cV'), 'books', 'bkV2', '{"title": "second", "addedBy": "%s"}')$$, t.v('VB')),
               'voice: (setup) VB adds bkV2');
commit;

-- =====================================================================
-- 1. names
-- =====================================================================
select t.is(public.pic_path_kind(t.pc('cV', 'bkV', 'VB', 'vnote-01.webm')), 'c', 'voice names: .webm is a circle file');
select t.is(public.pic_path_kind(t.pc('cV', 'bkV', 'VB', 'vnote-01.ogg')), 'c', 'voice names: .ogg too');
select t.is(public.pic_path_kind(t.pc('cV', 'bkV', 'VB', 'vnote-01.m4a')), 'c', 'voice names: .m4a too');
select t.is(public.pic_path_kind(t.pc('cV', 'bkV', 'VB', 'vnote-01_t.webm')), null, 'voice names: no audio thumbnail');
select t.is(public.pic_path_kind(t.pc('cV', 'bkV', 'VB', 'vnote-01.mp3')), null, 'voice names: .mp3 is not one');
select t.is(public.pic_path_kind(t.v('cV') || '/private/' || t.v('VB') || '/pics/vnote-01.webm'), null, 'voice names: no audio in «صوري»');
select t.is(public.pic_path_kind(t.pc('cV', 'bkV', 'VB', 'vnote-01.webp')), 'c', 'voice names: the pictures'' names are unchanged');
select t.is(public.pic_path_kind(t.v('cV') || '/private/' || t.v('VB') || '/pics/vnote-01_t.webp'), 'p', 'voice names: … and «صوري» too');

-- =====================================================================
-- 2. upload, read, a voice message
-- =====================================================================
begin;
select t.login('VB');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm'), 160000)$$, 'voice upload: VB, in their own folder of a live book');
select t.throws($$select t.pic_up(t.pc('cV', 'bkV', 'VK', 'vb-msg-0009.webm'), 1000)$$, '42501', 'voice upload: not into another member''s folder');
select t.throws($$select t.pic_up(t.v('cV') || '/private/' || t.v('VB') || '/pics/vb-msg-0009.webm', 1000)$$, '42501', 'voice upload: not into «صوري»');
select t.throws($$select t.pic_up(t.pc('cV', 'bkNone', 'VB', 'vb-msg-0009.webm'), 1000)$$, '42501', 'voice upload: not on a book that isn''t there');
select t.lives($$select t.vins('vb-msg-0001', t.vm('vb-msg-0001', 'bkV', 'VB'))$$, 'voice msg: VB sends a voice note with its file');
select t.is(t.admits('VB'), 1::bigint, 'voice msg: it counts as one of the 30 a day (pic_admits)');
commit;

begin;
select t.login('VK');
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name = t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm')), 1::bigint, 'voice read: another member sees the file');
select t.is((select data -> 'aud' ->> 'sec' from docs where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0001'), '42', 'voice read: … and the message');
commit;
begin;
select t.login('VC');
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name = t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm')), 0::bigint, 'voice read: an outsider doesn''t');
commit;

begin;
select t.login('VB');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VB', 'vb-msg-0002.webm'), 1000)$$, 'voice msg: (setup) a second file');
select t.throws($$select t.vins('vb-msg-0003', t.vm('vb-msg-0002', 'bkV', 'VB'))$$, '42501', 'voice msg: the file must be named after its own message');
select t.throws($$select t.vins('vb-msg-0004', t.vm('vb-msg-0004', 'bkV', 'VB'))$$, '42501', 'voice msg: refused when the file isn''t uploaded');
select t.throws($$select t.vins('vb-msg-0002', t.vm('vb-msg-0002', 'bkV2', 'VB', 'webm', jsonb_build_object('aud', jsonb_build_object('p', t.pc('cV', 'bkV', 'VB', 'vb-msg-0002.webm'), 'sec', 3, 'kb', 1))))$$,
                '42501', 'voice msg: the file is in the folder of the message''s own book');
select t.throws($$select t.vins('vb-msg-0002', t.vm('vb-msg-0002', 'bkV', 'VB', 'webm', '{"aud": {"p": "x", "sec": "42", "kb": 1}}'))$$, '22023', 'voice msg: sec is a number');
select t.throws($$select t.vins('vb-msg-0002', t.vm('vb-msg-0002', 'bkV', 'VB', 'webm', jsonb_build_object('aud', jsonb_build_object('p', t.pc('cV', 'bkV', 'VB', 'vb-msg-0002.webm'), 'sec', 0, 'kb', 1))))$$,
                '22023', 'voice msg: sec above 0');
select t.throws($$select t.vins('vb-msg-0002', t.vm('vb-msg-0002', 'bkV', 'VB', 'webm', jsonb_build_object('aud', jsonb_build_object('p', t.pc('cV', 'bkV', 'VB', 'vb-msg-0002.webm'), 'sec', 600, 'kb', 1))))$$,
                '22023', 'voice msg: 3 minutes (200 s) at most');
select t.throws($$select t.vins('vb-msg-0002', t.vm('vb-msg-0002', 'bkV', 'VB', 'webm', '{"aud": "a sound"}'))$$, '22023', 'voice msg: aud is an object');
select t.is(t.admits('VB'), 1::bigint, 'voice msg: refused ones spend no slot');
select t.lives($$select t.vins('vb-msg-0002', t.vm('vb-msg-0002', 'bkV', 'VB'))$$, 'voice msg: (setup) the second note');
commit;

-- someone else's file, a message in another's name
begin;
select t.login('VK');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VK', 'vk-msg-0001.webm'), 1000)$$, 'voice msg: (setup) VK''s file');
select t.throws($$select t.vins('vk-msg-0002', t.vm('vk-msg-0002', 'bkV', 'VK', 'webm', jsonb_build_object('aud', jsonb_build_object('p', t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm'), 'sec', 3, 'kb', 1))))$$,
                '42501', 'voice msg: not another member''s file');
select t.throws($$select t.vins('vk-msg-0001', t.vm('vk-msg-0001', 'bkV', 'VK', 'webm', jsonb_build_object('by', t.v('VB'))))$$, '42501', 'voice msg: not in another member''s name');
commit;

-- a picture doc never names an audio file
begin;
select t.login('VK');
select t.throws($$insert into docs (circle_id, col, id, data) values (t.id('cV'), 'pics', 'vk-msg-0001',
                  jsonb_build_object('b', 'bkV', 'by', t.v('VK'), 'at', '2026-12-04T10:00:00Z', 'path', t.pc('cV', 'bkV', 'VK', 'vk-msg-0001.webm'),
                                     'th', t.pc('cV', 'bkV', 'VK', 'vk-msg-0001.webm'), 'w', 1, 'h', 1, 'kb', 1, 'pl', '{"k": "book"}'::jsonb))$$,
                '42501', 'voice: a picture doc can''t point at an audio file');
commit;

-- =====================================================================
-- 3. after sending: aud never changes, the book stays; reactions still work
-- =====================================================================
begin;
select t.login('VB');
select t.throws($$update docs set data = jsonb_set(data, '{aud,sec}', '5') where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0001'$$,
                '42501', 'voice after: the author can''t change aud');
select t.throws($$update docs set data = data - 'aud' where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0001'$$,
                '42501', 'voice after: … nor take it off');
select t.throws($$update docs set data = jsonb_set(data, '{b}', '"bkV2"') where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0001'$$,
                '42501', 'voice after: the message stays on its book');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cV'), 'msgs', 'vb-text-001', jsonb_build_object('b', 'bkV', 'by', t.v('VB'), 'text', 'hi', 'at', '2026-12-04T10:00:00Z'))$$,
               'voice after: (setup) a text message');
select t.throws($$update docs set data = data || jsonb_build_object('aud', jsonb_build_object('p', t.pc('cV', 'bkV', 'VB', 'vb-text-001.webm'), 'sec', 3, 'kb', 1)) where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-text-001'$$,
                '42501', 'voice after: a text message can''t become a voice note');
select t.lives($$select 1 from doc_merge(t.id('cV'), 'msgs', 'vb-msg-0001', '{"pt": 1}')$$, 'voice after: doc_merge of other keys still works');
select t.lives($$insert into docs (circle_id, col, id, data) values (t.id('cV'), 'msgs', 'vb-msg-0001', t.vm('vb-msg-0001', 'bkV', 'VB'))
                 on conflict (circle_id, col, id) do update set data = excluded.data$$,
               'voice after: writing the same note again (an upsert) passes');
select t.is(t.admits('VB'), 2::bigint, 'voice after: … and spends no slot (2 notes, 2 slots)');
commit;
begin;
select t.login('VK');
select t.lives($$select 1 from doc_merge(t.id('cV'), 'msgs', 'vb-msg-0001', jsonb_build_object('react', jsonb_build_object('❤️', jsonb_build_object(t.v('VK'), true))))$$,
               'voice after: another member reacts');
commit;

-- =====================================================================
-- 4. delete: the author, the owner, admins (message and file); not a plain member
-- =====================================================================
begin;
select t.login('VK');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cV', 'bkV', 'VB', 'vb-msg-0002.webm')$$), 0::bigint,
            'voice delete: a plain member can''t delete someone''s file');
select t.throws($$update docs set deleted = true where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0002'$$, '42501',
                'voice delete: … nor the message');
commit;
begin;
select t.login('VD');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cV', 'bkV', 'VB', 'vb-msg-0002.webm')$$), 1::bigint,
            'voice delete: an admin deletes the file');
select t.lives($$update docs set deleted = true where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0002'$$, 'voice delete: … and the message');
commit;
begin;
select t.login('VB');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VB', 'vb-msg-0005.webm'), 1000)$$, 'voice delete: (setup) a third note');
select t.lives($$select t.vins('vb-msg-0005', t.vm('vb-msg-0005', 'bkV', 'VB'))$$, 'voice delete: (setup) …');
commit;
begin;
select t.login('VA');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cV', 'bkV', 'VB', 'vb-msg-0005.webm')$$), 1::bigint,
            'voice delete: the owner deletes the file');
select t.lives($$update docs set deleted = true where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0005'$$, 'voice delete: … and the message');
commit;
begin;
select t.login('VB');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VB', 'vb-msg-0006.webm'), 1000)$$, 'voice delete: (setup) a fourth note');
select t.lives($$select t.vins('vb-msg-0006', t.vm('vb-msg-0006', 'bkV', 'VB'))$$, 'voice delete: (setup) …');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cV', 'bkV', 'VB', 'vb-msg-0006.webm')$$), 1::bigint,
            'voice delete: the author deletes the file');
select t.lives($$update docs set deleted = true where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0006'$$, 'voice delete: … and the message');
select t.is(t.admits('VB'), 4::bigint, 'voice delete: a delete gives no slot back');
commit;

-- =====================================================================
-- 5. 30 a day, with the pictures
-- =====================================================================
insert into public.pic_admits (uid, circle_id, kind) select t.id('VK'), t.id('cV'), 'c' from generate_series(1, 29);
begin;
select t.login('VK');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VK', 'vk-msg-0003.webm'), 1000)$$, 'voice day: VK at 29 pictures uploads a voice file');
select t.lives($$select t.vins('vk-msg-0003', t.vm('vk-msg-0003', 'bkV', 'VK'))$$, 'voice day: … and sends it (the 30th)');
select t.is((select (pics_usage(t.id('cV')) ->> 'today')::int), 30, 'voice day: pics_usage says 30 today');
select t.throws($$select t.pic_up(t.pc('cV', 'bkV', 'VK', 'vk-msg-0004.webm'), 1000)$$, '42501', 'voice day: the 31st file is refused at upload');
select t.lives($$select t.pic_put(t.pc('cV', 'bkV', 'VK', 'vk-msg-0004.webm'), 1000)$$, 'voice day: (setup) a file past the policy');
select t.throws($$select t.vins('vk-msg-0004', t.vm('vk-msg-0004', 'bkV', 'VK'))$$, '42501', 'voice day: … and the 31st note is refused at the backstop');
select t.throws($$select t.pic_up(t.pc('cV', 'bkV', 'VK', 'vk-pic-0001.webp'), 1000)$$, '42501', 'voice day: a picture after it is refused too');
commit;

-- the owner and admins have no day cap (20261208000000_pics_owner_free.sql)
select t.set('vdMax', coalesce(max(id), 0)::text) from public.pic_admits where uid = t.id('VD');
insert into public.pic_admits (uid, circle_id, kind) select t.id(w), t.id('cV'), 'c' from unnest(array['VA', 'VD']) w, generate_series(1, 30);
begin;
select t.login('VA');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VA', 'va-msg-0031.webm'), 1000)$$, 'voice free day: the owner at 30 uploads a voice file');
select t.lives($$select t.vins('va-msg-0031', t.vm('va-msg-0031', 'bkV', 'VA'))$$, 'voice free day: … and sends it (the 31st)');
commit;
begin;
select t.login('VD');
select t.lives($$select t.pic_put(t.pc('cV', 'bkV', 'VD', 'vd-msg-0031.webm'), 1000)$$, 'voice free day: (setup) the admin''s file past the policy');
select t.lives($$select t.vins('vd-msg-0031', t.vm('vd-msg-0031', 'bkV', 'VD'))$$, 'voice free day: an admin at 30 sends a note too');
commit;
-- VD's day back as it was (the _c test below counts VD's admissions)
delete from public.pic_admits where uid = t.id('VD') and id > t.v('vdMax')::bigint;

-- =====================================================================
-- 6. the circle's 200 MB, with the pictures
-- =====================================================================
begin;
select t.login('VB');
select t.lives($$select t.pic_put(t.pc('cV', 'bkV', 'VB', 'vb-big-0001.webm'), 209000000)$$, 'voice bytes: (setup) a big file past the policy');
select t.lives($$select t.vins('vb-big-0001', t.vm('vb-big-0001', 'bkV', 'VB'))$$, 'voice bytes: a note within 200 MB passes');
select t.ok((pics_usage(t.id('cV')) ->> 'bytes')::bigint >= 209000000, 'voice bytes: pics_usage counts the voice files');
select t.throws($$select t.pic_up(t.pc('cV', 'bkV', 'VB', 'vb-big-0002.webm'), 800000)$$, '42501', 'voice bytes: past 200 MB the upload is refused');
select t.lives($$select t.pic_put(t.pc('cV', 'bkV', 'VB', 'vb-big-0002.webm'), 800000)$$, 'voice bytes: (setup) a file past the policy');
select t.throws($$select t.vins('vb-big-0002', t.vm('vb-big-0002', 'bkV', 'VB'))$$, '42501', 'voice bytes: … and the note is refused at the backstop');
select t.lives($$select t.pic_put(t.pc('cV', 'bkV', 'VB', 'vb-big-0003.webp'), 800000)$$, 'voice bytes: (setup) a picture past the policy');
select t.lives($$select t.pic_put(t.pc('cV', 'bkV', 'VB', 'vb-big-0003_t.webp'), 100)$$, 'voice bytes: (setup) … and its thumbnail');
select t.throws(format($$insert into docs (circle_id, col, id, data) values (t.id('cV'), 'pics', 'vb-big-0003', %L)$$,
                       jsonb_build_object('b', 'bkV', 'by', t.v('VB'), 'at', '2026-12-04T10:00:00Z', 'path', t.pc('cV', 'bkV', 'VB', 'vb-big-0003.webp'),
                                          'th', t.pc('cV', 'bkV', 'VB', 'vb-big-0003_t.webp'), 'w', 1, 'h', 1, 'kb', 1, 'pl', '{"k": "book"}'::jsonb)),
                '42501', 'voice bytes: a picture''s backstop counts the voice notes'' bytes too');
rollback;

-- =====================================================================
-- 7. pics_files: a live voice note keeps its file; a deleted one's file is swept; a book's removal takes them
-- =====================================================================
update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'pics' and name like (select t.v('cV')) || '/%';
begin;
select t.login('VA');
select t.ok(not (t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm')]),
            'voice sweep: a live voice note''s file is not listed');
select t.ok(not (t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', 'bkV', 'VK', 'vk-msg-0003.webm')]),
            'voice sweep: … nor another member''s');
select t.ok(t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', 'bkV', 'VK', 'vk-msg-0001.webm'), t.pc('cV', 'bkV', 'VK', 'vk-msg-0004.webm')],
            'voice sweep: files no live note names are listed (one never sent, one refused)');
select t.ok(t.names(pics_files(t.id('cV'), 'bkV') -> 'files') @> array[t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm')],
            'voice sweep: with its book being removed, a live note''s file is listed');
select t.ok(not (t.names(pics_files(t.id('cV'), 'bkV2') -> 'files') @> array[t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm')]),
            'voice sweep: … but not for another book''s removal');
commit;
begin;
select t.login('VB');
select t.lives($$update docs set deleted = true where circle_id = t.id('cV') and col = 'msgs' and id = 'vb-msg-0001'$$, 'voice sweep: (setup) VB''s app deletes the message only (an older app)');
commit;
begin;
select t.login('VA');
select t.ok(t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', 'bkV', 'VB', 'vb-msg-0001.webm')],
            'voice sweep: a deleted note''s file is listed');
commit;
begin;
select t.login('VK');
select t.throws($$select pics_files(t.id('cV'))$$, '42501', 'voice sweep: a plain member can''t list');
commit;
begin;
select t.login('VD');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV2', 'VD', 'vd-msg-0001.webm'), 1000)$$, 'voice sweep: (setup) VD''s note on bkV2');
select t.lives($$insert into public.docs (circle_id, col, id, data) values (t.id('cV'), 'msgs', 'vd-msg-0001', jsonb_build_object('b', 'bkV2', 'ch', 'gen', 'by', t.v('VD'), 'text', '🎙', 'pt', 1, 'at', '2026-12-04T10:00:00Z', 'aud', jsonb_build_object('p', t.pc('cV', 'bkV2', 'VD', 'vd-msg-0001.webm'), 'sec', 5, 'kb', 1)))$$,
               'voice sweep: (setup) …');
commit;
update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'pics' and name = (select t.pc('cV', 'bkV2', 'VD', 'vd-msg-0001.webm'));
begin;
select t.login('VA');
select t.ok(not (t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', 'bkV2', 'VD', 'vd-msg-0001.webm')]), 'voice sweep: (bkV2 live) its note''s file is kept');
select t.lives($$update docs set deleted = true where circle_id = t.id('cV') and col = 'books' and id = 'bkV2'$$, 'voice sweep: (setup) the owner deletes bkV2');
select t.ok(t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', 'bkV2', 'VD', 'vd-msg-0001.webm')], 'voice sweep: once its book is gone, a note''s file is listed');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cV', 'bkV2', 'VD', 'vd-msg-0001.webm')$$), 1::bigint, 'voice sweep: … and the owner removes it');
commit;

-- =====================================================================
-- 8. a voice note with no book («المجلس»'s untagged messages: b = '_c', the file in '<circle>/_c/<me>/')
-- =====================================================================
select t.is(public.pic_path_kind(t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')), 'c', 'voice _c: an audio file in _c is a circle file');
select t.is(public.pic_path_kind(t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webp')), null, 'voice _c: … a picture there is not');
select t.is(public.pic_path_kind(t.pc('cV', '_c', 'VD', 'vd-cmsg-001_t.webp')), null, 'voice _c: … nor its thumbnail');
begin;
select t.login('VD');
select t.lives($$select t.pic_up(t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm'), 1000)$$, 'voice _c: VD uploads into their own _c folder');
select t.throws($$select t.pic_up(t.pc('cV', '_c', 'VD', 'vd-cpic-001.webp'), 1000)$$, '42501', 'voice _c: no picture uploads into _c');
select t.throws($$select t.pic_up(t.pc('cV', '_c', 'VK', 'vd-cmsg-009.webm'), 1000)$$, '42501', 'voice _c: not into another member''s _c folder');
select t.throws($$select t.vins('vd-cmsg-001', t.vm('vd-cmsg-001', 'bkV', 'VD', 'webm', jsonb_build_object('aud', jsonb_build_object('p', t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm'), 'sec', 3, 'kb', 1))))$$,
                '42501', 'voice _c: a book''s message can''t use a _c file');
select t.lives($$select t.vins('vd-cmsg-001', t.vm('vd-cmsg-001', '_c', 'VD'))$$, 'voice _c: VD sends a voice note with no book');
select t.is(t.admits('VD'), 2::bigint, 'voice _c: it is one of the 30 a day');
select t.lives($$select t.pic_up(t.pc('cV', 'bkV', 'VD', 'vd-cmsg-002.webm'), 1000)$$, 'voice _c: (setup) a file in a book''s folder');
select t.throws($$select t.vins('vd-cmsg-002', t.vm('vd-cmsg-002', '_c', 'VD', 'webm', jsonb_build_object('aud', jsonb_build_object('p', t.pc('cV', 'bkV', 'VD', 'vd-cmsg-002.webm'), 'sec', 3, 'kb', 1))))$$,
                '42501', 'voice _c: … a message with no book can''t use it');
select t.throws($$update docs set data = jsonb_set(data, '{b}', '"bkV"') where circle_id = t.id('cV') and col = 'msgs' and id = 'vd-cmsg-001'$$,
                '42501', 'voice _c: it stays with no book');
select t.lives($$update docs set data = data || '{"ref": null}' where circle_id = t.id('cV') and col = 'msgs' and id = 'vd-cmsg-001'$$,
               'voice _c: other keys still change');
commit;
begin;
select t.login('VK');
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name = t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')), 1::bigint, 'voice _c: a member reads the file');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')$$), 0::bigint,
            'voice _c: a plain member can''t delete it (_c is no book that could be gone)');
commit;
begin;
select t.login('VC');
select t.is((select count(*) from storage.objects where bucket_id = 'pics' and name = t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')), 0::bigint, 'voice _c: an outsider doesn''t');
commit;
update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'pics' and name like (select t.v('cV')) || '/_c/%';
begin;
select t.login('VA');
select t.ok(not (t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')]), 'voice _c sweep: a live note''s file is kept');
select t.ok(not (t.names(pics_files(t.id('cV'), 'bkV') -> 'files') @> array[t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')]), 'voice _c sweep: … also while a book is removed');
commit;
begin;
select t.login('VD');
select t.lives($$update docs set deleted = true where circle_id = t.id('cV') and col = 'msgs' and id = 'vd-cmsg-001'$$, 'voice _c sweep: (setup) an older app deletes the message only');
commit;
begin;
select t.login('VA');
select t.ok(t.names(pics_files(t.id('cV')) -> 'files') @> array[t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')], 'voice _c sweep: a deleted note''s file is listed');
select t.is(t.affected($$delete from storage.objects where bucket_id = 'pics' and name = t.pc('cV', '_c', 'VD', 'vd-cmsg-001.webm')$$), 1::bigint, 'voice _c sweep: … and the owner removes it');
commit;
