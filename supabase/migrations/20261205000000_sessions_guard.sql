-- «جلسة الكتاب» (R4 of round 48's spec): a book's meeting, col 'sessions', one doc per session:
--   {b, start (ISO), url (https), w?, note?, by, at, status: 'on' | 'cancelled', changedAt, cby?, going: {uid: 1 | 0}}
-- Here:
--   * a planner of the book (the circle's owner, an admin, or whoever added the book: V.canPlan) makes one, in their
--     own name, on a live circle book, with an https link; and only a planner edits, cancels or deletes it;
--   * the book and who made it never change;
--   * every member (the planner too) writes only their own key in `going` (1 = «جاي», 0 = «مش هقدر»); nobody
--     answers for someone else, not even when making the session.
-- Safe to re-run.

-- the fields a session may hold (what the app writes); `going` is checked on its own below
create or replace function public.sess_fields_ok(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p -> 'b') = 'string'
     and jsonb_typeof(p -> 'by') = 'string'
     and coalesce(p ->> 'start', '') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'
     and coalesce(p ->> 'url', '') ~ '^https://[^\s"''<>\\]+$'
     and length(p ->> 'url') <= 300
     and coalesce(p ->> 'status', 'on') in ('on', 'cancelled')
     and (p -> 'w' is null or jsonb_typeof(p -> 'w') = 'string')
     and (p -> 'note' is null or (jsonb_typeof(p -> 'note') = 'string' and length(p ->> 'note') <= 300))
     and (p -> 'going' is null or jsonb_typeof(p -> 'going') = 'object')
$$;

-- `going` from p_old to p_new: only p_uid's own key changes, and only to 0 or 1
create or replace function public.sess_going_ok(p_old jsonb, p_new jsonb, p_uid text)
returns boolean language sql immutable set search_path = '' as $$
  select not exists (
    select 1
      from (select jsonb_object_keys(coalesce(p_old, '{}'::jsonb)) as k
            union select jsonb_object_keys(coalesce(p_new, '{}'::jsonb))) ks
     where (ks.k <> p_uid and (p_old -> ks.k) is distinct from (p_new -> ks.k))
        or (ks.k = p_uid and coalesce(p_new, '{}'::jsonb) ? ks.k and (p_new -> ks.k) not in ('0'::jsonb, '1'::jsonb))
  )
$$;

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
  if (new.data - 'going') is distinct from (old.data - 'going') then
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
revoke all on function public.sess_fields_ok(jsonb) from public, anon;
revoke all on function public.sess_going_ok(jsonb, jsonb, text) from public, anon;
grant execute on function public.sess_fields_ok(jsonb) to authenticated;
grant execute on function public.sess_going_ok(jsonb, jsonb, text) to authenticated;

drop trigger if exists docs_sessions_guard on public.docs;
create trigger docs_sessions_guard before insert or update on public.docs
  for each row when (new.col = 'sessions') execute function public.tg_docs_sessions_guard();
