-- R2 (round 49): pictures in «المجلس» and «صوري» for private books. Safe to re-run.
--
-- Files: a private bucket 'pics' (WebP / JPEG / PNG, 2 MB a file at most; the app always re-encodes to WebP or JPEG).
--   '<circle>/<book>/<uid>/<picId>.webp' (+ '<picId>_t.webp', the thumbnail)   a circle book's picture: every member reads
--   '<circle>/private/<uid>/pics/<picId>.webp' (+ '_t')                        «صوري» on a private book: only <uid> reads it
-- A picture is two files: '<…>/<picId>.<ext>' and its thumbnail, exactly '<…>/<picId>_t.<ext>' (same ext).
--
-- Two lines of defence for the caps (30 pictures a day a member, 200 MB a circle, 50 MB of private pictures):
--   1. the Storage INSERT policy (pics_can_upload), a SECURITY DEFINER helper: your own folder, a member, a live book;
--      fewer than 30 full files today (60 files in all); a thumbnail only after its full file, ≤ 256 KB; the circle's
--      (or your private) files under the line, and refused once at it even when the new file's size reads 0.
--      This line is best effort only: real Storage may check the policy before the size is known, in a transaction it
--      rolls back (so the advisory lock doesn't hold across the real write), and a signed upload URL
--      (createSignedUploadUrl) checks it once with no size and the upload then skips RLS. So many parallel uploads, or
--      many signed URLs, can put more FILES in the bucket than the caps allow.
--   2. the backstop, at a real committed write: a picture doc ('pics', or a private 'data/users/<uid>/my/pics')
--      is only accepted through pic_admit(), under an advisory lock in the doc's own transaction: both files must
--      already exist in your folder (the thumbnail ≤ 256 KB); fewer than 30 pictures admitted to you today (Cairo's
--      day), counted in pic_admits, which a delete never takes back; the bytes of the files the live picture docs name
--      (the circle's, or all your private ones) plus this picture's within 200 MB / 50 MB (refused once at the line).
--   A file no live picture doc names is never shown; the owner's sweep (pics_files, worked out here on the server)
--   removes the circle's, and each member's own sweep (pics_my_stray, when «صوري» opens) their private ones. Still
--   best effort: extra files can sit in the bucket until a sweep (the owner's live check list: 35 parallel uploads,
--   31 signed upload URLs; the files may land, the 31st picture doc must be refused).
-- Files, through SECURITY DEFINER helpers (they read storage.objects and docs past RLS, owned by postgres):
--   read    a circle file: its members; a private file: only its owner.
--   delete  the uploader, the circle's owner or an admin, whoever may delete the book (its adder), and any member once
--           the book is gone (its leftovers); a private picture only by its owner.
--   no UPDATE policy, and no upload of a name a live picture doc names (so deleting a sent picture's file and
--   uploading another under its name is refused): a picture's file never changes. A signed upload URL skips the
--   policy (best effort, as above).
-- Docs:
--   no doc of any col moves to another col, circle or id (docs_key_freeze; the app always upserts on the key).
--   col 'pics' (one doc per picture: {b, by, at, path, th, w, h, kb, cap?, pl, pin?, msg?, ch?}) gets a guard of its own:
--     created only in your own name, on a live circle book, with its two files in your own folder of that book, a
--     valid place, a caption of ≤ 300 characters, admitted by pic_admit; the author may change cap and pl; the owner,
--     admins and the book's adder may change pl and pin; nothing else changes; deleted by the author, the owner, an
--     admin, the book's adder, or anyone once the book is gone — always judged on the stored doc's book, never on
--     what the caller sends.
--   «صوري» ('data/users/<uid>/my/pics', only <uid> reaches it by RLS): your own name, files in your private folder,
--     admitted by pic_admit (the 50 MB and the same 30 a day); its files never change.
--   col 'msgs': the author guard is re-created whole (20261103000000_rx_guard.sql) with: a new message (or a deleted
--     id written again) is written in your own name (`by`); its `pics` (1–10 picture ids) must be your own live
--     pictures of that book, made for that message; they never change, and a message with pictures stays on its book.
-- RPCs: pics_usage(circle) for the app's friendly messages and the meter; pics_files(circle, book) for the owner's
--   sweep and a book's removal: the files and picture docs nothing live needs, decided here, never on a phone's copy.

-- ---------------------------------------------------------------------
-- the bucket
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pics', 'pics', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------
-- 'c' = a circle book's picture, 'p' = a private one, null = not a picture path
create or replace function public.pic_path_kind(p_name text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  f text[] := string_to_array(p_name, '/');
  n int := coalesce(array_length(string_to_array(p_name, '/'), 1), 0);
begin
  if p_name is null or p_name like '%..%' then return null; end if;
  if f[n] !~ '^[A-Za-z0-9-]{6,64}(_t)?\.(webp|jpg|png)$' then return null; end if;
  if n = 4 and f[2] <> 'private' and f[2] ~ '^[A-Za-z0-9_.~:@+-]{1,200}$' and f[3] ~ '^[0-9a-f-]{36}$' then return 'c'; end if;
  if n = 5 and f[2] = 'private' and f[4] = 'pics' and f[3] ~ '^[0-9a-f-]{36}$' then return 'p'; end if;
  return null;
end $$;

-- the size Storage recorded for an object (0 when it hasn't yet)
create or replace function public.pic_size(p_meta jsonb)
returns bigint language sql immutable set search_path = '' as $$
  select case when p_meta ->> 'size' ~ '^[0-9]{1,18}$' then (p_meta ->> 'size')::bigint else 0 end
$$;

create or replace function public.pic_live_book(p_circle uuid, p_book text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.docs d where d.circle_id = p_circle and d.col = 'books' and d.id = p_book and not d.deleted)
$$;

-- the start of today in Cairo (the app counts days in the phone's time; the owner's circle is in Egypt)
create or replace function public.pic_day_start()
returns timestamptz language sql stable set search_path = '' as $$
  select ((now() at time zone 'Africa/Cairo')::date)::timestamp at time zone 'Africa/Cairo'
$$;

create or replace function public.pics_can_read(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  k text := public.pic_path_kind(p_name);
  f text[] := string_to_array(p_name, '/');
begin
  if k = 'c' then return public.is_member_text(f[1]); end if;
  if k = 'p' then return f[3] = (select auth.uid())::text; end if;
  return false;
end $$;

create or replace function public.pics_can_upload(p_name text, p_meta jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  k      text := public.pic_path_kind(p_name);
  f      text[] := string_to_array(p_name, '/');
  v_full boolean := p_name !~ '_t\.[a-z]+$';
  v_n    int;
  v_all  int;
  v_used bigint;
begin
  if v_uid is null or k is null or f[3] <> v_uid or not public.is_member_text(f[1]) then return false; end if;
  if k = 'c' and not public.pic_live_book(f[1]::uuid, f[2]) then return false; end if;

  -- one upload at a time per member, then per circle (always in this order: no deadlock)
  perform pg_advisory_xact_lock(hashtext('pics-u:' || v_uid));
  if k = 'c' then perform pg_advisory_xact_lock(hashtext('pics-c:' || f[1])); end if;

  -- a thumbnail: only after its full file (one per full file: names are unique), and small
  if not v_full then
    if not exists (select 1 from storage.objects o
                    where o.bucket_id = 'pics' and o.name = regexp_replace(p_name, '_t\.([a-z]+)$', '.\1')) then
      return false;
    end if;
    if public.pic_size(p_meta) > 262144 then return false; end if;
  end if;

  -- a name a live picture already names is never written again (deleting a sent picture's file and uploading
  -- another under its name would change what that picture shows); the app's ids are new for every picture
  if exists (select 1 from public.docs d
              where d.circle_id = f[1]::uuid and not d.deleted
                and d.col = case when k = 'c' then 'pics' else 'data/users/' || v_uid || '/my/pics' end
                and p_name in (d.data ->> 'path', d.data ->> 'th')) then
    return false;
  end if;

  -- today's pictures of this member, in every circle and in «صوري»: the files uploaded today, or the pictures
  -- admitted today (deleted ones included, so deleting pictures doesn't open the bucket for more), the larger
  select count(*) filter (where o.name !~ '_t\.[a-z]+$'), count(*) into v_n, v_all
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/' || v_uid || '/%'
     and split_part(o.name, '/', 3) = v_uid
     and o.created_at >= public.pic_day_start();
  v_n := greatest(v_n, (select count(*) from public.pic_admits a where a.uid = v_uid::uuid and a.at >= public.pic_day_start()));
  if v_full and v_n >= 30 then return false; end if;
  if v_all >= 60 then return false; end if;

  -- refused once at the line, even when this file's size isn't known yet
  if k = 'c' then
    select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
      from storage.objects o
     where o.bucket_id = 'pics' and o.name like f[1] || '/%' and split_part(o.name, '/', 2) <> 'private';
    return v_used < 209715200 and v_used + public.pic_size(p_meta) <= 209715200;     -- 200 MB a circle
  end if;
  select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/private/' || v_uid || '/pics/%';
  return v_used < 52428800 and v_used + public.pic_size(p_meta) <= 52428800;         -- 50 MB of my own
end $$;

create or replace function public.pics_can_delete(p_name text, p_owner uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  k      text := public.pic_path_kind(p_name);
  f      text[] := string_to_array(p_name, '/');
  v_book jsonb;
begin
  if v_uid is null or k is null then return false; end if;
  if k = 'p' then return f[3] = v_uid; end if;
  if not public.is_member_text(f[1]) then return false; end if;
  if f[3] = v_uid or (p_owner is not null and p_owner::text = v_uid) then return true; end if;
  if coalesce(public.member_role(f[1]::uuid) in ('owner', 'admin'), false) then return true; end if;
  select d.data into v_book from public.docs d where d.circle_id = f[1]::uuid and d.col = 'books' and d.id = f[2] and not d.deleted;
  if not found then return true; end if;                     -- the book is gone: its leftover files
  return coalesce((v_book ->> 'addedBy') = v_uid, false);    -- whoever may delete the book
end $$;

revoke all on function public.pic_path_kind(text) from public, anon;
revoke all on function public.pic_size(jsonb) from public, anon;
revoke all on function public.pic_live_book(uuid, text) from public, anon;
revoke all on function public.pic_day_start() from public, anon;
revoke all on function public.pics_can_read(text) from public, anon;
revoke all on function public.pics_can_upload(text, jsonb) from public, anon;
revoke all on function public.pics_can_delete(text, uuid) from public, anon;
-- pic_live_book answers about any circle: only the definer helpers call it
revoke all on function public.pic_live_book(uuid, text) from authenticated;
grant execute on function public.pic_path_kind(text) to authenticated;
grant execute on function public.pic_size(jsonb) to authenticated;
grant execute on function public.pic_day_start() to authenticated;
grant execute on function public.pics_can_read(text) to authenticated;
grant execute on function public.pics_can_upload(text, jsonb) to authenticated;
grant execute on function public.pics_can_delete(text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- storage policies
-- ---------------------------------------------------------------------
drop policy if exists "pics: read" on storage.objects;
create policy "pics: read" on storage.objects for select to authenticated
  using (bucket_id = 'pics' and public.pics_can_read(name));
drop policy if exists "pics: upload" on storage.objects;
create policy "pics: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'pics' and public.pics_can_upload(name, metadata));
drop policy if exists "pics: delete" on storage.objects;
create policy "pics: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'pics' and public.pics_can_delete(name, owner));

-- ---------------------------------------------------------------------
-- what the app shows before it sends (the same numbers the policies use)
-- ---------------------------------------------------------------------
create or replace function public.pics_usage(p_circle uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   text := (select auth.uid())::text;
  v_bytes bigint;
  v_mine  bigint;
  v_today int;
begin
  if not public.is_member(p_circle) then
    raise exception 'not a member of this circle' using errcode = '42501';
  end if;
  select coalesce(sum(public.pic_size(o.metadata)), 0) into v_bytes
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like p_circle::text || '/%' and split_part(o.name, '/', 2) <> 'private';
  select coalesce(sum(public.pic_size(o.metadata)), 0) into v_mine
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/private/' || v_uid || '/pics/%';
  -- today's pictures: the larger of the files in the bucket and the pictures admitted (deleted ones included)
  select greatest(
    (select count(*) from storage.objects o
      where o.bucket_id = 'pics' and o.name like '%/' || v_uid || '/%' and split_part(o.name, '/', 3) = v_uid
        and o.name !~ '_t\.[a-z]+$' and o.created_at >= public.pic_day_start()),
    (select count(*) from public.pic_admits a where a.uid = v_uid::uuid and a.at >= public.pic_day_start()))
    into v_today;
  return jsonb_build_object('bytes', v_bytes, 'max', 209715200, 'mine', v_mine, 'mineMax', 52428800,
                            'today', v_today, 'dayMax', 30);
end $$;

-- What the owner's sweep (and a book's removal) may delete, worked out here from the live docs, never from a phone's
-- copy: {files: [{name, size, created_at}], docs: [{id, path, th, size}]}
--   files  the circle's picture files no live picture doc names, an hour old at least (a picture being sent has its
--          files before its doc); with p_book, every such file in that book's folder at once (the book is going)
--   docs   live picture docs whose book is gone, or whose message is gone (deleted, e.g. by an app from before
--          pictures; an hour old at least: the docs are written just before their message)
-- Owner and admins only.
drop function if exists public.pics_files(uuid);
drop function if exists public.pics_files(uuid, text);
create function public.pics_files(p_circle uuid, p_book text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_files jsonb;
  v_docs  jsonb;
begin
  if coalesce(public.member_role(p_circle) in ('owner', 'admin'), false) is not true then
    raise exception 'only the circle''s owner or an admin' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'size', public.pic_size(o.metadata), 'created_at', o.created_at)
                            order by o.created_at, o.name), '[]'::jsonb) into v_files
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like p_circle::text || '/%' and split_part(o.name, '/', 2) <> 'private'
     and (o.created_at < now() - interval '1 hour' or (p_book is not null and split_part(o.name, '/', 2) = p_book))
     and not exists (select 1 from public.docs d
                      where d.circle_id = p_circle and d.col = 'pics' and not d.deleted
                        and o.name in (d.data ->> 'path', d.data ->> 'th'));
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'path', d.data ->> 'path', 'th', d.data ->> 'th',
                                               'size', coalesce((select sum(public.pic_size(o.metadata)) from storage.objects o
                                                                  where o.bucket_id = 'pics' and o.name in (d.data ->> 'path', d.data ->> 'th')), 0))
                            order by d.updated_at), '[]'::jsonb) into v_docs
    from public.docs d
   where d.circle_id = p_circle and d.col = 'pics' and not d.deleted
     and (not exists (select 1 from public.docs b where b.circle_id = p_circle and b.col = 'books' and b.id = d.data ->> 'b' and not b.deleted)
          or (nullif(d.data ->> 'msg', '') is not null and d.updated_at < now() - interval '1 hour'
              and not exists (select 1 from public.docs m where m.circle_id = p_circle and m.col = 'msgs' and m.id = d.data ->> 'msg' and not m.deleted)));
  return jsonb_build_object('files', v_files, 'docs', v_docs);
end $$;

-- My own «صوري» files that no live private picture doc of mine names, an hour old at least (a picture being saved
-- has its files before its doc), in every circle: [{name, size}]. The owner never sees private files; each member
-- sweeps their own (the app does it quietly when «صوري» opens).
create or replace function public.pics_my_stray()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v     jsonb;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'size', public.pic_size(o.metadata)) order by o.created_at, o.name), '[]'::jsonb)
    into v
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/private/' || v_uid || '/pics/%'
     and public.pic_path_kind(o.name) = 'p' and split_part(o.name, '/', 3) = v_uid
     and o.created_at < now() - interval '1 hour'
     and not exists (select 1 from public.docs d
                      where d.circle_id::text = split_part(o.name, '/', 1) and d.col = 'data/users/' || v_uid || '/my/pics'
                        and not d.deleted and o.name in (d.data ->> 'path', d.data ->> 'th'));
  return v;
end $$;

revoke all on function public.pics_usage(uuid) from public, anon;
revoke all on function public.pics_files(uuid, text) from public, anon;
revoke all on function public.pics_my_stray() from public, anon;
grant execute on function public.pics_usage(uuid) to authenticated;
grant execute on function public.pics_files(uuid, text) to authenticated;
grant execute on function public.pics_my_stray() to authenticated;

-- ---------------------------------------------------------------------
-- the backstop: a picture is admitted when its doc is written (a real, committed write)
-- ---------------------------------------------------------------------
-- one row per picture admitted; never removed by a delete, so deleting gives no slot back (rows older than 3 days go)
create table if not exists public.pic_admits (
  id        bigserial primary key,
  uid       uuid not null,
  circle_id uuid not null,
  kind      text not null,
  at        timestamptz not null default now()
);
create index if not exists pic_admits_uid_at_idx on public.pic_admits (uid, at);
alter table public.pic_admits enable row level security;   -- no policies: only the definer helpers reach it
revoke all on table public.pic_admits from public, anon, authenticated;

-- Called by the docs guard for a new picture doc ('c' a circle picture, 'p' «صوري»). Raises when it can't be.
create or replace function public.pic_admit(p_circle uuid, p_kind text, p_path text, p_th text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_fs   bigint;
  v_ts   bigint;
  v_n    int;
  v_used bigint;
  v_max  bigint := case when p_kind = 'c' then 209715200 else 52428800 end;
begin
  if v_uid is null or not public.is_member(p_circle) then
    raise exception 'not a member of this circle' using errcode = '42501';
  end if;
  if p_kind not in ('c', 'p') or public.pic_path_kind(p_path) is distinct from p_kind
     or split_part(p_path, '/', 1) <> p_circle::text or split_part(p_path, '/', 3) <> v_uid
     or p_path ~ '_t\.[a-z]+$' or p_th is distinct from regexp_replace(p_path, '\.([a-z]+)$', '_t.\1') then
    raise exception 'a picture is its file and its thumbnail (<id>_t), in your own folder' using errcode = '42501';
  end if;

  -- one at a time per member, then per circle (the same order as the upload policy)
  perform pg_advisory_xact_lock(hashtext('pics-u:' || v_uid));
  if p_kind = 'c' then perform pg_advisory_xact_lock(hashtext('pics-c:' || p_circle::text)); end if;

  select public.pic_size(o.metadata) into v_fs from storage.objects o where o.bucket_id = 'pics' and o.name = p_path;
  if not found then raise exception 'the picture''s file is not uploaded' using errcode = '42501'; end if;
  select public.pic_size(o.metadata) into v_ts from storage.objects o where o.bucket_id = 'pics' and o.name = p_th;
  if not found then raise exception 'the picture''s thumbnail is not uploaded' using errcode = '42501'; end if;
  if v_ts > 262144 then raise exception 'a thumbnail is 256 KB at most' using errcode = '42501'; end if;

  -- 30 a day (Cairo's day), deleted pictures included
  delete from public.pic_admits a where a.uid = v_uid::uuid and a.at < now() - interval '3 days';
  select count(*) into v_n from public.pic_admits a where a.uid = v_uid::uuid and a.at >= public.pic_day_start();
  if v_n >= 30 then raise exception '30 pictures a day at most' using errcode = '42501'; end if;

  -- the bytes the live picture docs name: the circle's, or all my private ones (every circle)
  if p_kind = 'c' then
    select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
      from public.docs d join storage.objects o on o.bucket_id = 'pics' and o.name in (d.data ->> 'path', d.data ->> 'th')
     where d.circle_id = p_circle and d.col = 'pics' and not d.deleted;
  else
    select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
      from public.docs d join storage.objects o on o.bucket_id = 'pics' and o.name in (d.data ->> 'path', d.data ->> 'th')
     where d.col = 'data/users/' || v_uid || '/my/pics' and not d.deleted;
  end if;
  if v_used >= v_max or v_used + v_fs + v_ts > v_max then
    raise exception 'no room left for pictures' using errcode = '42501';
  end if;

  insert into public.pic_admits (uid, circle_id, kind) values (v_uid::uuid, p_circle, p_kind);
end $$;
revoke all on function public.pic_admit(uuid, text, text, text) from public, anon;
grant execute on function public.pic_admit(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- col 'pics': one doc per picture
-- ---------------------------------------------------------------------
-- {k:'book'} | {k:'p', from, to} | {k:'w', wid, from, to} | {k:'r', from, to, of?}: whole pages, from ≤ to
create or replace function public.pic_place_ok(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then return false; end if;
  if p ->> 'k' = 'book' then return true; end if;
  if coalesce(p ->> 'k', '') not in ('p', 'w', 'r') then return false; end if;
  if coalesce(jsonb_typeof(p -> 'from'), '') <> 'number' or coalesce(jsonb_typeof(p -> 'to'), '') <> 'number' then return false; end if;
  if (p ->> 'from')::numeric <> trunc((p ->> 'from')::numeric) or (p ->> 'to')::numeric <> trunc((p ->> 'to')::numeric) then return false; end if;
  if (p ->> 'from')::numeric < 1 or (p ->> 'to')::numeric < (p ->> 'from')::numeric or (p ->> 'to')::numeric > 100000 then return false; end if;
  if p ->> 'k' = 'w' and coalesce(jsonb_typeof(p -> 'wid'), '') <> 'string' then return false; end if;
  if p ->> 'k' = 'r' and p ? 'of' and coalesce(jsonb_typeof(p -> 'of'), '') not in ('object', 'null') then return false; end if;
  return true;
end $$;
revoke all on function public.pic_place_ok(jsonb) from public, anon;
grant execute on function public.pic_place_ok(jsonb) to authenticated;

-- a caption: absent, null, or a string of 300 characters at most
create or replace function public.pic_cap_ok(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or p = 'null'::jsonb or (jsonb_typeof(p) = 'string' and char_length(p #>> '{}') <= 300)
$$;
revoke all on function public.pic_cap_ok(jsonb) from public, anon;
grant execute on function public.pic_cap_ok(jsonb) to authenticated;

create or replace function public.tg_docs_pics_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_role text;
  v_bid  text;
  v_book jsonb;
  v_live boolean;
  v_pre  text;
  v_mine boolean;
  v_mod  boolean;
  v_new  boolean;
  k      text;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'pics' and new.col !~ '^data/users/[^/]+/my/pics$' then return new; end if;
  -- an upsert (INSERT … ON CONFLICT DO UPDATE, the app's D.set) of a key already there runs this INSERT trigger
  -- first: the UPDATE that follows judges it (a live doc is a change, never a new picture: no slot spent; a deleted
  -- one is a new picture, admitted there, once); a plain INSERT of that key fails on the primary key anyway
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;
  end if;
  -- (a doc never moves to another col, circle or id: docs_key_freeze)
  v_new := tg_op = 'INSERT' or old.deleted;                  -- a new item, or a deleted id written again

  -- «صوري»: my private book's pictures (RLS lets only me reach data/users/<me>/…)
  if new.col ~ '^data/users/[^/]+/my/pics$' then
    if new.deleted then return new; end if;
    if v_new then
      if new.col <> 'data/users/' || v_uid || '/my/pics' or (new.data ->> 'by') is distinct from v_uid then
        raise exception 'you can only add a picture in your own name' using errcode = '42501';
      end if;
      v_pre := new.circle_id::text || '/private/' || v_uid || '/pics/';
      if coalesce(jsonb_typeof(new.data -> 'path'), '') <> 'string' or coalesce(jsonb_typeof(new.data -> 'th'), '') <> 'string'
         or not starts_with(new.data ->> 'path', v_pre) then
        raise exception 'a picture''s files are in your own private folder' using errcode = '42501';
      end if;
      if not public.pic_cap_ok(new.data -> 'cap') then
        raise exception 'a caption is 300 characters at most' using errcode = '22023';
      end if;
      perform public.pic_admit(new.circle_id, 'p', new.data ->> 'path', new.data ->> 'th');
      return new;
    end if;
    if (new.data -> 'path') is distinct from (old.data -> 'path') or (new.data -> 'th') is distinct from (old.data -> 'th')
       or (new.data -> 'by') is distinct from (old.data -> 'by') or (new.data -> 'b') is distinct from (old.data -> 'b') then
      raise exception 'a picture''s files cannot change' using errcode = '42501';
    end if;
    if not public.pic_cap_ok(new.data -> 'cap') then
      raise exception 'a caption is 300 characters at most' using errcode = '22023';
    end if;
    return new;
  end if;

  if new.col <> 'pics' then return new; end if;

  -- the book: for a live doc always the stored one (never what the caller sends); for a new one, the one it names
  v_bid := case when v_new then new.data ->> 'b' else old.data ->> 'b' end;
  v_role := public.member_role(new.circle_id);
  select d.data into v_book from public.docs d
   where d.circle_id = new.circle_id and d.col = 'books' and d.id = v_bid and not d.deleted;
  v_live := found;

  if v_new then
    if new.deleted then return new; end if;                  -- a tombstone carries nothing
    if (new.data ->> 'by') is distinct from v_uid then
      raise exception 'you can only post a picture in your own name' using errcode = '42501';
    end if;
    if not v_live then
      raise exception 'a picture goes on a book of the circle' using errcode = '42501';
    end if;
    v_pre := new.circle_id::text || '/' || v_bid || '/' || v_uid || '/';
    if coalesce(jsonb_typeof(new.data -> 'path'), '') <> 'string' or coalesce(jsonb_typeof(new.data -> 'th'), '') <> 'string'
       or not starts_with(new.data ->> 'path', v_pre) or public.pic_path_kind(new.data ->> 'path') is distinct from 'c' then
      raise exception 'a picture''s files are in your own folder of its book' using errcode = '42501';
    end if;
    if not public.pic_place_ok(new.data -> 'pl') then
      raise exception 'bad place' using errcode = '22023';
    end if;
    if not public.pic_cap_ok(new.data -> 'cap') then
      raise exception 'a caption is 300 characters at most' using errcode = '22023';
    end if;
    if coalesce(new.data -> 'pin', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb, '0'::jsonb)
       and not (coalesce(v_role in ('owner', 'admin'), false) or coalesce((v_book ->> 'addedBy') = v_uid, false)) then  -- an old book with no adder: nobody's
      raise exception 'only the owner, an admin or the book''s planner pins a picture' using errcode = '42501';
    end if;
    -- the files exist, the thumbnail is <id>_t, 30 a day, the circle's 200 MB (under a lock, in this transaction)
    perform public.pic_admit(new.circle_id, 'c', new.data ->> 'path', new.data ->> 'th');
    return new;
  end if;

  v_mine := (old.data ->> 'by') = v_uid;
  v_mod  := coalesce(v_role in ('owner', 'admin'), false) or coalesce(v_live and (v_book ->> 'addedBy') = v_uid, false);

  if new.deleted then
    if v_mine or v_mod or not v_live then return new; end if;
    raise exception 'only who posted a picture, or an admin, can delete it' using errcode = '42501';
  end if;

  if (new.data ->> 'by') is distinct from (old.data ->> 'by') then
    raise exception 'who posted a picture cannot change' using errcode = '42501';
  end if;
  for k in select jsonb_object_keys(old.data || new.data) loop
    if (old.data -> k) is distinct from (new.data -> k) then
      if k = 'cap' and v_mine then continue; end if;
      if k = 'pl' and (v_mine or v_mod) then continue; end if;
      if k = 'pin' and v_mod then continue; end if;
      raise exception 'you cannot change "%" of this picture', k using errcode = '42501';
    end if;
  end loop;
  if (old.data -> 'pl') is distinct from (new.data -> 'pl') and not public.pic_place_ok(new.data -> 'pl') then
    raise exception 'bad place' using errcode = '22023';
  end if;
  if (old.data -> 'cap') is distinct from (new.data -> 'cap') and not public.pic_cap_ok(new.data -> 'cap') then
    raise exception 'a caption is 300 characters at most' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.tg_docs_pics_guard() from public, anon, authenticated;

drop trigger if exists docs_pics_guard on public.docs;
create trigger docs_pics_guard before insert or update on public.docs
  for each row execute function public.tg_docs_pics_guard();

-- No doc moves to another col, circle or id (that would skip every guard's checks for new items: a forged picture,
-- note or message, or a message taken out of 'msgs'). The app always writes on the key, so nothing it does moves one.
create or replace function public.tg_docs_key_freeze()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null
     and (new.col is distinct from old.col or new.circle_id is distinct from old.circle_id or new.id is distinct from old.id) then
    raise exception 'a document cannot move to another place' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.tg_docs_key_freeze() from public, anon, authenticated;
drop trigger if exists docs_key_freeze on public.docs;
create trigger docs_key_freeze before update on public.docs
  for each row execute function public.tg_docs_key_freeze();

-- ---------------------------------------------------------------------
-- msgs: the author guard, as in 20261103000000_rx_guard.sql, with the pictures of a message
-- ---------------------------------------------------------------------
create or replace function public.msg_pics_ok(p_circle uuid, p_id text, p_data jsonb, p_uid text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_ids text[];
  v_n   int;
begin
  -- it answers only about my own circle, for myself
  if not public.is_member(p_circle) or p_uid is distinct from (select auth.uid())::text then return false; end if;
  if not (p_data ? 'pics') or p_data -> 'pics' = 'null'::jsonb then return true; end if;
  if jsonb_typeof(p_data -> 'pics') <> 'array' then return false; end if;
  v_n := jsonb_array_length(p_data -> 'pics');
  if v_n < 1 or v_n > 10 then return false; end if;
  if exists (select 1 from jsonb_array_elements(p_data -> 'pics') e where jsonb_typeof(e) <> 'string') then return false; end if;
  select array_agg(distinct e) into v_ids from jsonb_array_elements_text(p_data -> 'pics') e;
  if array_length(v_ids, 1) <> v_n then return false; end if;
  return (select count(*) from public.docs d
           where d.circle_id = p_circle and d.col = 'pics' and d.id = any (v_ids) and not d.deleted
             and d.data ->> 'by' = p_uid and d.data ->> 'b' = p_data ->> 'b' and d.data ->> 'msg' = p_id) = v_n;
end $$;
revoke all on function public.msg_pics_ok(uuid, text, jsonb, text) from public, anon;
grant execute on function public.msg_pics_ok(uuid, text, jsonb, text) to authenticated;

create or replace function public.tg_docs_author_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_by   text;
  v_mine boolean;
  v_free text[];
  k      text;
  e      text;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col not in ('notes', 'msgs', 'proposals', 'reacts', 'throws', 'offs', 'evrx') then return new; end if;
  -- an upsert of a key already there: the UPDATE that follows judges it (as in the pictures guard)
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;
  end if;

  if tg_op = 'INSERT' or old.deleted then
    -- a new item (or a deleted id written again) is written in your own name; tombstones carry no content and pass
    if not new.deleted and new.data ? 'by' and new.data ->> 'by' <> v_uid then
      raise exception 'you can only post in your own name' using errcode = '42501';
    end if;
    if new.col = 'msgs' and not new.deleted then
      -- a new message always says who wrote it (every app version writes `by`)
      if (new.data ->> 'by') is distinct from v_uid then
        raise exception 'a message is written in your own name' using errcode = '42501';
      end if;
      -- its pictures: the sender's own live pictures of that book, made for this message (1–10)
      if not public.msg_pics_ok(new.circle_id, new.id, new.data, v_uid) then
        raise exception 'a message''s pictures must be your own pictures for it' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  -- a message's pictures never change once sent (its text and pt may), and a message with pictures stays on its book;
  -- checked before anything else, older messages without an author included
  if new.col = 'msgs' and not new.deleted then
    if (old.data -> 'pics') is distinct from (new.data -> 'pics') then
      raise exception 'the pictures of a message cannot change' using errcode = '42501';
    end if;
    if coalesce(old.data -> 'pics', 'null'::jsonb) <> 'null'::jsonb and (new.data -> 'b') is distinct from (old.data -> 'b') then
      raise exception 'a message with pictures stays on its book' using errcode = '42501';
    end if;
  end if;

  v_by := old.data ->> 'by';
  if v_by is null then                                       -- items without an author (older data)
    -- nobody puts someone else's name on one
    if not new.deleted and (new.data ->> 'by') is not null and new.data ->> 'by' <> v_uid then
      raise exception 'you can only post in your own name' using errcode = '42501';
    end if;
    return new;
  end if;
  v_mine := v_by = v_uid;

  if new.deleted then
    if v_mine or public.member_role(old.circle_id) in ('owner', 'admin') then return new; end if;
    raise exception 'only the author can delete this' using errcode = '42501';
  end if;

  if (new.data ->> 'by') is distinct from v_by then
    raise exception 'the author of an item cannot change' using errcode = '42501';
  end if;

  v_free := case new.col when 'notes' then array['likes', 'replies', 'rx', 'rrx']
                         when 'msgs' then array['react']
                         when 'reacts' then array[]::text[]
                         when 'throws' then array[]::text[]
                         when 'offs' then array[]::text[]
                         when 'evrx' then array[]::text[]
                         else array['votes', 'chosen'] end;
  if not v_mine and (new.data - v_free) is distinct from (old.data - v_free) then
    raise exception 'only the author can change this' using errcode = '42501';
  end if;

  -- likes / votes: one key per member; only your own may change (the author included)
  if new.col in ('notes', 'proposals') then
    e := case new.col when 'notes' then 'likes' else 'votes' end;
    if jsonb_typeof(coalesce(old.data -> e, '{}')) = 'object' and jsonb_typeof(coalesce(new.data -> e, '{}')) = 'object' then
      for k in select jsonb_object_keys(coalesce(old.data -> e, '{}') || coalesce(new.data -> e, '{}')) loop
        if k <> v_uid and (old.data -> e -> k) is distinct from (new.data -> e -> k) then
          raise exception 'you can only change your own %', e using errcode = '42501';
        end if;
      end loop;
    end if;
  end if;

  -- replies: only your own reply may change, and a reply's author never changes
  if new.col = 'notes' and jsonb_typeof(coalesce(old.data -> 'replies', '{}')) = 'object' and jsonb_typeof(coalesce(new.data -> 'replies', '{}')) = 'object' then
    for k in select jsonb_object_keys(coalesce(old.data -> 'replies', '{}') || coalesce(new.data -> 'replies', '{}')) loop
      if (old.data -> 'replies' -> k) is distinct from (new.data -> 'replies' -> k) then
        if coalesce(old.data -> 'replies' -> k ->> 'by', new.data -> 'replies' -> k ->> 'by', '') <> v_uid
           or (new.data -> 'replies' -> k ->> 'by') is distinct from v_uid then
          raise exception 'you can only change your own reply' using errcode = '42501';
        end if;
      end if;
    end loop;
  end if;

  -- a note's reactions: rx -> member; its replies' reactions: rrx -> reply -> member (only your own changes)
  if new.col = 'notes' then
    if jsonb_typeof(coalesce(old.data -> 'rx', '{}')) = 'object' and jsonb_typeof(coalesce(new.data -> 'rx', '{}')) = 'object' then
      for k in select jsonb_object_keys(coalesce(old.data -> 'rx', '{}') || coalesce(new.data -> 'rx', '{}')) loop
        if k <> v_uid and (old.data -> 'rx' -> k) is distinct from (new.data -> 'rx' -> k) then
          raise exception 'you can only change your own reaction' using errcode = '42501';
        end if;
      end loop;
    elsif (old.data -> 'rx') is distinct from (new.data -> 'rx') then
      raise exception 'bad reaction' using errcode = '22023';
    end if;
    if jsonb_typeof(coalesce(old.data -> 'rrx', '{}')) = 'object' and jsonb_typeof(coalesce(new.data -> 'rrx', '{}')) = 'object' then
      for e in select jsonb_object_keys(coalesce(old.data -> 'rrx', '{}') || coalesce(new.data -> 'rrx', '{}')) loop
        if jsonb_typeof(coalesce(old.data -> 'rrx' -> e, '{}')) <> 'object' or jsonb_typeof(coalesce(new.data -> 'rrx' -> e, '{}')) <> 'object' then
          raise exception 'bad reaction' using errcode = '22023';
        end if;
        for k in select jsonb_object_keys(coalesce(old.data -> 'rrx' -> e, '{}') || coalesce(new.data -> 'rrx' -> e, '{}')) loop
          if k <> v_uid and (old.data -> 'rrx' -> e -> k) is distinct from (new.data -> 'rrx' -> e -> k) then
            raise exception 'you can only change your own reaction' using errcode = '42501';
          end if;
        end loop;
      end loop;
    elsif (old.data -> 'rrx') is distinct from (new.data -> 'rrx') then
      raise exception 'bad reaction' using errcode = '22023';
    end if;
  end if;

  -- reactions: react -> emoji -> member
  if new.col = 'msgs' and jsonb_typeof(coalesce(old.data -> 'react', '{}')) = 'object' and jsonb_typeof(coalesce(new.data -> 'react', '{}')) = 'object' then
    for e in select jsonb_object_keys(coalesce(old.data -> 'react', '{}') || coalesce(new.data -> 'react', '{}')) loop
      if jsonb_typeof(coalesce(old.data -> 'react' -> e, '{}')) <> 'object' or jsonb_typeof(coalesce(new.data -> 'react' -> e, '{}')) <> 'object' then
        raise exception 'bad reaction' using errcode = '22023';
      end if;
      for k in select jsonb_object_keys(coalesce(old.data -> 'react' -> e, '{}') || coalesce(new.data -> 'react' -> e, '{}')) loop
        if k <> v_uid and (old.data -> 'react' -> e -> k) is distinct from (new.data -> 'react' -> e -> k) then
          raise exception 'you can only change your own reaction' using errcode = '42501';
        end if;
      end loop;
    end loop;
  end if;

  return new;
end $$;

revoke all on function public.tg_docs_author_guard() from public, anon, authenticated;
