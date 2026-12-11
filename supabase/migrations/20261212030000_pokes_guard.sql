-- The nudge limit on the server (notes63 B4-4, 2026-12-11). Re-creates `public.tg_docs_owner_guard()` whole; it
-- replaces the function of 20261029120000_owner_guard.sql (that file is never edited; the trigger stays as it was).
--
-- Unchanged: prog/<book>~<uid> is written only by that member; pokes/<id> {from, to, kind, …} are sent in your own
-- name only, nobody rewrites one, the sender or a circle owner/admin deletes it.
--
-- New, for REMINDERS only («تذكير» / «فكّر»: every poke that is not a cheer and not an invite, see v_rem below):
--   * it must name its sender (`from` = me) and someone to send it to (`to`);
--   * at most one from me to the same member about the same book (`b`, '' = none) per Cairo day; counted by the
--     rows' server time (`updated_at`, set by tg_docs_touch, so a back-dated `at` changes nothing); the same doc
--     written again (a retry, an upsert of its own id) is not a second one. A deleted poke is a tombstone with no
--     content (tg_docs_touch), so a reminder its sender deletes no longer counts: the app never deletes one, only a
--     crafted request could, and then the member gets a second reminder that day (no worse than before);
--   * refused to a member on a personal break today (`profiles.data.away = {from, to}`, Cairo's today in
--     from..to) or who turned reminders off (`profiles.data.noNudge` truthy).
-- Cheers (`kind` 'cheer', any `why`) and invites (`kind` 'join' / 'invite', or `why` 'join'; notes63 B5) pass as
-- before. The profile is read as the caller (RLS: people who share a circle); a profile the caller can't see
-- refuses nothing.
-- Errors: 42501 with a message starting 'nudge refused' (break / reminders off) or 'nudge limit' (one a day).
-- Older apps map 42501 to «مقدرتش أحفظ — يمكن التعديل ده مش مسموح لك»; this build tells them apart (P.mapErr).

create or replace function public.tg_docs_owner_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v_old text;
  v_kind text;
  v_why text;
  v_to text;
  v_b text;
  v_rem boolean;
  v_today date;
  v_prof jsonb;
  v_away jsonb;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col not in ('prog', 'pokes') then return new; end if;

  if new.col = 'prog' then
    if tg_op = 'UPDATE' and not old.deleted then
      v_old := old.data ->> 'u';
      if v_old is not null and v_old <> v_uid then
        raise exception 'only that member can change their reading progress' using errcode = '42501';
      end if;
    end if;
    if not new.deleted and new.data ? 'u'
       and (new.data ->> 'u' <> v_uid or right(new.id, length(v_uid) + 1) <> '~' || v_uid) then
      raise exception 'you can only write your own reading progress' using errcode = '42501';
    end if;
    return new;
  end if;

  -- pokes
  if tg_op = 'INSERT' or old.deleted then
    if new.deleted then return new; end if;
    if new.data ? 'from' and new.data ->> 'from' <> v_uid then
      raise exception 'you can only cheer or nudge in your own name' using errcode = '42501';
    end if;
    v_kind := coalesce(new.data ->> 'kind', '');
    v_why := coalesce(new.data ->> 'why', '');
    v_rem := not (v_kind in ('cheer', 'join', 'invite') or v_why = 'join');
    if not v_rem then return new; end if;

    -- a reminder
    v_to := coalesce(new.data ->> 'to', '');
    if coalesce(new.data ->> 'from', '') <> v_uid or v_to = '' then
      raise exception 'nudge refused: a reminder names its sender and who it is for' using errcode = '42501';
    end if;
    v_b := coalesce(new.data ->> 'b', '');
    v_today := (now() at time zone 'Africa/Cairo')::date;

    if v_to ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      select p.data into v_prof from public.profiles p where p.user_id = v_to::uuid;
    end if;
    if v_prof is not null then
      if coalesce(v_prof ->> 'noNudge', '') in ('1', 'true') then
        raise exception 'nudge refused: reminders are off for this member' using errcode = '42501';
      end if;
      v_away := v_prof -> 'away';
      if jsonb_typeof(v_away) = 'object'
         and coalesce(v_away ->> 'from', '') ~ '^\d{4}-\d\d-\d\d$' and coalesce(v_away ->> 'to', '') ~ '^\d{4}-\d\d-\d\d$' then
        begin
          v_rem := v_today between (v_away ->> 'from')::date and (v_away ->> 'to')::date;
        exception when others then
          v_rem := false;                                     -- not a real date: no break
        end;
        if v_rem then
          raise exception 'nudge refused: this member is on a break' using errcode = '42501';
        end if;
      end if;
    end if;

    -- one a day per sender, member and book: two at the same moment wait for each other
    perform pg_advisory_xact_lock(hashtextextended('nudge|' || new.circle_id::text || '|' || v_uid || '|' || v_to || '|' || v_b, 0));
    if exists (
      select 1 from public.docs d
       where d.circle_id = new.circle_id and d.col = 'pokes' and d.id <> new.id
         and d.data ->> 'from' = v_uid and d.data ->> 'to' = v_to and coalesce(d.data ->> 'b', '') = v_b
         and not (coalesce(d.data ->> 'kind', '') in ('cheer', 'join', 'invite') or coalesce(d.data ->> 'why', '') = 'join')
         and (d.updated_at at time zone 'Africa/Cairo')::date = v_today
    ) then
      raise exception 'nudge limit: one reminder a day for this member and book' using errcode = '42501';
    end if;
    return new;
  end if;
  v_old := old.data ->> 'from';
  if v_old is null then return new; end if;                  -- older data without a sender
  if new.deleted then
    if v_old = v_uid or public.member_role(old.circle_id) in ('owner', 'admin') then return new; end if;
    raise exception 'only the sender can delete this' using errcode = '42501';
  end if;
  if v_old <> v_uid or (new.data ->> 'from') is distinct from v_old then
    raise exception 'only the sender can change this' using errcode = '42501';
  end if;
  -- the sender may rewrite their own poke, but not turn a cheer or an invite into a reminder past the rules above
  if (coalesce(old.data ->> 'kind', '') in ('cheer', 'join', 'invite') or coalesce(old.data ->> 'why', '') = 'join')
     and not (coalesce(new.data ->> 'kind', '') in ('cheer', 'join', 'invite') or coalesce(new.data ->> 'why', '') = 'join') then
    raise exception 'nudge refused: a cheer stays a cheer' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function public.tg_docs_owner_guard() from public, anon, authenticated;

drop trigger if exists docs_owner_guard on public.docs;
create trigger docs_owner_guard before insert or update on public.docs
  for each row execute function public.tg_docs_owner_guard();

-- the count above: a sender's pokes in a circle
create index if not exists docs_pokes_from_idx on public.docs (circle_id, (data ->> 'from')) where col = 'pokes';
