-- Voice notes in «المجلس» (round 50, owner change 7 of .ui-climb/notes48/spec-v2.md). Safe to re-run.
-- Adds to 20261204000000_pics.sql (never edited): a voice note reuses the pictures' bucket, policies and budgets.
--
-- A voice note is an ordinary message (col 'msgs') with aud: {p, sec, kb} and the stand-in text «🎙 رسالة صوتية»
-- (pt: 1) that older apps print. Its one file sits beside the sender's pictures, named after the message:
--   '<circle>/<book>/<uid>/<message id>.webm'   (or .ogg; .m4a for MP4/AAC from Safari)
--   '<circle>/_c/<uid>/<message id>.webm'       a message with no book (the circle's «عام» of «المجلس»: b = '_c')
-- So the pictures' storage policies cover it: the circle's members read it; the sender, the owner, an admin, the
-- book's adder (or anyone once the book is gone) delete it (a '_c' file: only the sender, the owner, an admin); the
-- upload policy counts it as one full file toward the 30 a day and its bytes in the circle's 200 MB ("pictures and
-- voice").
--
-- What changes here:
--   the bucket takes audio/webm, audio/ogg and audio/mp4 too (still 2 MB a file: the app records ~32 kbit/s, so
--     3 minutes is under 1 MB);
--   pic_path_kind knows the audio names (circle books and '_c' only: no thumbnail, no «صوري» audio, no picture in
--     '_c'); pics_can_upload takes an audio file in '_c' (no book to be live), pics_can_delete keeps '_c' files to
--     their sender, the owner and admins;
--   a guard on msgs (tg_docs_voice_guard): a new voice note is your own file of that very message, in your folder of
--     its book (or '_c' for a message with no book), admitted by aud_admit (the file is there; 30 a day counted with
--     the pictures in pic_admits; the circle's 200 MB counted with the pictures' files); `aud` never changes
--     afterwards and the message stays on its book; a picture doc never names an audio file; pic_admit (a picture's
--     backstop) counts the voice notes' bytes in the circle's 200 MB too;
--   pics_files (the owner's sweep and a book's removal) keeps the files of live voice notes of live books (and of
--     '_c'), so a voice note is cleaned up the same way as a picture once its message is deleted (also by an older
--     app) or its book goes.
-- Not guarded (it needs hand-written calls and only touches your own note): deleting your own voice file and
-- uploading another under its name.

-- ---------------------------------------------------------------------
-- the bucket: audio too
-- ---------------------------------------------------------------------
update storage.buckets
   set allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'audio/webm', 'audio/ogg', 'audio/mp4']
 where id = 'pics';

-- ---------------------------------------------------------------------
-- paths: '<…>/<id>.webm|ogg|m4a' is a circle file ('c'), like a picture's (never '_t', never private); the folder
-- '_c' (a message with no book) holds voice notes only
-- ---------------------------------------------------------------------
create or replace function public.pic_path_kind(p_name text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  f text[] := string_to_array(p_name, '/');
  n int := coalesce(array_length(string_to_array(p_name, '/'), 1), 0);
  v_aud boolean;
begin
  if p_name is null or p_name like '%..%' then return null; end if;
  v_aud := coalesce(f[n] ~ '^[A-Za-z0-9-]{6,64}\.(webm|ogg|m4a)$', false);
  if not v_aud and f[n] !~ '^[A-Za-z0-9-]{6,64}(_t)?\.(webp|jpg|png)$' then return null; end if;
  if not v_aud and f[2] = '_c' then return null; end if;
  if n = 4 and f[2] <> 'private' and f[2] ~ '^[A-Za-z0-9_.~:@+-]{1,200}$' and f[3] ~ '^[0-9a-f-]{36}$' then return 'c'; end if;
  if not v_aud and n = 5 and f[2] = 'private' and f[4] = 'pics' and f[3] ~ '^[0-9a-f-]{36}$' then return 'p'; end if;
  return null;
end $$;

-- pics_can_upload as in 20261204000000_pics.sql, but a file in '_c' (a voice note with no book) needs no live book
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
  if k = 'c' and f[2] <> '_c' and not public.pic_live_book(f[1]::uuid, f[2]) then return false; end if;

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

  -- a name a live picture already names is never written again
  if exists (select 1 from public.docs d
              where d.circle_id = f[1]::uuid and not d.deleted
                and d.col = case when k = 'c' then 'pics' else 'data/users/' || v_uid || '/my/pics' end
                and p_name in (d.data ->> 'path', d.data ->> 'th')) then
    return false;
  end if;

  -- today's pictures and voice notes of this member (files uploaded today, or admitted today: the larger)
  select count(*) filter (where o.name !~ '_t\.[a-z]+$'), count(*) into v_n, v_all
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like '%/' || v_uid || '/%'
     and split_part(o.name, '/', 3) = v_uid
     and o.created_at >= public.pic_day_start();
  v_n := greatest(v_n, (select count(*) from public.pic_admits a where a.uid = v_uid::uuid and a.at >= public.pic_day_start()));
  if v_full and v_n >= 30 then return false; end if;
  if v_all >= 60 then return false; end if;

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

-- pics_can_delete as in 20261204000000_pics.sql, but '_c' is no book that could be gone: only the sender, the owner
-- and admins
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
  if f[2] = '_c' then return false; end if;
  select d.data into v_book from public.docs d where d.circle_id = f[1]::uuid and d.col = 'books' and d.id = f[2] and not d.deleted;
  if not found then return true; end if;                     -- the book is gone: its leftover files
  return coalesce((v_book ->> 'addedBy') = v_uid, false);    -- whoever may delete the book
end $$;

-- ---------------------------------------------------------------------
-- the backstop for a voice note, as pic_admit for a picture: at the message's own committed write
-- ---------------------------------------------------------------------
create or replace function public.aud_admit(p_circle uuid, p_path text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_fs   bigint;
  v_n    int;
  v_used bigint;
begin
  if v_uid is null or not public.is_member(p_circle) then
    raise exception 'not a member of this circle' using errcode = '42501';
  end if;
  if public.pic_path_kind(p_path) is distinct from 'c' or p_path !~ '\.(webm|ogg|m4a)$'
     or split_part(p_path, '/', 1) <> p_circle::text or split_part(p_path, '/', 3) <> v_uid then
    raise exception 'a voice note is a file in your own folder' using errcode = '42501';
  end if;
  if split_part(p_path, '/', 2) <> '_c'
     and not exists (select 1 from public.docs d where d.circle_id = p_circle and d.col = 'books'
                        and d.id = split_part(p_path, '/', 2) and not d.deleted) then
    raise exception 'a voice note goes on a book of the circle (or on none: _c)' using errcode = '42501';
  end if;

  -- one at a time per member, then per circle (the same order as the pictures)
  perform pg_advisory_xact_lock(hashtext('pics-u:' || v_uid));
  perform pg_advisory_xact_lock(hashtext('pics-c:' || p_circle::text));

  select public.pic_size(o.metadata) into v_fs from storage.objects o where o.bucket_id = 'pics' and o.name = p_path;
  if not found then raise exception 'the voice note''s file is not uploaded' using errcode = '42501'; end if;

  -- 30 a day with the pictures (Cairo's day; a delete gives nothing back)
  delete from public.pic_admits a where a.uid = v_uid::uuid and a.at < now() - interval '3 days';
  select count(*) into v_n from public.pic_admits a where a.uid = v_uid::uuid and a.at >= public.pic_day_start();
  if v_n >= 30 then raise exception '30 pictures and voice notes a day at most' using errcode = '42501'; end if;

  -- the circle's 200 MB: the files live pictures and live voice notes name, plus this one
  select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
    from storage.objects o
   where o.bucket_id = 'pics' and o.name like p_circle::text || '/%'
     and (exists (select 1 from public.docs d where d.circle_id = p_circle and d.col = 'pics' and not d.deleted
                    and o.name in (d.data ->> 'path', d.data ->> 'th'))
          or exists (select 1 from public.docs m where m.circle_id = p_circle and m.col = 'msgs' and not m.deleted
                       and m.data -> 'aud' ->> 'p' = o.name));
  if v_used >= 209715200 or v_used + v_fs > 209715200 then
    raise exception 'no room left for pictures and voice notes' using errcode = '42501';
  end if;

  insert into public.pic_admits (uid, circle_id, kind) values (v_uid::uuid, p_circle, 'a');
end $$;
revoke all on function public.aud_admit(uuid, text) from public, anon;
grant execute on function public.aud_admit(uuid, text) to authenticated;

-- pic_admit as in 20261204000000_pics.sql, with the circle's 200 MB counting the live voice notes' files too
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

  perform pg_advisory_xact_lock(hashtext('pics-u:' || v_uid));
  if p_kind = 'c' then perform pg_advisory_xact_lock(hashtext('pics-c:' || p_circle::text)); end if;

  select public.pic_size(o.metadata) into v_fs from storage.objects o where o.bucket_id = 'pics' and o.name = p_path;
  if not found then raise exception 'the picture''s file is not uploaded' using errcode = '42501'; end if;
  select public.pic_size(o.metadata) into v_ts from storage.objects o where o.bucket_id = 'pics' and o.name = p_th;
  if not found then raise exception 'the picture''s thumbnail is not uploaded' using errcode = '42501'; end if;
  if v_ts > 262144 then raise exception 'a thumbnail is 256 KB at most' using errcode = '42501'; end if;

  delete from public.pic_admits a where a.uid = v_uid::uuid and a.at < now() - interval '3 days';
  select count(*) into v_n from public.pic_admits a where a.uid = v_uid::uuid and a.at >= public.pic_day_start();
  if v_n >= 30 then raise exception '30 pictures a day at most' using errcode = '42501'; end if;

  if p_kind = 'c' then
    select coalesce(sum(public.pic_size(o.metadata)), 0) into v_used
      from storage.objects o
     where o.bucket_id = 'pics' and o.name like p_circle::text || '/%'
       and (exists (select 1 from public.docs d where d.circle_id = p_circle and d.col = 'pics' and not d.deleted
                      and o.name in (d.data ->> 'path', d.data ->> 'th'))
            or exists (select 1 from public.docs m where m.circle_id = p_circle and m.col = 'msgs' and not m.deleted
                         and m.data -> 'aud' ->> 'p' = o.name));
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
-- the guard: msgs with aud (and no picture doc names an audio file)
-- ---------------------------------------------------------------------
create or replace function public.tg_docs_voice_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v_aud jsonb;
  v_p   text;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col = 'pics' and not new.deleted
     and (coalesce(new.data ->> 'path', '') ~ '\.(webm|ogg|m4a)$' or coalesce(new.data ->> 'th', '') ~ '\.(webm|ogg|m4a)$') then
    raise exception 'a picture is an image file' using errcode = '42501';
  end if;
  if new.col <> 'msgs' then return new; end if;
  -- an upsert of a key already there: the UPDATE that follows judges it (as in the other guards)
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;
  end if;
  v_aud := coalesce(new.data -> 'aud', 'null'::jsonb);

  if tg_op = 'INSERT' or old.deleted then                    -- a new message (or a deleted id written again)
    if new.deleted or v_aud = 'null'::jsonb then return new; end if;
    if jsonb_typeof(v_aud) <> 'object' or coalesce(jsonb_typeof(v_aud -> 'p'), '') <> 'string'
       or coalesce(jsonb_typeof(v_aud -> 'sec'), '') <> 'number' or coalesce(jsonb_typeof(v_aud -> 'kb'), '') <> 'number'
       or (v_aud ->> 'sec')::numeric <= 0 or (v_aud ->> 'sec')::numeric > 200
       or (v_aud ->> 'kb')::numeric < 0 or (v_aud ->> 'kb')::numeric > 2048 then
      raise exception 'a voice note is {p, sec (≤ 200), kb}' using errcode = '22023';
    end if;
    v_p := v_aud ->> 'p';
    -- your own file of this very message, in your folder of the message's book
    if (new.data ->> 'by') is distinct from v_uid
       or split_part(v_p, '/', 1) <> new.circle_id::text
       or split_part(v_p, '/', 2) is distinct from (new.data ->> 'b')
       or split_part(v_p, '/', 3) <> v_uid
       or split_part(v_p, '/', 4) not in (new.id || '.webm', new.id || '.ogg', new.id || '.m4a') then
      raise exception 'a voice note is your own file of that message' using errcode = '42501';
    end if;
    perform public.aud_admit(new.circle_id, v_p);            -- the file is there, 30 a day, the circle's 200 MB
    return new;
  end if;

  if new.deleted then return new; end if;                    -- who may delete: the author guard (author, owner, admins)
  if coalesce(old.data -> 'aud', 'null'::jsonb) is distinct from v_aud then
    raise exception 'a voice note cannot change' using errcode = '42501';
  end if;
  if v_aud <> 'null'::jsonb and (new.data -> 'b') is distinct from (old.data -> 'b') then
    raise exception 'a voice note stays on its book' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.tg_docs_voice_guard() from public, anon, authenticated;

drop trigger if exists docs_voice_guard on public.docs;
create trigger docs_voice_guard before insert or update on public.docs
  for each row execute function public.tg_docs_voice_guard();

-- ---------------------------------------------------------------------
-- the owner's sweep and a book's removal: as in 20261204000000_pics.sql, and a live voice note of a live book (not
-- the book being removed) or of no book ('_c') keeps its file
-- ---------------------------------------------------------------------
create or replace function public.pics_files(p_circle uuid, p_book text default null)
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
                        and o.name in (d.data ->> 'path', d.data ->> 'th'))
     and not exists (select 1 from public.docs m
                      where m.circle_id = p_circle and m.col = 'msgs' and not m.deleted and m.data -> 'aud' ->> 'p' = o.name
                        and (p_book is null or (m.data ->> 'b') is distinct from p_book)
                        and (m.data ->> 'b' = '_c'
                             or exists (select 1 from public.docs b where b.circle_id = p_circle and b.col = 'books'
                                          and b.id = m.data ->> 'b' and not b.deleted)));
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
revoke all on function public.pics_files(uuid, text) from public, anon;
grant execute on function public.pics_files(uuid, text) to authenticated;
