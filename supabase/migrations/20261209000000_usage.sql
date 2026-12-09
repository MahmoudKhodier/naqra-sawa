-- The usage counter, per person (spec .ui-climb/notes56/dashboard/spec.md, Part A1; first form .ui-climb/notes55/usage).
-- One row per circle, member, day and feature key: n = times that member used it that day. The counts are linked to
-- the account (uid), so the developer's dashboard (schema report, 20261210000000_report.sql) can show who uses what.
-- Never words, notes, book contents, messages or pictures: only fixed feature keys and counts.
--   usage_add(circle, days)   a member adds the counts this phone kept (site/js/usage.js), at most every 6 hours
-- Nobody reads it through the API: no policies, no grants. The developer reads it on the PC through report.* views.
-- Turning it off from the server: revoke execute on usage_add; phones then hear "no such function" and go quiet.
-- Deleting an account or a circle deletes its rows (on delete cascade); rows older than 400 days are dropped.
-- Safe to re-run.

-- The first form of this table (circle_id, day, key, n, m: anonymous, never shipped) is replaced, with what read it.
drop function if exists public.usage_read(uuid, date, date);
drop view if exists public.usage_totals;
do $$
begin
  if to_regclass('public.usage') is not null
     and not exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = 'usage' and column_name = 'uid') then
    drop table public.usage;
  end if;
end $$;

create table if not exists public.usage (
  circle_id uuid    not null references public.circles (id) on delete cascade,
  uid       uuid    not null references auth.users (id) on delete cascade,
  day       date    not null,
  key       text    not null,
  n         integer not null default 0,
  primary key (circle_id, uid, day, key)
);
create index if not exists usage_uid_day_idx on public.usage (uid, day);
create index if not exists usage_day_idx on public.usage (day);
alter table public.usage enable row level security;          -- no policies: no direct reads or writes
revoke all on table public.usage from public, anon, authenticated;

-- p_days = {"2026-12-08": {"throw": 3, "rd.open": 5}}: per day and key, the times used. Written as the caller
-- (uid = auth.uid()), never anyone else.
-- Refuses a caller who is not a member (42501) and a batch that is not an object or is over 16 KB (22023); skips,
-- without failing the rest, a day that is not a real date or is outside Cairo's today -8 .. +1, a key that is not
-- ^[a-z][a-z0-9.]{1,23}$, a value that is not a number, a count under 1, and a new key past 120 per member, circle
-- and day. n is clamped to 500 a call and 1,000,000 a row.
create or replace function public.usage_add(p_circle uuid, p_days jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me    uuid := (select auth.uid());
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_day   date;
  v_dk    text;
  v_dv    jsonb;
  v_k     text;
  v_v     jsonb;
  v_n     numeric;
begin
  if v_me is null or p_circle is null or not public.is_member(p_circle) then
    raise exception 'not a member of this circle' using errcode = '42501';
  end if;
  if p_days is null or jsonb_typeof(p_days) <> 'object' or octet_length(p_days::text) > 16384 then
    raise exception 'bad usage batch' using errcode = '22023';
  end if;
  -- one batch at a time per member and circle (the 120-keys-a-day count stays true)
  perform pg_advisory_xact_lock(hashtext('usage:' || p_circle::text || ':' || v_me::text));

  for v_dk, v_dv in select * from jsonb_each(p_days) loop
    if v_dk !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(v_dv) <> 'object' then continue; end if;
    begin
      v_day := v_dk::date;
    exception when others then
      continue;
    end;
    if v_day < v_today - 8 or v_day > v_today + 1 then continue; end if;

    for v_k, v_v in select * from jsonb_each(v_dv) loop
      if v_k !~ '^[a-z][a-z0-9.]{1,23}$' then continue; end if;
      if jsonb_typeof(v_v) <> 'number' then continue; end if;
      v_n := floor((v_v #>> '{}')::numeric);
      if v_n < 1 then continue; end if;
      v_n := least(v_n, 500);
      -- at most 120 keys per member, circle and day: a new one past that is skipped
      if not exists (select 1 from public.usage u
                      where u.circle_id = p_circle and u.uid = v_me and u.day = v_day and u.key = v_k)
         and (select count(*) from public.usage u
               where u.circle_id = p_circle and u.uid = v_me and u.day = v_day) >= 120 then
        continue;
      end if;
      insert into public.usage as u (circle_id, uid, day, key, n)
           values (p_circle, v_me, v_day, v_k, v_n::int)
      on conflict (circle_id, uid, day, key) do update
         set n = least(u.n::bigint + excluded.n, 1000000)::int;
    end loop;
  end loop;

  -- keep 400 days (checked on about 2% of the calls: no cron needed)
  if random() < 0.02 then
    delete from public.usage where circle_id = p_circle and day < v_today - 400;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.usage_add(uuid, jsonb) from public, anon;
grant execute on function public.usage_add(uuid, jsonb) to authenticated;
