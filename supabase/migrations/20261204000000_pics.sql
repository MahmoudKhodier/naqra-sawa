-- R2 (round 49): pictures in «المجلس» and «صوري» for private books. Safe to re-run.
--
-- Files: a private bucket 'pics' (WebP / JPEG / PNG, 2 MB a file at most; the app always re-encodes to WebP or JPEG).
--   '<circle>/<book>/<uid>/<picId>.webp' (+ '<picId>_t.webp', the thumbnail)   a circle book's picture: every member reads
--   '<circle>/private/<uid>/pics/<picId>.webp' (+ '_t')                        «صوري» on a private book: only <uid> reads it
-- Every rule goes through SECURITY DEFINER helpers (they read storage.objects and docs past RLS, owned by postgres):
--   upload  in your own folder, while a member; a circle picture only on a live circle book;
--           fewer than 30 full pictures today for you (Cairo's day; thumbnails not counted, 60 files in all);
--           the circle's pictures (full files + thumbnails) stay within 200 MB, a budget of its own, apart from
--           circle_storage_bytes (the PDFs' meter); your private pictures within 50 MB of your own.
--           The size of the file being written is counted when the Storage API already knows it; if it fills it in
--           later, one file (≤ 2 MB) can pass the line. Uploads are taken one at a time per member and per circle
--           (an advisory lock), so two phones can't both take the last slot.
--   delete  the uploader, the circle's owner or an admin, whoever may delete the book (its adder), and any member once
--           the book is gone (its leftovers); a private picture only by its owner.
--   no UPDATE policy: a picture's file never changes (immutable names; upsert is refused).
-- Docs:
--   col 'pics' (one doc per picture: {b, by, at, path, th, w, h, kb, cap?, pl, pin?, msg?, ch?}) gets a guard of its own:
--     created only in your own name, on a live circle book, with files in your own folder of that book, a valid place;
--     the author may change cap and pl; the owner, admins and the book's adder may change pl and pin; nothing else
--     changes; deleted by the author, the owner, an admin, the book's adder, or anyone once the book is gone.
--   col 'msgs': the author guard is re-created whole (20261103000000_rx_guard.sql) with: a message's `pics` (1–10
--     picture ids) must be the sender's own live pictures of that book, made for that message; they never change
--     afterwards; a deleted id written again follows the rules of a new item.
-- RPCs: pics_usage(circle) for the app's friendly messages and the meter; pics_files(circle) for the owner's sweep.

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

  -- today's pictures of this member, in every circle and in «صوري»
  select count(*) filter (where o.name !~ '_t\.[a-z]+$'), count(*) into v_n, v_all
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/' || v_uid || '/%'
     and split_part(o.name, '/', 3) = v_uid
     and o.created_at >= public.pic_day_start();
  if v_full and v_n >= 30 then return false; end if;
  if v_all >= 60 then return false; end if;

  if k = 'c' then
    select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
      from storage.objects o
     where o.bucket_id = 'pics' and o.name like f[1] || '/%' and split_part(o.name, '/', 2) <> 'private';
    return v_used + public.pic_size(p_meta) <= 209715200;     -- 200 MB a circle
  end if;
  select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/private/' || v_uid || '/pics/%';
  return v_used + public.pic_size(p_meta) <= 52428800;         -- 50 MB of my own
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
  return (v_book ->> 'addedBy') = v_uid;                     -- whoever may delete the book
end $$;

revoke all on function public.pic_path_kind(text) from public, anon;
revoke all on function public.pic_size(jsonb) from public, anon;
revoke all on function public.pic_live_book(uuid, text) from public, anon;
revoke all on function public.pic_day_start() from public, anon;
revoke all on function public.pics_can_read(text) from public, anon;
revoke all on function public.pics_can_upload(text, jsonb) from public, anon;
revoke all on function public.pics_can_delete(text, uuid) from public, anon;
grant execute on function public.pic_path_kind(text) to authenticated;
grant execute on function public.pic_size(jsonb) to authenticated;
grant execute on function public.pic_live_book(uuid, text) to authenticated;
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
  select count(*) into v_today
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/' || v_uid || '/%' and split_part(o.name, '/', 3) = v_uid
     and o.name !~ '_t\.[a-z]+$' and o.created_at >= public.pic_day_start();
  return jsonb_build_object('bytes', v_bytes, 'max', 209715200, 'mine', v_mine, 'mineMax', 52428800,
                            'today', v_today, 'dayMax', 30);
end $$;

-- the circle's picture files (not the private ones), for the owner's «نضّف ملفات الصور اللي ملهاش صورة»:
-- [{name, size, created_at}, …] oldest first
drop function if exists public.pics_files(uuid);
create function public.pics_files(p_circle uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(public.member_role(p_circle) in ('owner', 'admin'), false) is not true then
    raise exception 'only the circle''s owner or an admin' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', o.name, 'size', public.pic_size(o.metadata), 'created_at', o.created_at) order by o.created_at, o.name)
      from storage.objects o
     where o.bucket_id = 'pics' and o.name like p_circle::text || '/%' and split_part(o.name, '/', 2) <> 'private'), '[]'::jsonb);
end $$;

revoke all on function public.pics_usage(uuid) from public, anon;
revoke all on function public.pics_files(uuid) from public, anon;
grant execute on function public.pics_usage(uuid) to authenticated;
grant execute on function public.pics_files(uuid) to authenticated;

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

create or replace function public.tg_docs_pics_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_role text;
  v_book jsonb;
  v_live boolean;
  v_pre  text;
  v_mine boolean;
  v_mod  boolean;
  k      text;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if tg_op = 'UPDATE' and old.col = 'pics' and (new.col <> 'pics' or new.circle_id <> old.circle_id or new.id <> old.id) then
    raise exception 'a picture cannot move to another place' using errcode = '42501';
  end if;
  if new.col <> 'pics' then return new; end if;

  v_role := public.member_role(new.circle_id);
  select d.data into v_book from public.docs d
   where d.circle_id = new.circle_id and d.col = 'books' and not d.deleted
     and d.id = coalesce(new.data ->> 'b', case when tg_op = 'UPDATE' then old.data ->> 'b' end);
  v_live := found;

  if tg_op = 'INSERT' or old.deleted then
    if new.deleted then return new; end if;                  -- a tombstone carries nothing
    if (new.data ->> 'by') is distinct from v_uid then
      raise exception 'you can only post a picture in your own name' using errcode = '42501';
    end if;
    if not v_live then
      raise exception 'a picture goes on a book of the circle' using errcode = '42501';
    end if;
    v_pre := new.circle_id::text || '/' || (new.data ->> 'b') || '/' || v_uid || '/';
    if coalesce(jsonb_typeof(new.data -> 'path'), '') <> 'string' or coalesce(jsonb_typeof(new.data -> 'th'), '') <> 'string'
       or not starts_with(new.data ->> 'path', v_pre) or not starts_with(new.data ->> 'th', v_pre)
       or public.pic_path_kind(new.data ->> 'path') is distinct from 'c' or public.pic_path_kind(new.data ->> 'th') is distinct from 'c' then
      raise exception 'a picture''s files are in your own folder of its book' using errcode = '42501';
    end if;
    if not public.pic_place_ok(new.data -> 'pl') then
      raise exception 'bad place' using errcode = '22023';
    end if;
    if coalesce(new.data -> 'pin', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb, '0'::jsonb)
       and not (coalesce(v_role in ('owner', 'admin'), false) or (v_book ->> 'addedBy') = v_uid) then
      raise exception 'only the owner, an admin or the book''s planner pins a picture' using errcode = '42501';
    end if;
    return new;
  end if;

  v_mine := (old.data ->> 'by') = v_uid;
  v_mod  := coalesce(v_role in ('owner', 'admin'), false) or (v_live and (v_book ->> 'addedBy') = v_uid);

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
  return new;
end $$;
revoke all on function public.tg_docs_pics_guard() from public, anon, authenticated;

drop trigger if exists docs_pics_guard on public.docs;
create trigger docs_pics_guard before insert or update on public.docs
  for each row execute function public.tg_docs_pics_guard();

-- ---------------------------------------------------------------------
-- msgs: the author guard, as in 20261103000000_rx_guard.sql, with the pictures of a message
-- ---------------------------------------------------------------------
create or replace function public.msg_pics_ok(p_circle uuid, p_id text, p_data jsonb, p_uid text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_ids text[];
  v_n   int;
begin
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

  if tg_op = 'INSERT' or old.deleted then
    -- a new item (or a deleted id written again) is written in your own name; tombstones carry no content and pass
    if not new.deleted and new.data ? 'by' and new.data ->> 'by' <> v_uid then
      raise exception 'you can only post in your own name' using errcode = '42501';
    end if;
    -- a message's pictures: the sender's own live pictures of that book, made for this message (1–10)
    if new.col = 'msgs' and not new.deleted and not public.msg_pics_ok(new.circle_id, new.id, new.data, v_uid) then
      raise exception 'a message''s pictures must be your own pictures for it' using errcode = '42501';
    end if;
    return new;
  end if;

  v_by := old.data ->> 'by';
  if v_by is null then return new; end if;                   -- items without an author (older data)
  v_mine := v_by = v_uid;

  if new.deleted then
    if v_mine or public.member_role(old.circle_id) in ('owner', 'admin') then return new; end if;
    raise exception 'only the author can delete this' using errcode = '42501';
  end if;

  if (new.data ->> 'by') is distinct from v_by then
    raise exception 'the author of an item cannot change' using errcode = '42501';
  end if;

  -- a message's pictures never change once sent (its text and pt may)
  if new.col = 'msgs' and (old.data -> 'pics') is distinct from (new.data -> 'pics') then
    raise exception 'the pictures of a message cannot change' using errcode = '42501';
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
