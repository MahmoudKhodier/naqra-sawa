-- notes63 B1: what a plain member («عضو») may still do on their own, and book suggestions with the admins' approval.
-- Each part below is its own block (its own trigger or policy), so one can be taken back alone. Earlier guards stay
-- as they are (nothing here replaces a function of theirs); these triggers add to them. Safe to re-run.
-- Roles: the owner and admins (member_role 'owner' / 'admin'); a book's planners = them + whoever added it (addedBy).

-- ---------------------------------------------------------------------
-- shared helpers (used by the blocks below)
-- ---------------------------------------------------------------------
-- a JSON value as JavaScript's truthiness reads it (null, false, 0, '' and a missing key are false)
create or replace function public.js_truthy(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when v is null then false
              when jsonb_typeof(v) = 'null' then false
              when jsonb_typeof(v) = 'boolean' then v = 'true'::jsonb
              when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric <> 0
              when jsonb_typeof(v) = 'string' then (v #>> '{}') <> ''
              else true end;
$$;

-- whether the caller plans this circle book: the owner, an admin, or whoever added it
create or replace function public.book_planner(p_circle uuid, p_book jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.member_role(p_circle) in ('owner', 'admin'), false)
      or coalesce((p_book ->> 'addedBy') = (select auth.uid())::text, false);
$$;

revoke all on function public.js_truthy(jsonb) from public, anon;
grant execute on function public.js_truthy(jsonb) to authenticated;
revoke all on function public.book_planner(uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- B1-1: a circle book's status, finished date and contents are its planners' (owner, admins, adder)
-- ---------------------------------------------------------------------
-- 20261105000100_books_guard.sql let every member change status, doneAt and toc. Now a plain member may only:
--   * fill an EMPTY toc (the reader saves the file's outline into book.toc when it has none: reader.js tocList);
--   * move a book being read to «خلّصناها» (status 'done' + doneAt) once everyone reading it finished it — the
--     «انقلوه على «خلّصناها»» card (v-together.js) shows that button to every member. Readers as the app counts them
--     (G.reads in game.js): prog.in when set (truthy = in), else the adder, else nobody for a book added from
--     2026-12-01 (G.JOIN_V), else whoever has read in it. The server asks: at least two members finished it
--     (prog.finished) and every reader did.

-- whether everyone reading this circle book finished it (and at least two members did)
create or replace function public.book_all_finished(p_circle uuid, p_id text, p_book jsonb)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_fin  int := 0;
  v_left int := 0;
  r      record;
  v_in   boolean;
  v_read boolean;
begin
  if not public.is_member(p_circle) then return false; end if;
  for r in select m.user_id::text as u, d.data
             from public.circle_members m
             left join public.docs d on d.circle_id = p_circle and d.col = 'prog' and d.id = p_id || '~' || m.user_id::text and not d.deleted
            where m.circle_id = p_circle loop
    if public.js_truthy(r.data -> 'finished') then v_fin := v_fin + 1; end if;
    if r.data is not null and r.data ? 'in' and jsonb_typeof(r.data -> 'in') <> 'null' then
      v_in := public.js_truthy(r.data -> 'in');
    elsif (p_book ->> 'addedBy') = r.u then
      v_in := true;
    elsif left(coalesce(p_book ->> 'addedAt', ''), 10) >= '2026-12-01' then
      v_in := false;
    else
      v_read := r.data is not null and (public.js_truthy(r.data -> 'finished') or public.js_truthy(r.data -> 'from')
                 or (jsonb_typeof(r.data -> 'done') = 'object' and r.data -> 'done' <> '{}'::jsonb)
                 or (jsonb_typeof(r.data -> 'seen') = 'array' and jsonb_array_length(r.data -> 'seen') > 0));
      v_in := v_read;
    end if;
    if v_in and not public.js_truthy(r.data -> 'finished') then v_left := v_left + 1; end if;
  end loop;
  return v_fin >= 2 and v_left = 0;
end $$;

create or replace function public.tg_docs_book_state_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v_toc jsonb;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'books' or tg_op <> 'UPDATE' or old.deleted or new.deleted then return new; end if;
  if public.book_planner(old.circle_id, old.data) then return new; end if;

  if (new.data -> 'status') is distinct from (old.data -> 'status') or (new.data -> 'doneAt') is distinct from (old.data -> 'doneAt') then
    if not coalesce(coalesce(old.data ->> 'status', 'reading') = 'reading' and new.data ->> 'status' = 'done'
                    and jsonb_typeof(new.data -> 'doneAt') = 'string'
                    and public.book_all_finished(old.circle_id, old.id, old.data), false) then
      raise exception 'only who added a book, or the circle owner or an admin, can change its status' using errcode = '42501';
    end if;
  end if;

  if (new.data -> 'toc') is distinct from (old.data -> 'toc') then
    v_toc := old.data -> 'toc';
    if not coalesce((v_toc is null or jsonb_typeof(v_toc) = 'null' or v_toc = '[]'::jsonb) and jsonb_typeof(new.data -> 'toc') = 'array', false) then
      raise exception 'only who added a book, or the circle owner or an admin, can change its contents' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

revoke all on function public.book_all_finished(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.tg_docs_book_state_guard() from public, anon, authenticated;

drop trigger if exists docs_book_state_guard on public.docs;
create trigger docs_book_state_guard before update on public.docs
  for each row execute function public.tg_docs_book_state_guard();

-- ---------------------------------------------------------------------
-- B1-2: who uploads a circle book's PDF, and the circle's cap for them
-- ---------------------------------------------------------------------
-- Before, any member uploaded any number of PDFs (50 MB each) to '<circle>/…' in the `books` bucket; the whole
-- project has 1 GB. Now:
--   * who: the owner and admins, or a member allowed to add a book right now (member_may_add_book: the file of their
--     own accepted suggestion, see the suggester block below; until then nobody else);
--   * where: exactly '<circle>/<file>' (private books keep '<circle>/private/<uid>/<file>', unchanged);
--   * the cap: the circle's book PDFs (every '<circle>/<file>' object, private ones not counted; sizes read like
--     circle_storage_bytes, from metadata.size) stay within 400 MB. The upload policy is best effort (Storage may
--     check it before the size is known, and a signed upload URL skips it), so a book doc that names files is
--     refused too once the circle's book PDFs are over the cap (docs_book_files_cap): the app then removes the
--     files it uploaded, as for any failed add.
create or replace function public.book_files_cap()
returns bigint language sql immutable set search_path = '' as $$ select 419430400::bigint $$;   -- 400 MB a circle

-- bytes of a circle's book PDFs (private books not counted)
create or replace function public.book_files_bytes(p_circle uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,18}$' then (o.metadata ->> 'size')::bigint else 0 end), 0)::bigint
    from storage.objects o
   where o.bucket_id = 'books' and o.name like p_circle::text || '/%' and split_part(o.name, '/', 2) <> 'private';
$$;

-- whether a plain member may add a circle book now (p_prop: the suggestion it is for; null = any): nobody, unless
-- the suggester block below replaces this
create or replace function public.member_may_add_book(p_circle uuid, p_prop text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return false;
end $$;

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
  if not (coalesce(public.member_role(v_c) in ('owner', 'admin'), false) or public.member_may_add_book(v_c, null)) then
    return false;
  end if;
  v_used := public.book_files_bytes(v_c);
  return v_used < public.book_files_cap() and v_used + v_size <= public.book_files_cap();   -- refused once at the line
end $$;

-- what the app shows (the add sheet, the circle details): {bytes, max}
create or replace function public.book_files_usage(p_circle uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(p_circle) then
    raise exception 'not a member of this circle' using errcode = '42501';
  end if;
  return jsonb_build_object('bytes', public.book_files_bytes(p_circle), 'max', public.book_files_cap());
end $$;

-- the backstop: a book doc naming files (new, written again, or its files changed) while the circle is over the cap
create or replace function public.tg_docs_book_files_cap()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;   -- service role, maintenance jobs
  if new.col <> 'books' or new.deleted then return new; end if;
  if jsonb_typeof(new.data -> 'parts') <> 'array' or new.data -> 'parts' = '[]'::jsonb then return new; end if;
  if tg_op = 'UPDATE' and not old.deleted and (old.data -> 'parts') is not distinct from (new.data -> 'parts') then return new; end if;
  if public.book_files_bytes(new.circle_id) > public.book_files_cap() then
    raise exception 'the circle''s book files are over their cap (storage limit)' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function public.book_files_bytes(uuid) from public, anon, authenticated;
revoke all on function public.member_may_add_book(uuid, text) from public, anon, authenticated;
revoke all on function public.books_can_upload(text, jsonb) from public, anon;
grant execute on function public.books_can_upload(text, jsonb) to authenticated;
revoke all on function public.book_files_usage(uuid) from public, anon;
grant execute on function public.book_files_usage(uuid) to authenticated;
revoke all on function public.tg_docs_book_files_cap() from public, anon, authenticated;
revoke all on function public.book_files_cap() from public, anon;
grant execute on function public.book_files_cap() to authenticated;

drop policy if exists "books: members upload" on storage.objects;
create policy "books: members upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'books' and coalesce((storage.foldername(name))[2], '') <> 'private'
              and public.books_can_upload(name, metadata));

drop trigger if exists docs_book_files_cap on public.docs;
create trigger docs_book_files_cap before insert or update on public.docs
  for each row execute function public.tg_docs_book_files_cap();

-- ---------------------------------------------------------------------
-- B1-3: col 'gone' (the XP earned on a removed book: V.deleteBook writes gone/<book id> = {title, wirds, at} first)
-- ---------------------------------------------------------------------
-- It had no guard: any member could delete one (everyone's XP on that book gone) or write a made-up one. Now:
--   * written only by whoever may remove that book (the owner, an admin, its adder), for a live circle book of
--     that id, with `wirds` exactly the book's stored `wirds` (no wirds stored = []);
--   * deleted only by the owner and admins, or by the book's adder while the book is still live (the app takes it
--     back when the book's removal fails).
create or replace function public.tg_docs_gone_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_book jsonb;
  v_live boolean;
begin
  if (select auth.uid()) is null then return new; end if;   -- service role, maintenance jobs
  if new.col <> 'gone' then return new; end if;
  -- nothing changes (a demoted writer's re-save, a tombstone written again)
  if tg_op = 'UPDATE' and old.deleted = new.deleted and old.data is not distinct from new.data then return new; end if;

  select d.data into v_book from public.docs d
   where d.circle_id = new.circle_id and d.col = 'books' and d.id = new.id and not d.deleted;
  v_live := found;

  if new.deleted then
    if tg_op = 'UPDATE' and old.deleted then return new; end if;
    if coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false) then return new; end if;
    if v_live and coalesce((v_book ->> 'addedBy') = (select auth.uid())::text, false) then return new; end if;
    raise exception 'only the circle owner or an admin can remove what a removed book earned' using errcode = '42501';
  end if;

  if not v_live then
    raise exception 'gone/<id> is written only for a circle book of that id, as it is removed' using errcode = '42501';
  end if;
  if not public.book_planner(new.circle_id, v_book) then
    raise exception 'only who may remove a book writes what it earned' using errcode = '42501';
  end if;
  if (new.data -> 'wirds') is distinct from coalesce(v_book -> 'wirds', '[]'::jsonb) then
    raise exception 'gone/<id> keeps the book''s own portions' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function public.tg_docs_gone_guard() from public, anon, authenticated;

drop trigger if exists docs_gone_guard on public.docs;
create trigger docs_gone_guard before insert or update on public.docs
  for each row execute function public.tg_docs_gone_guard();
