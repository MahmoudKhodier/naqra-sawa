-- «خط إيدي يبان للحلقة»: a page of a member's free-hand ink («قلم») shared with the circle is a copy in col 'ink',
-- id '<uid>~<book>~<page>', data {b, page, by, at, v, ar, s, th?, thb?}. The member's own private page
-- (data/users/<uid>/my/ink) stays the original; the app writes the copy beside it and deletes it (soft) when the
-- page goes back to «ليا بس», is emptied or deleted.
-- Here: a copy is written only in your own name and under your own id ('<your uid>~…'); only its author changes it
-- (and its author never changes); its author, the circle's owner or an admin deletes it. Nobody else.

create or replace function public.tg_docs_ink_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v_by  text;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'ink' then return new; end if;

  if tg_op = 'INSERT' then
    -- a tombstone carries nothing and passes (an upsert that deletes runs this first, then the update below)
    if new.deleted then return new; end if;
    if (new.data ->> 'by') is distinct from v_uid or not starts_with(new.id, v_uid || '~') then
      raise exception 'you can only share your own ink' using errcode = '42501';
    end if;
    return new;
  end if;

  if old.deleted then
    -- a deleted copy written again is a fresh one: in your own name, under your own id
    if not new.deleted and ((new.data ->> 'by') is distinct from v_uid or not starts_with(new.id, v_uid || '~')) then
      raise exception 'you can only share your own ink' using errcode = '42501';
    end if;
    return new;
  end if;

  v_by := old.data ->> 'by';
  if new.deleted then
    if v_by = v_uid or public.member_role(old.circle_id) in ('owner', 'admin') then return new; end if;
    raise exception 'only who drew it, or an admin, can take this ink down' using errcode = '42501';
  end if;
  if v_by is distinct from v_uid then
    raise exception 'only who drew it can change this ink' using errcode = '42501';
  end if;
  if (new.data ->> 'by') is distinct from v_by then
    raise exception 'who drew this ink cannot change' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.tg_docs_ink_guard() from public, anon, authenticated;

drop trigger if exists docs_ink_guard on public.docs;
create trigger docs_ink_guard before insert or update on public.docs
  for each row when (new.col = 'ink') execute function public.tg_docs_ink_guard();
