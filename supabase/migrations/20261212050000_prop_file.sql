-- notes63 B13: a book suggestion comes with its file; the admins' decision publishes it or drops it.
-- Each block below is its own change (B13-1 … B13-4), so one can be taken back alone. Safe to re-run.
--
-- Where a suggestion's file lives: the `books` bucket, '<circle>/prop/<suggester uid>/<suggestion id>/<file>.pdf'.
--   * the suggester uploads it while suggesting (before the suggestion is saved, or while it is still undecided);
--   * until a live circle book names it, only the suggester, the owner and admins read it (an admin may open it to
--     decide); once a book is published from it, every member reads it, as any circle book's file;
--   * it counts toward the circle's 400 MB for book files (book_files_bytes counts every '<circle>/…' file but the
--     private ones, so these too).
--
-- Replaces (re-created whole here; the earlier files are never edited):
--   * policy "books: members read"        from 20261030002000_private_books.sql (now also leaves out 'prop/');
--   * function tg_docs_books_guard()      from 20261105000100_books_guard.sql (B13-2: an admin's publish may name
--                                           the suggester as the book's adder);
--   * function books_can_upload()         from 20261212000000_members_guard.sql (B13-4);
--   * function tg_docs_book_publish_mark() from 20261212000000_members_guard.sql (B13-2: also marks it accepted).

-- ---------------------------------------------------------------------
-- B13-1: the file goes up with the suggestion
-- ---------------------------------------------------------------------
-- whether a suggestion carries a file (`file.parts`, one part at least)
create or replace function public.prop_has_file(p_data jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_data -> 'file') = 'object'
                  and jsonb_typeof(p_data -> 'file' -> 'parts') = 'array'
                  and jsonb_array_length(p_data -> 'file' -> 'parts') > 0, false);
$$;

-- '<circle>/prop/<uid>/<suggestion id>/<file>.pdf', exactly
create or replace function public.prop_file_name_ok(p_circle uuid, p_name text, p_uid text, p_prop text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_prop ~ '^[A-Za-z0-9_-]{1,64}$' and p_uid ~ '^[0-9a-f-]{36}$'
                  and p_name ~ ('^' || p_circle::text || '/prop/' || p_uid || '/' || p_prop || '/[A-Za-z0-9_-]{1,64}\.pdf$'), false);
$$;

-- the upload: my own folder, a suggestion not saved yet or mine and undecided, within the circle's 400 MB
create or replace function public.books_prop_can_upload(p_name text, p_meta jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  f      text[] := string_to_array(p_name, '/');
  v_uid  text := (select auth.uid())::text;
  v_c    uuid;
  v_d    jsonb;
  v_del  boolean;
  v_used bigint;
  v_size bigint := case when p_meta ->> 'size' ~ '^[0-9]{1,18}$' then (p_meta ->> 'size')::bigint else 0 end;
begin
  if v_uid is null or array_length(f, 1) <> 5 or f[2] <> 'prop' or not public.is_member_text(f[1]) then return false; end if;
  v_c := f[1]::uuid;
  if not public.prop_file_name_ok(v_c, p_name, v_uid, f[4]) then return false; end if;
  select d.data, d.deleted into v_d, v_del from public.docs d
   where d.circle_id = v_c and d.col = 'proposals' and d.id = f[4];
  if found and (v_del or (v_d ->> 'by') is distinct from v_uid or public.js_truthy(v_d -> 'ok')
                or public.js_truthy(v_d -> 'no') or public.js_truthy(v_d -> 'chosen')) then
    return false;
  end if;
  v_used := public.book_files_bytes(v_c);
  return v_used < public.book_files_cap() and v_used + v_size <= public.book_files_cap();   -- refused once at the line
end $$;

-- who reads it: the suggester, the owner and admins; every member once a live book of the circle names it
create or replace function public.books_prop_can_read(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  f   text[] := string_to_array(p_name, '/');
  v_c uuid;
begin
  if array_length(f, 1) <> 5 or f[2] <> 'prop' or not public.is_member_text(f[1]) then return false; end if;
  v_c := f[1]::uuid;
  if f[3] = (select auth.uid())::text then return true; end if;
  if coalesce(public.member_role(v_c) in ('owner', 'admin'), false) then return true; end if;
  return exists (select 1 from public.docs b
                  where b.circle_id = v_c and b.col = 'books' and not b.deleted
                    and jsonb_typeof(b.data -> 'parts') = 'array'
                    and b.data -> 'parts' @> jsonb_build_array(jsonb_build_object('id', p_name)));
end $$;

revoke all on function public.prop_has_file(jsonb) from public, anon;
grant execute on function public.prop_has_file(jsonb) to authenticated;
revoke all on function public.prop_file_name_ok(uuid, text, text, text) from public, anon;
grant execute on function public.prop_file_name_ok(uuid, text, text, text) to authenticated;
revoke all on function public.books_prop_can_upload(text, jsonb) from public, anon;
grant execute on function public.books_prop_can_upload(text, jsonb) to authenticated;
revoke all on function public.books_prop_can_read(text) from public, anon;
grant execute on function public.books_prop_can_read(text) to authenticated;

-- every member reads a circle book's file, as before, but neither private files nor suggestions' files
drop policy if exists "books: members read" on storage.objects;
create policy "books: members read" on storage.objects for select to authenticated
  using (bucket_id = 'books' and public.is_member_text((storage.foldername(name))[1])
         and coalesce((storage.foldername(name))[2], '') not in ('private', 'prop'));
drop policy if exists "books: suggestion read" on storage.objects;
create policy "books: suggestion read" on storage.objects for select to authenticated
  using (bucket_id = 'books' and coalesce((storage.foldername(name))[2], '') = 'prop'
         and public.books_prop_can_read(name));
drop policy if exists "books: suggestion upload" on storage.objects;
create policy "books: suggestion upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'books' and coalesce((storage.foldername(name))[2], '') = 'prop'
              and public.books_prop_can_upload(name, metadata));
-- deleting one: "books: members delete" (20261105000100_books_guard.sql) already covers it: its uploader (the
-- suggester), the owner or an admin

-- the suggestion doc: `file = {parts: [{id, from, to, bytes}], size, sizes?, fp, lang, toc?, cover?}` — the book's
-- details read from the PDF on the suggester's phone, so «اقبله» makes the book without the file. Only the suggester
-- puts it there, naming files in their own folder of that suggestion that are really there, while it is undecided and
-- the circle is within its cap (the upload policy is best effort, as in B1-2); once decided it never changes.
create or replace function public.tg_docs_prop_file_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_old  jsonb;
  v_f    jsonb;
  v_p    jsonb;
  v_n    int;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'proposals' or new.deleted then return new; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;                                              -- an upsert: the update that follows decides
  end if;
  v_old := case when tg_op = 'UPDATE' and not old.deleted then old.data -> 'file' end;
  v_f := new.data -> 'file';
  if v_f is not distinct from v_old then return new; end if;
  if tg_op = 'UPDATE' and not old.deleted
     and (public.js_truthy(old.data -> 'ok') or public.js_truthy(old.data -> 'no') or public.js_truthy(old.data -> 'chosen')) then
    raise exception 'a suggestion''s file stays as it was once it is decided' using errcode = '42501';
  end if;
  if v_f is null or jsonb_typeof(v_f) = 'null' then return new; end if;   -- taken off (the author guard says who)
  if (new.data ->> 'by') is distinct from v_uid then
    raise exception 'only the suggester puts a file on a suggestion' using errcode = '42501';
  end if;
  if jsonb_typeof(v_f) <> 'object' or jsonb_typeof(v_f -> 'parts') <> 'array' then
    raise exception 'a suggestion''s file is {parts: [...]}' using errcode = '22023';
  end if;
  v_n := jsonb_array_length(v_f -> 'parts');
  if v_n < 1 or v_n > 40 then
    raise exception 'a suggestion''s file has 1 to 40 parts' using errcode = '22023';
  end if;
  for v_p in select * from jsonb_array_elements(v_f -> 'parts') loop
    if jsonb_typeof(v_p) <> 'object' or jsonb_typeof(v_p -> 'id') <> 'string'
       or not public.prop_file_name_ok(new.circle_id, v_p ->> 'id', v_uid, new.id) then
      raise exception 'a suggestion''s file is in its suggester''s own folder of that suggestion' using errcode = '42501';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'books' and o.name = v_p ->> 'id') then
      raise exception 'a suggestion''s file must be uploaded first' using errcode = '42501';
    end if;
  end loop;
  if public.book_files_bytes(new.circle_id) > public.book_files_cap() then
    raise exception 'the circle''s book files are over their cap (storage limit)' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function public.tg_docs_prop_file_guard() from public, anon, authenticated;

drop trigger if exists docs_prop_file_guard on public.docs;
create trigger docs_prop_file_guard before insert or update on public.docs
  for each row execute function public.tg_docs_prop_file_guard();

-- ---------------------------------------------------------------------
-- B13-2: the decision publishes it
-- ---------------------------------------------------------------------
-- «اقبله» on a suggestion with a file writes the circle book at once, from that file, in its suggester's name: the
-- suggester stays its adder and planner (B1-8b's intent). So the books guard (re-created whole from
-- 20261105000100_books_guard.sql; only the INSERT branch changes) lets the owner or an admin add a book whose
-- `addedBy` is the author of the live suggestion it names in `proposal`, while that suggestion has no book yet; anyone
-- else still adds in their own name only.
create or replace function public.tg_docs_books_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_by   text;
  v_ok   boolean;
  v_free constant text[] := array['title', 'author', 'lang', 'status', 'cover', 'toc', 'doneAt'];
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'books' then return new; end if;

  if tg_op = 'INSERT' or old.deleted then
    -- a new book (or a removed id written again) is added in your own name; tombstones carry nothing and pass
    if not new.deleted and new.data ? 'addedBy' and (new.data ->> 'addedBy') is distinct from v_uid then
      -- notes63 B13-2: the owner or an admin publishing a suggestion names its suggester
      if not (coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false)
              and coalesce(new.data ->> 'proposal', '') <> ''
              and exists (select 1 from public.docs p
                           where p.circle_id = new.circle_id and p.col = 'proposals' and p.id = new.data ->> 'proposal'
                             and not p.deleted and p.data ->> 'by' = new.data ->> 'addedBy'
                             and not public.js_truthy(p.data -> 'chosen'))) then
        raise exception 'you can only add a book in your own name' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  v_by := old.data ->> 'addedBy';
  v_ok := (v_by is not null and v_by = v_uid) or coalesce(public.member_role(old.circle_id) in ('owner', 'admin'), false);

  if new.deleted then
    if v_ok then return new; end if;
    raise exception 'only who added a book, or the circle owner or an admin, can remove it' using errcode = '42501';
  end if;

  if (new.data ->> 'addedBy') is distinct from v_by then
    raise exception 'who added a book cannot change' using errcode = '42501';
  end if;

  -- the suggestion a book came from never changes (a book re-pointed at a waiting suggestion would open its file)
  if (new.data ->> 'proposal') is distinct from (old.data ->> 'proposal') then
    raise exception 'a book''s suggestion cannot change' using errcode = '42501';
  end if;

  if not v_ok and (new.data - v_free) is distinct from (old.data - v_free) then
    raise exception 'only who added a book, or the circle owner or an admin, can change its plan or file' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function public.tg_docs_books_guard() from public, anon, authenticated;

-- a circle book names a suggestion's file only when it is that suggestion's book (`proposal`), the file in its
-- suggester's folder of it and one of the files the suggestion names: so no other book (and no other suggestion's
-- book) can publish a waiting file. A live book changing its parts must already be that suggestion's chosen book.
create or replace function public.tg_docs_book_prop_parts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_prop text := coalesce(new.data ->> 'proposal', '');
  v_by   text;
  v_pd   jsonb;
  v_p    jsonb;
  v_id   text;
begin
  if (select auth.uid()) is null then return new; end if;   -- service role, maintenance jobs
  if new.col <> 'books' or new.deleted or jsonb_typeof(new.data -> 'parts') <> 'array' then return new; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;                                              -- an upsert: the update that follows decides
  end if;
  if tg_op = 'UPDATE' and not old.deleted and (old.data -> 'parts') is not distinct from (new.data -> 'parts') then return new; end if;
  for v_p in select * from jsonb_array_elements(new.data -> 'parts') loop
    v_id := case when jsonb_typeof(v_p) = 'object' then v_p ->> 'id' end;
    if coalesce(split_part(v_id, '/', 2), '') <> 'prop' and coalesce(split_part(v_id, '/', 1), '') <> 'prop' then continue; end if;
    if v_pd is null then
      select p.data into v_pd from public.docs p
       where p.circle_id = new.circle_id and p.col = 'proposals' and p.id = v_prop and not p.deleted;
      v_by := v_pd ->> 'by';
    end if;
    if v_prop = '' or v_by is null or not public.prop_file_name_ok(new.circle_id, v_id, v_by, v_prop)
       or not public.prop_has_file(v_pd)
       or not (v_pd -> 'file' -> 'parts') @> jsonb_build_array(jsonb_build_object('id', v_id))
       or not exists (select 1 from storage.objects o where o.bucket_id = 'books' and o.name = v_id)
       or (tg_op = 'UPDATE' and not old.deleted and (v_pd ->> 'chosen') is distinct from new.id) then
      raise exception 'a book takes a suggestion''s file only as that suggestion''s book' using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;

revoke all on function public.tg_docs_book_prop_parts() from public, anon, authenticated;

drop trigger if exists docs_book_prop_parts on public.docs;
create trigger docs_book_prop_parts before insert or update on public.docs
  for each row execute function public.tg_docs_book_prop_parts();

-- the suggestion is marked with its book in the same write (re-created whole from 20261212000000_members_guard.sql),
-- and now also accepted (`ok = {by, at}`) when the owner or an admin published it without accepting it first: so
-- «اقبله» is one write, and the suggester's «اتقبل» line (B1-9) has its time
create or replace function public.tg_docs_book_publish_mark()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.col <> 'books' or new.deleted or coalesce(new.data ->> 'proposal', '') = '' then return null; end if;
  if tg_op = 'UPDATE' and not old.deleted then return null; end if;
  update public.docs
     set data = data || jsonb_build_object('chosen', new.id)
              || case when not public.js_truthy(data -> 'ok') and (select auth.uid()) is not null
                           and coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false)
                      then jsonb_build_object('ok', jsonb_build_object('by', (select auth.uid())::text,
                                                    'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
                      else '{}'::jsonb end
   where circle_id = new.circle_id and col = 'proposals' and id = new.data ->> 'proposal' and not deleted
     and not public.js_truthy(data -> 'chosen');
  return null;
end $$;

revoke all on function public.tg_docs_book_publish_mark() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- B13-3: «مش دلوقتي», or the suggestion withdrawn or deleted, deletes its file; the owner's sweep finds what's left
-- ---------------------------------------------------------------------
-- The app deletes the file itself (Storage files go through the Storage API): the admin's «مش دلوقتي», the
-- suggester's or an admin's «امسح الاقتراح» (the file first, then the doc), and the suggester's own phone for one of
-- theirs that nothing needs any more. What is still left (an older app deleted or turned it down, a phone went
-- offline) the owner's sweep deletes: suggestions' files an hour old that no live book names and no live suggestion
-- still waiting (not turned down, no book yet) names. jsonb (the fake server can't load `returns table`).
create or replace function public.prop_files_stray(p_circle uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.member_role(p_circle) in ('owner', 'admin'), false) then
    raise exception 'only the circle owner or an admin sweeps its files' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', o.name,
                     'size', case when o.metadata ->> 'size' ~ '^[0-9]{1,18}$' then (o.metadata ->> 'size')::bigint else 0 end) order by o.name)
      from storage.objects o
     where o.bucket_id = 'books' and split_part(o.name, '/', 1) = p_circle::text and split_part(o.name, '/', 2) = 'prop'
       and o.created_at < now() - interval '1 hour'
       and not exists (select 1 from public.docs b
                        where b.circle_id = p_circle and b.col = 'books' and not b.deleted
                          and jsonb_typeof(b.data -> 'parts') = 'array'
                          and b.data -> 'parts' @> jsonb_build_array(jsonb_build_object('id', o.name)))
       and not exists (select 1 from public.docs p
                        where p.circle_id = p_circle and p.col = 'proposals' and not p.deleted
                          and not public.js_truthy(p.data -> 'no') and not public.js_truthy(p.data -> 'chosen')
                          and public.prop_has_file(p.data)
                          and p.data -> 'file' -> 'parts' @> jsonb_build_array(jsonb_build_object('id', o.name)))
  ), '[]'::jsonb);
end $$;

revoke all on function public.prop_files_stray(uuid) from public, anon;
grant execute on function public.prop_files_stray(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- B13-4: B1-8b's upload after acceptance only for a suggestion that has no file
-- ---------------------------------------------------------------------
-- A plain member uploads a circle book's file ('<circle>/<file>') only for their own accepted suggestion that came
-- without one; one with its file is published from that file («اقبله», or «نزّله للحلقة»), never a second upload.
-- Still through member_may_add_book, so taking B1-8b back (it then answers false) closes this too.
create or replace function public.member_may_upload_book(p_circle uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.is_member(p_circle) then return false; end if;
  return exists (select 1 from public.docs d
                  where d.circle_id = p_circle and d.col = 'proposals' and not d.deleted
                    and d.data ->> 'by' = (select auth.uid())::text
                    and public.js_truthy(d.data -> 'ok') and not public.js_truthy(d.data -> 'no')
                    and not public.js_truthy(d.data -> 'chosen') and not public.prop_has_file(d.data)
                    and public.member_may_add_book(p_circle, d.id));
end $$;

-- re-created whole from 20261212000000_members_guard.sql: member_may_add_book(v_c, null) → member_may_upload_book(v_c)
create or replace function public.books_can_upload(p_name text, p_meta jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  f      text[] := string_to_array(p_name, '/');
  v_c    uuid;
  v_used bigint;
  v_size bigint := case when p_meta ->> 'size' ~ '^[0-9]{1,18}$' then (p_meta ->> 'size')::bigint else 0 end;
begin
  if array_length(f, 1) <> 2 or not public.is_member_text(f[1]) then return false; end if;
  v_c := f[1]::uuid;
  if not (coalesce(public.member_role(v_c) in ('owner', 'admin'), false) or public.member_may_upload_book(v_c)) then
    return false;
  end if;
  v_used := public.book_files_bytes(v_c);
  return v_used < public.book_files_cap() and v_used + v_size <= public.book_files_cap();   -- refused once at the line
end $$;

revoke all on function public.member_may_upload_book(uuid) from public, anon, authenticated;
revoke all on function public.books_can_upload(text, jsonb) from public, anon;
grant execute on function public.books_can_upload(text, jsonb) to authenticated;
