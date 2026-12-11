-- «اقترح ميعاد تاني» (notes63 B3): a member suggests another time for a book session; a planner picks one.
-- Two more own keys on a session doc (col 'sessions', see 20261205000000_sessions_guard.sql):
--   alt:   {uid: ISO}  the time this member suggests (one each; a new one replaces the old)
--   altAt: {uid: ISO}  when they suggested it (orders the planner's «الجديد ليك» line)
-- Here:
--   * every member writes only their own `alt` / `altAt` key (D.update -> doc_merge, as `going`); a new `alt` must
--     be a real time in the future; `altAt` a real time; either may be taken off (null / gone);
--   * a planner (owner, admin, the book's adder) may take off anyone's keys (the app clears them all when a session
--     moves), never set them for someone else;
--   * everything else as before.
-- Replaces public.tg_docs_sessions_guard() from 20261205000000_sessions_guard.sql (re-created whole below; the
-- helpers sess_fields_ok / sess_going_ok and the trigger stay as they are). Safe to re-run.

-- an ISO time string ('2026-12-12T18:00:00.000Z'), and, with p_future, later than now
create or replace function public.sess_iso_ok(p jsonb, p_future boolean)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  v timestamptz;
begin
  if p is null or jsonb_typeof(p) <> 'string' then return false; end if;
  if (p #>> '{}') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$' then return false; end if;
  begin
    v := (p #>> '{}')::timestamptz;
  exception when others then
    return false;
  end;
  return not p_future or v > now();
end $$;

-- an own-key map (`alt` with p_future, `altAt` without) from p_old to p_new: p_uid's own key is set to a good time or
-- taken off; anyone else's key stays as it was, or (p_plan) is taken off. A JSON null map counts as empty.
create or replace function public.sess_alt_ok(p_old jsonb, p_new jsonb, p_uid text, p_plan boolean, p_future boolean)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  o  jsonb := case when p_old is null or jsonb_typeof(p_old) = 'null' then '{}'::jsonb else p_old end;
  n  jsonb := case when p_new is null or jsonb_typeof(p_new) = 'null' then '{}'::jsonb else p_new end;
  k  text;
  nv jsonb;
begin
  if p_old is not distinct from p_new then return true; end if; -- untouched (an answer, a planner's other edit)
  if jsonb_typeof(o) <> 'object' then o := '{}'::jsonb; end if; -- a broken old value: whatever replaces it is checked
  if jsonb_typeof(n) <> 'object' then return false; end if;
  for k in select jsonb_object_keys(o) union select jsonb_object_keys(n) loop
    nv := case when n -> k is null or jsonb_typeof(n -> k) = 'null' then null else n -> k end;
    if (o -> k) is not distinct from (n -> k) then continue; end if;
    if k = p_uid then
      if nv is not null and not public.sess_iso_ok(nv, p_future) then return false; end if;
    elsif nv is not null or not p_plan then
      return false;
    end if;
  end loop;
  return true;
end $$;

create or replace function public.tg_docs_sessions_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid  text := (select auth.uid())::text;
  v_new  boolean;
  v_b    text;
  v_plan boolean;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'sessions' then return new; end if;
  if tg_op = 'INSERT' and new.deleted then return new; end if; -- a tombstone carries nothing (an upsert that deletes)

  v_new := tg_op = 'INSERT' or old.deleted;                  -- a new session (or a deleted id written again)
  v_b := case when v_new then new.data ->> 'b' else old.data ->> 'b' end;
  v_plan := coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false)
         or exists (select 1 from public.docs d
                     where d.circle_id = new.circle_id and d.col = 'books' and d.id = v_b and not d.deleted
                       and d.data ->> 'addedBy' = v_uid);

  if v_new then
    if not v_plan then
      raise exception 'only who plans this book can make a session' using errcode = '42501';
    end if;
    if (new.data ->> 'by') is distinct from v_uid then
      raise exception 'a session is made in your own name' using errcode = '42501';
    end if;
    if not exists (select 1 from public.docs d
                    where d.circle_id = new.circle_id and d.col = 'books' and d.id = v_b and not d.deleted) then
      raise exception 'a session belongs to a book of this circle' using errcode = '42501';
    end if;
    if not public.sess_fields_ok(new.data) then
      raise exception 'not a valid session' using errcode = '22023';
    end if;
    if not public.sess_going_ok(null, new.data -> 'going', v_uid) then
      raise exception 'you answer only for yourself' using errcode = '42501';
    end if;
    if not public.sess_alt_ok(null, new.data -> 'alt', v_uid, false, true)
       or not public.sess_alt_ok(null, new.data -> 'altAt', v_uid, false, false) then
      raise exception 'you suggest a time only for yourself, in the future' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.deleted then
    if v_plan then return new; end if;
    raise exception 'only who plans this book can delete a session' using errcode = '42501';
  end if;

  if (new.data ->> 'b') is distinct from (old.data ->> 'b') or (new.data ->> 'by') is distinct from (old.data ->> 'by') then
    raise exception 'a session''s book and maker never change' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(new.data -> 'going', '{}'::jsonb)) <> 'object'
     or not public.sess_going_ok(old.data -> 'going', new.data -> 'going', v_uid) then
    raise exception 'you answer only for yourself' using errcode = '42501';
  end if;
  if not public.sess_alt_ok(old.data -> 'alt', new.data -> 'alt', v_uid, v_plan, true)
     or not public.sess_alt_ok(old.data -> 'altAt', new.data -> 'altAt', v_uid, v_plan, false) then
    raise exception 'you suggest a time only for yourself, in the future' using errcode = '42501';
  end if;
  if (new.data - 'going' - 'alt' - 'altAt') is distinct from (old.data - 'going' - 'alt' - 'altAt') then
    if not v_plan then
      raise exception 'only who plans this book can change a session' using errcode = '42501';
    end if;
    if not public.sess_fields_ok(new.data) then
      raise exception 'not a valid session' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.tg_docs_sessions_guard() from public, anon, authenticated;
-- the guard runs as the caller, so members keep the helpers; anon never
revoke all on function public.sess_iso_ok(jsonb, boolean) from public, anon;
revoke all on function public.sess_alt_ok(jsonb, jsonb, text, boolean, boolean) from public, anon;
grant execute on function public.sess_iso_ok(jsonb, boolean) to authenticated;
grant execute on function public.sess_alt_ok(jsonb, jsonb, text, boolean, boolean) to authenticated;
