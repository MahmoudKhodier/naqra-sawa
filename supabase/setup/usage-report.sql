-- The developer's usage report. NOT a migration: run it in the Supabase SQL Editor (or through Claude's connector)
-- whenever you want the numbers. It only reads. The full report, per member with emails, is the dashboard on the PC
-- (schema report, migration 20261210000000_report.sql; tools/dash): this file keeps to totals.
--   Part 1: the usage counter (table public.usage, migration 20261209000000_usage.sql), last 30 days.
--   Part 2: what the app's own data already says (table public.docs), last 30 days: no counter needed for these.
-- Nothing here names a member: both parts count distinct members (uid, `data->>'by'`) but never show them.

-- ---------------------------------------------------------------------------------------------------------------
-- Part 1. The counter, per key over the last 30 days (Cairo days).
--   uses     = times used          members = distinct accounts that used it
--   circles  = circles that used it at all
-- A key missing here was used by nobody (the full list is Use.KEYS in site/js/usage.js).
-- ---------------------------------------------------------------------------------------------------------------
select key,
       sum(n)                    as uses,
       count(distinct uid)       as members,
       count(distinct circle_id) as circles,
       min(day)                  as first_day,
       max(day)                  as last_day
  from public.usage
 where day >= (now() at time zone 'Africa/Cairo')::date - 30
 group by key
 order by members desc, uses desc, key;

-- ---------------------------------------------------------------------------------------------------------------
-- Part 2. Already in the data: live docs written in the last 30 days, by collection.
--   docs     = how many         authors = distinct `by` (who wrote them; not shown)
--   circles  = circles with any
-- e.g. notes, msgs (messages), pics, throws, pokes, reacts, evrx, heads, ink, sessions, offs, prog, …
-- ---------------------------------------------------------------------------------------------------------------
-- A member's private docs live under `data/users/<uid>/…`: folded into `data/users/*/…`, so no member id shows.
select regexp_replace(col, '^data/users/[^/]+', 'data/users/*') as col,
       count(*)                          as docs,
       count(distinct data->>'by')       as authors,
       count(distinct circle_id)         as circles
  from public.docs
 where updated_at > now() - interval '30 days'
   and not deleted
 group by 1
 order by docs desc;

-- The news lines in `offs` by kind: 'plan' (planner tools; `what.k` says which), 'ai', none = a circle day off.
select coalesce(data->>'kind', 'off')                            as kind,
       case when data->>'kind' = 'plan' then data->'what'->>'k' end as what,
       count(*)                                                  as docs,
       count(distinct data->>'by')                               as authors,
       count(distinct circle_id)                                 as circles
  from public.docs
 where col = 'offs'
   and updated_at > now() - interval '30 days'
   and not deleted
 group by 1, 2
 order by docs desc;

-- Messages in «المجلس»: voice notes (`aud`), with pictures (`pics`), words only.
select case when data ? 'aud' then 'voice'
            when jsonb_typeof(data->'pics') = 'array' then 'pictures'
            else 'words' end                                     as kind,
       count(*)                                                  as messages,
       count(distinct data->>'by')                               as authors,
       count(distinct circle_id)                                 as circles
  from public.docs
 where col = 'msgs'
   and updated_at > now() - interval '30 days'
   and not deleted
 group by 1
 order by messages desc;
