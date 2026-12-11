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

-- whether a plain member may add a circle book now (p_prop: the suggestion it is for; null = any).
-- B1-8b (the owner's default, its own commit so it can be taken back alone: then this returns false and only the
-- owner and admins upload): the member whose own suggestion was accepted (`ok`), not refused (`no`) and has no book
-- yet (`chosen`) uploads its file and adds its book, and so becomes the book's adder (and its planner).
create or replace function public.member_may_add_book(p_circle uuid, p_prop text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.is_member(p_circle) then return false; end if;
  return exists (select 1 from public.docs d
                  where d.circle_id = p_circle and d.col = 'proposals' and not d.deleted
                    and (p_prop is null or d.id = p_prop)
                    and d.data ->> 'by' = (select auth.uid())::text
                    and public.js_truthy(d.data -> 'ok') and not public.js_truthy(d.data -> 'no')
                    and not public.js_truthy(d.data -> 'chosen'));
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

-- ---------------------------------------------------------------------
-- B1-4: suggestions (col 'proposals'): who decides
-- ---------------------------------------------------------------------
-- The author guard let any member write `votes` and `chosen` on anyone's suggestion, so anyone could hide another
-- member's (old apps list only those without `chosen`). Votes stay one key per member, your own only (author
-- guard). The decision fields — `chosen` (a book id once it is published, 'no' when refused), `ok = {by, at}`
-- (accepted) and `no = {by, at, why?}` (not now) — are set by the owner and admins only. The author may set
-- `chosen` on their own accepted suggestion only to the id of a live circle book made from it (data.proposal).
-- A new suggestion carries none of them (unless an admin writes it). Upserts of a key already there are judged by
-- the update that follows, as in the author guard.
create or replace function public.tg_docs_proposals_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid   text := (select auth.uid())::text;
  v_admin boolean;
  v_ch    text;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'proposals' or new.deleted then return new; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;
  end if;
  v_admin := coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false);
  if v_admin then return new; end if;

  if tg_op = 'INSERT' or old.deleted then
    if public.js_truthy(new.data -> 'chosen') or public.js_truthy(new.data -> 'ok') or public.js_truthy(new.data -> 'no') then
      raise exception 'only the circle owner or an admin decides on a suggestion' using errcode = '42501';
    end if;
    return new;
  end if;

  if (new.data -> 'ok') is distinct from (old.data -> 'ok') or (new.data -> 'no') is distinct from (old.data -> 'no') then
    raise exception 'only the circle owner or an admin accepts or turns down a suggestion' using errcode = '42501';
  end if;
  if (new.data -> 'chosen') is distinct from (old.data -> 'chosen') then
    v_ch := new.data ->> 'chosen';
    if not coalesce((old.data ->> 'by') = v_uid
                    and public.js_truthy(old.data -> 'ok') and not public.js_truthy(old.data -> 'chosen')
                    and jsonb_typeof(new.data -> 'chosen') = 'string'
                    and exists (select 1 from public.docs b
                                 where b.circle_id = new.circle_id and b.col = 'books' and b.id = v_ch and not b.deleted
                                   and b.data ->> 'proposal' = new.id), false) then
      raise exception 'only the circle owner or an admin decides on a suggestion' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

revoke all on function public.tg_docs_proposals_guard() from public, anon, authenticated;

-- The author guard, re-created whole from 20261204000000_pics.sql (its latest form; replaces that definition) with one
-- change: on a suggestion, besides `votes` and `chosen`, a non-author may also write `ok` and `no` — the trigger
-- above (docs_proposals_guard) keeps all three decision fields to the owner and admins.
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
                         else array['votes', 'chosen', 'ok', 'no'] end;   -- notes63 B1-4: + ok, no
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

drop trigger if exists docs_proposals_guard on public.docs;
create trigger docs_proposals_guard before insert or update on public.docs
  for each row execute function public.tg_docs_proposals_guard();

-- ---------------------------------------------------------------------
-- B1-6: the news lines of col 'offs' need the right they report
-- ---------------------------------------------------------------------
-- A member could write an `offs` doc in their own name, and a «يوم إجازة / تعديل خطة» line showed in the news and
-- «الجديد ليك» with nothing changed (Off.items, offdays.js). Its writers in the app: a circle day off (offdays.js
-- change: {by, at, add, date | wd}) — the owner and admins; a book's own day off (changeBook: {kind: 'plan', b,
-- what: {k: 'off', …}}) and every plan change (V.savePlan in v-books.js, shift.js, range.js: {kind: 'plan', b, what,
-- end0, end1}) — that book's planners (owner, admins, its adder). A line naming a book that isn't live: the owner
-- and admins. Deleting one stays as the author guard says (the author, the owner, an admin: «رجّعها»).
create or replace function public.tg_docs_offs_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_book jsonb;
begin
  if (select auth.uid()) is null then return new; end if;   -- service role, maintenance jobs
  if new.col <> 'offs' or new.deleted then return new; end if;
  if tg_op = 'UPDATE' and not old.deleted and old.data is not distinct from new.data then return new; end if;
  if coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false) then return new; end if;
  if new.data ->> 'kind' = 'plan' or coalesce(new.data ->> 'b', '') <> '' then
    select d.data into v_book from public.docs d
     where d.circle_id = new.circle_id and d.col = 'books' and d.id = new.data ->> 'b' and not d.deleted;
    if found and public.book_planner(new.circle_id, v_book) then return new; end if;
    raise exception 'only who plans that book writes its plan news' using errcode = '42501';
  end if;
  raise exception 'only the circle owner or an admin sets the circle''s days off' using errcode = '42501';
end $$;

revoke all on function public.tg_docs_offs_guard() from public, anon, authenticated;

drop trigger if exists docs_offs_guard on public.docs;
create trigger docs_offs_guard before insert or update on public.docs
  for each row execute function public.tg_docs_offs_guard();

-- ---------------------------------------------------------------------
-- B1-7: who adds a circle book
-- ---------------------------------------------------------------------
-- Before, any member added circle books. Now a new circle book (or a removed id written again) comes from the owner or
-- an admin, or from a member allowed by member_may_add_book for the suggestion the doc names in `data.proposal`
-- (their own accepted one: see the suggester block; until then nobody). A plain member suggests instead
-- («اقترح كتاب», col 'proposals'). Private books are another col and stay as they were. An upsert of a key already
-- there is judged by the update that follows (the books guard), as in the author guard.
create or replace function public.tg_docs_books_add_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;   -- service role, maintenance jobs
  if new.col <> 'books' or new.deleted then return new; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;
  end if;
  if tg_op = 'UPDATE' and not old.deleted then return new; end if;
  if coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false) then return new; end if;
  if coalesce(new.data ->> 'proposal', '') <> '' and public.member_may_add_book(new.circle_id, new.data ->> 'proposal') then
    return new;
  end if;
  raise exception 'only the circle owner or an admin adds a book; suggest it instead' using errcode = '42501';
end $$;

revoke all on function public.tg_docs_books_add_guard() from public, anon, authenticated;

drop trigger if exists docs_books_add_guard on public.docs;
create trigger docs_books_add_guard before insert or update on public.docs
  for each row execute function public.tg_docs_books_add_guard();

-- ---------------------------------------------------------------------
-- B1-8: a suggestion published as a book: marked in the same transaction, at most one book
-- ---------------------------------------------------------------------
-- An accepted suggestion («اتقبل ✓ — مستني الملف») becomes a book through the add sheet, whose doc names it in
-- `data.proposal`. Before the book is written its suggestion's row is locked (two adds at once wait for each other)
-- and must be live and not chosen yet; after it is written the suggestion's `chosen` becomes the book's id, in the
-- same transaction: a book saved always has its suggestion marked, a failed save marks nothing, and one suggestion
-- makes one book at most. (The app still writes `chosen` itself after the save, for a database without this; the
-- same value.)
create or replace function public.tg_docs_book_publish_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_prop jsonb;
begin
  if new.col <> 'books' or new.deleted or coalesce(new.data ->> 'proposal', '') = '' then return new; end if;
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;                                              -- an upsert: the update that follows decides
  end if;
  if tg_op = 'UPDATE' and not old.deleted then return new; end if;
  select d.data into v_prop from public.docs d
   where d.circle_id = new.circle_id and d.col = 'proposals' and d.id = new.data ->> 'proposal' and not d.deleted
   for update;
  if not found then
    raise exception 'that suggestion is not there' using errcode = '42501';
  end if;
  if public.js_truthy(v_prop -> 'chosen') then
    raise exception 'that suggestion already has its book' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.tg_docs_book_publish_mark()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.col <> 'books' or new.deleted or coalesce(new.data ->> 'proposal', '') = '' then return null; end if;
  if tg_op = 'UPDATE' and not old.deleted then return null; end if;
  update public.docs set data = data || jsonb_build_object('chosen', new.id)
   where circle_id = new.circle_id and col = 'proposals' and id = new.data ->> 'proposal' and not deleted
     and not public.js_truthy(data -> 'chosen');
  return null;
end $$;

revoke all on function public.tg_docs_book_publish_check() from public, anon, authenticated;
revoke all on function public.tg_docs_book_publish_mark() from public, anon, authenticated;

drop trigger if exists docs_book_publish_check on public.docs;
create trigger docs_book_publish_check before insert or update on public.docs
  for each row execute function public.tg_docs_book_publish_check();
drop trigger if exists docs_book_publish_mark on public.docs;
create trigger docs_book_publish_mark after insert or update on public.docs
  for each row execute function public.tg_docs_book_publish_mark();
