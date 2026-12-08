-- The circle's owner and its admins have no daily cap on pictures and voice notes (30 full pictures and 60 files a
-- day stay for everyone else). Everything else stays as it was: the circle's 200 MB, the 50 MB of one's own «صوري»,
-- the 256 KB thumbnail, the paths and who may write. Their pictures still go in pic_admits (today's count stays true).
-- pics_usage tells the app: dayFree true, and a dayMax no one reaches (an app from before dayFree checks
-- today + n > dayMax).
-- Safe to re-run.

create or replace function public.pic_day_free(p_circle uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.member_role(p_circle) in ('owner', 'admin'), false)
$$;
revoke all on function public.pic_day_free(uuid) from public, anon;
grant execute on function public.pic_day_free(uuid) to authenticated;

-- pics_can_upload as in 20261204120000_voice.sql, with no day cap for the owner and admins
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
  if not public.pic_day_free(f[1]::uuid) then
    if v_full and v_n >= 30 then return false; end if;
    if v_all >= 60 then return false; end if;
  end if;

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

-- aud_admit as in 20261204120000_voice.sql, with no day cap for the owner and admins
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
  if v_n >= 30 and not public.pic_day_free(p_circle) then raise exception '30 pictures and voice notes a day at most' using errcode = '42501'; end if;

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

-- pic_admit as in 20261204120000_voice.sql, with no day cap for the owner and admins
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
  if v_n >= 30 and not public.pic_day_free(p_circle) then raise exception '30 pictures a day at most' using errcode = '42501'; end if;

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

-- pics_usage as in 20261204000000_pics.sql, with dayFree for the owner and admins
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
  if public.pic_day_free(p_circle) then
    return jsonb_build_object('bytes', v_bytes, 'max', 209715200, 'mine', v_mine, 'mineMax', 52428800,
                              'today', v_today, 'dayMax', 1000000, 'dayFree', true);
  end if;
  return jsonb_build_object('bytes', v_bytes, 'max', 209715200, 'mine', v_mine, 'mineMax', 52428800,
                            'today', v_today, 'dayMax', 30);
end $$;
revoke all on function public.pics_usage(uuid) from public, anon;
grant execute on function public.pics_usage(uuid) to authenticated;
