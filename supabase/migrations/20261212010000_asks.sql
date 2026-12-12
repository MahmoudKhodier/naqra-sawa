-- notes63 B2: requests from members to the admins (site/js/asks.js) and the anonymous pace pulse.
--
-- 1. col 'asks' in docs, one doc per request:
--      {k, b?, w?, d?, p?, r?, nid?, note?, by, at, st: 'open' | 'yes' | 'no' | 'gone', ans?: {by, at, why?}}
--    k: 'off'   a day off on date d (b = that book only; no b = every book)        answered by the owner and admins
--       'more'  a day more for portion w of book b («يوم زيادة»)                     answered by b's planners
--       'heavy' portion w of book b is heavy («الورد ده تقيل»)                        answered by b's planners
--       'page'  page p of book b has a problem (r: miss | blur | flip | other)        answered by b's planners
--       'pin'   pin note nid on top of the news (b = the note's book)               answered by the owner and admins
--    (b's planners = the owner, the admins and whoever added b, as V.canPlan; a book gone since: owner and admins.)
--    Here:
--      * a member asks in their own name, open, with no answer; one open request per member, kind and book (no b
--        counts as one book of its own); a book kind needs a live book of the circle, a pin a live note;
--      * the requester may change their own `note` while it is open, or withdraw it (st 'gone'); nothing else;
--      * who may answer sets st 'yes' or 'no' with ans = {by: themselves, at, why?}; nothing else;
--      * nobody changes k, b or by; a delete is the requester's, the owner's or an admin's.
--    Older apps never read col 'asks'.
-- 2. table pace_votes(circle_id, book, wk, uid, v): «الورد تقيل؟», one answer a member, book and week (wk = the
--    Saturday the week starts on, the app's weeks). RLS: a member reads and writes only their own rows; nobody else
--    (the circle's owner included) ever reads them. pace_tally(circle, book) gives a planner of the book the counts
--    of the newest week answered, only once 2 members answered, never who.
-- Replaces no earlier function. Safe to re-run.

-- ---------------------------------------------------------------------
-- 1. asks
-- ---------------------------------------------------------------------

-- the fields a request may hold when made (what the app writes)
create or replace function public.ask_fields_ok(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object'
     and coalesce(p ->> 'k', '') in ('off', 'more', 'heavy', 'page', 'pin')
     and jsonb_typeof(p -> 'by') = 'string'
     and (p -> 'b' is null or jsonb_typeof(p -> 'b') = 'string')
     and (p -> 'w' is null or jsonb_typeof(p -> 'w') = 'string')
     and (p -> 'nid' is null or jsonb_typeof(p -> 'nid') = 'string')
     and (p -> 'd' is null or coalesce(p ->> 'd', '') ~ '^\d{4}-\d{2}-\d{2}$')
     and (p -> 'p' is null or (jsonb_typeof(p -> 'p') = 'number' and (p ->> 'p')::numeric >= 1 and (p ->> 'p')::numeric <= 100000))
     and (p -> 'r' is null or coalesce(p ->> 'r', '') in ('miss', 'blur', 'flip', 'other'))
     and (p -> 'note' is null or (jsonb_typeof(p -> 'note') = 'string' and length(p ->> 'note') <= 300))
     and (p -> 'at' is null or jsonb_typeof(p -> 'at') = 'string')
     and case p ->> 'k'
           when 'off'   then p -> 'd' is not null
           when 'more'  then p -> 'b' is not null and p -> 'w' is not null
           when 'heavy' then p -> 'b' is not null and p -> 'w' is not null
           when 'page'  then p -> 'b' is not null and p -> 'p' is not null
           when 'pin'   then p -> 'nid' is not null
           else false end
$$;

-- may the caller answer this request (judged on the stored doc's kind and book)
create or replace function public.ask_can_answer(p_circle uuid, p jsonb)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(public.member_role(p_circle) in ('owner', 'admin'), false)
      or (p ->> 'k' in ('more', 'heavy', 'page')
          and exists (select 1 from public.docs d
                       where d.circle_id = p_circle and d.col = 'books' and d.id = p ->> 'b' and not d.deleted
                         and d.data ->> 'addedBy' = (select auth.uid())::text))
$$;

create or replace function public.tg_docs_asks_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v_new boolean;
  v_ans boolean;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'asks' then return new; end if;
  if tg_op = 'INSERT' and new.deleted then return new; end if; -- a tombstone carries nothing

  v_new := tg_op = 'INSERT' or old.deleted;                  -- a new request (or a deleted id written again)
  if v_new then
    if (new.data ->> 'by') is distinct from v_uid then
      raise exception 'a request is made in your own name' using errcode = '42501';
    end if;
    if not public.ask_fields_ok(new.data) then
      raise exception 'not a valid request' using errcode = '42501';
    end if;
    if coalesce(new.data ->> 'st', 'open') <> 'open' or new.data ? 'ans' then
      raise exception 'a request starts open, unanswered' using errcode = '42501';
    end if;
    if new.data ? 'b' and not exists (select 1 from public.docs d
                    where d.circle_id = new.circle_id and d.col = 'books' and d.id = new.data ->> 'b' and not d.deleted) then
      raise exception 'a request is about a book of this circle' using errcode = '42501';
    end if;
    if new.data ->> 'k' = 'pin' and not exists (select 1 from public.docs d
                    where d.circle_id = new.circle_id and d.col = 'notes' and d.id = new.data ->> 'nid' and not d.deleted) then
      raise exception 'a pin request is about a note of this circle' using errcode = '42501';
    end if;
    -- one open request per member, kind and book (two at once wait for each other here)
    perform pg_advisory_xact_lock(hashtext('asks|' || new.circle_id::text || '|' || v_uid || '|' || (new.data ->> 'k') || '|' || coalesce(new.data ->> 'b', '')));
    if exists (select 1 from public.docs d
                where d.circle_id = new.circle_id and d.col = 'asks' and d.id <> new.id and not d.deleted
                  and d.data ->> 'by' = v_uid and d.data ->> 'k' = new.data ->> 'k'
                  and coalesce(d.data ->> 'b', '') = coalesce(new.data ->> 'b', '')
                  and coalesce(d.data ->> 'st', 'open') = 'open') then
      raise exception 'you already asked this; wait for the answer' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.deleted then
    if old.data ->> 'by' = v_uid or coalesce(public.member_role(new.circle_id) in ('owner', 'admin'), false) then
      return new;
    end if;
    raise exception 'only who asked, the owner or an admin deletes a request' using errcode = '42501';
  end if;

  if (new.data ->> 'k') is distinct from (old.data ->> 'k')
     or (new.data ->> 'b') is distinct from (old.data ->> 'b')
     or (new.data ->> 'by') is distinct from (old.data ->> 'by') then
    raise exception 'a request''s kind, book and maker never change' using errcode = '42501';
  end if;

  -- the requester: their own note while open, or withdraw it
  if old.data ->> 'by' = v_uid
     and (new.data - 'note' - 'st') = (old.data - 'note' - 'st')
     and (new.data -> 'note' is null or (jsonb_typeof(new.data -> 'note') = 'string' and length(new.data ->> 'note') <= 300))
     and (((new.data -> 'note') is not distinct from (old.data -> 'note') and (new.data ->> 'st') is not distinct from (old.data ->> 'st'))
          or (coalesce(old.data ->> 'st', 'open') = 'open' and coalesce(new.data ->> 'st', 'open') in ('open', 'gone'))) then
    return new;
  end if;

  -- whoever may answer: st yes or no, with ans in their own name; nothing else
  v_ans := public.ask_can_answer(new.circle_id, old.data);
  if v_ans
     and (new.data - 'st' - 'ans') = (old.data - 'st' - 'ans')
     and coalesce(new.data ->> 'st', '') in ('yes', 'no')
     and coalesce(old.data ->> 'st', 'open') in ('open', 'yes', 'no')
     and jsonb_typeof(new.data -> 'ans') = 'object'
     and new.data -> 'ans' ->> 'by' = v_uid
     and jsonb_typeof(new.data -> 'ans' -> 'at') = 'string'
     and (new.data -> 'ans' -> 'why' is null
          or (jsonb_typeof(new.data -> 'ans' -> 'why') = 'string' and length(new.data -> 'ans' ->> 'why') <= 300))
     and (new.data -> 'ans') - 'by' - 'at' - 'why' = '{}'::jsonb then
    return new;
  end if;
  if not v_ans and old.data ->> 'by' <> v_uid then
    raise exception 'only who may grant it answers a request' using errcode = '42501';
  end if;
  raise exception 'not a change this request takes' using errcode = '42501';
end $$;
revoke all on function public.tg_docs_asks_guard() from public, anon, authenticated;
-- the guard runs as the caller, so members keep the helpers; anon never
revoke all on function public.ask_fields_ok(jsonb) from public, anon;
revoke all on function public.ask_can_answer(uuid, jsonb) from public, anon;
grant execute on function public.ask_fields_ok(jsonb) to authenticated;
grant execute on function public.ask_can_answer(uuid, jsonb) to authenticated;

drop trigger if exists docs_asks_guard on public.docs;
create trigger docs_asks_guard before insert or update on public.docs
  for each row when (new.col = 'asks') execute function public.tg_docs_asks_guard();

-- ---------------------------------------------------------------------
-- 2. pace_votes: «الورد تقيل؟» (anonymous)
-- ---------------------------------------------------------------------

create table if not exists public.pace_votes (
  circle_id uuid        not null references public.circles (id) on delete cascade,
  book      text        not null,
  wk        date        not null,                            -- the Saturday the week starts on
  uid       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  v         smallint    not null check (v in (1, 2, 3)),    -- 1 خفيف, 2 مناسب, 3 تقيل عليّا
  at        timestamptz not null default now(),
  primary key (circle_id, book, wk, uid)
);
alter table public.pace_votes enable row level security;
revoke all on table public.pace_votes from public, anon, authenticated;
grant select, insert, update, delete on table public.pace_votes to authenticated;

-- a week near today (Cairo), a live book of a circle I am in
create or replace function public.pace_ok(p_circle uuid, p_book text, p_wk date)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_member(p_circle)
     and p_wk between (now() at time zone 'Africa/Cairo')::date - 13 and (now() at time zone 'Africa/Cairo')::date + 1
     and exists (select 1 from public.docs d
                  where d.circle_id = p_circle and d.col = 'books' and d.id = p_book and not d.deleted)
$$;
revoke all on function public.pace_ok(uuid, text, date) from public, anon;
grant execute on function public.pace_ok(uuid, text, date) to authenticated;

drop policy if exists pace_votes_select on public.pace_votes;
create policy pace_votes_select on public.pace_votes for select to authenticated
  using (uid = (select auth.uid()));
drop policy if exists pace_votes_insert on public.pace_votes;
create policy pace_votes_insert on public.pace_votes for insert to authenticated
  with check (uid = (select auth.uid()) and public.pace_ok(circle_id, book, wk));
drop policy if exists pace_votes_update on public.pace_votes;
create policy pace_votes_update on public.pace_votes for update to authenticated
  using (uid = (select auth.uid()))
  with check (uid = (select auth.uid()) and public.pace_ok(circle_id, book, wk));
drop policy if exists pace_votes_delete on public.pace_votes;
create policy pace_votes_delete on public.pace_votes for delete to authenticated
  using (uid = (select auth.uid()));

-- The newest week a book was answered in, as counts: {"wk", "n", "light", "ok", "heavy"}, or {"wk", "few": true}
-- while fewer than 2 members (still in the circle) answered it; {} with no answers. Only a planner of the book
-- (owner, admin, its adder) may ask (42501). Never who answered what.
create or replace function public.pace_tally(p_circle uuid, p_book text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_wk  date;
  r     record;
begin
  if v_uid is null or not public.is_member(p_circle) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if not (coalesce(public.member_role(p_circle) in ('owner', 'admin'), false)
          or exists (select 1 from public.docs d
                      where d.circle_id = p_circle and d.col = 'books' and d.id = p_book and not d.deleted
                        and d.data ->> 'addedBy' = v_uid::text)) then
    raise exception 'only who plans this book sees its pulse' using errcode = '42501';
  end if;
  select max(pv.wk) into v_wk
    from public.pace_votes pv
    join public.circle_members m on m.circle_id = pv.circle_id and m.user_id = pv.uid
   where pv.circle_id = p_circle and pv.book = p_book;
  if v_wk is null then return '{}'::jsonb; end if;
  select count(*) as n, count(*) filter (where pv.v = 1) as light, count(*) filter (where pv.v = 2) as ok,
         count(*) filter (where pv.v = 3) as heavy
    into r
    from public.pace_votes pv
    join public.circle_members m on m.circle_id = pv.circle_id and m.user_id = pv.uid
   where pv.circle_id = p_circle and pv.book = p_book and pv.wk = v_wk;
  if r.n < 2 then
    return jsonb_build_object('wk', v_wk::text, 'few', true);
  end if;
  return jsonb_build_object('wk', v_wk::text, 'n', r.n, 'light', r.light, 'ok', r.ok, 'heavy', r.heavy);
end $$;
revoke all on function public.pace_tally(uuid, text) from public, anon;
grant execute on function public.pace_tally(uuid, text) to authenticated;
