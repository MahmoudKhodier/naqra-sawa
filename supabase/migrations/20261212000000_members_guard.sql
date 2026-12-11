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
