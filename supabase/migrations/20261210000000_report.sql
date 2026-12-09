-- The developer's dashboard: a read-only report schema (spec .ui-climb/notes56/dashboard/spec.md, Part A2).
-- The generator on the owner's PC (tools/dash/report.mjs) reads every view below as the login role `naqra_report`,
-- through the Session pooler. The views are its contract: names and columns stay as they are.
--   members  circles  daily  features  member_features  limits  retention  migrations
-- - The schema is not exposed by the API and nobody but naqra_report may use it.
-- - The views are owned by the role that runs this migration (postgres), so they read auth.users, storage.objects and
--   public.* as postgres; never security_invoker (naqra_report has no rights on those tables, by design).
-- - The role naqra_report is NOT created here: its password is the owner's. supabase/setup/report-role.sql creates it
--   (run once in the SQL Editor); the grants below apply only when it exists, so running this file again after that
--   grants them too.
-- - The report holds emails: its output stays on the owner's PC, outside the repo (see tools/dash/README.md).
-- Days are Cairo days. "30 days" = today and the 29 before it; weeks start on Saturday (as the app's calendar).
-- Activity (report._activity): a member is active on a day when, that day, they sent usage counts, read pages
-- (profiles.data.days), wrote a doc (`data->>'by'`, dated by its `data->>'at'`) or were the last to change one
-- (docs.updated_by, dated by updated_at).
-- Safe to re-run.

create schema if not exists report;
revoke all on schema report from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Helpers (pure; the views call them, so naqra_report needs execute on them)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function report.try_date(p text) returns date
language plpgsql immutable set search_path = '' as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return p::date;
exception when others then
  return null;
end $$;

create or replace function report.try_ts(p text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}' then return null; end if;
  return p::timestamptz;
exception when others then
  return null;
end $$;

create or replace function report.try_num(p text) returns numeric
language sql immutable set search_path = '' as $$
  select case when p ~ '^-?\d{1,12}(\.\d{1,6})?$' then p::numeric end
$$;

-- today in Cairo
create or replace function report.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Cairo')::date
$$;

-- the Saturday a day's week starts on
create or replace function report.week_of(d date) returns date
language sql immutable set search_path = '' as $$
  select d - ((extract(dow from d)::int + 1) % 7)
$$;

-- a profile's pages per day: profiles.data.days = {"YYYY-MM-DD": pages}; keys that aren't real dates are left out
create or replace function report.days_of(p_data jsonb) returns table (day date, pages numeric)
language sql immutable set search_path = '' as $$
  select x.day, x.pages
    from (select report.try_date(e.key) as day, coalesce(report.try_num(e.value), 0) as pages
            from jsonb_each_text(case when jsonb_typeof(p_data -> 'days') = 'object' then p_data -> 'days' else '{}'::jsonb end) e) x
   where x.day is not null
$$;

-- the migrations the live database recorded (migrate.yml writes naqra_meta.applied); none where it doesn't exist
create or replace function report.applied() returns table (name text, applied_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('naqra_meta.applied') is null then
    return;
  end if;
  return query execute 'select name::text, applied_at::timestamptz from naqra_meta.applied';
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Internal: who was active on which day (and in which circle, when it says)
-- ---------------------------------------------------------------------------------------------------------------
create or replace view report._activity as
  select u.uid, u.circle_id, u.day
    from public.usage u
  union all
  select a.id, d.circle_id, (coalesce(report.try_ts(d.data ->> 'at'), d.updated_at) at time zone 'Africa/Cairo')::date
    from public.docs d
    join auth.users a on a.id::text = d.data ->> 'by'
   where not d.deleted
  union all
  select d.updated_by, d.circle_id, (d.updated_at at time zone 'Africa/Cairo')::date
    from public.docs d
   where d.updated_by is not null
  union all
  select p.user_id, null::uuid, x.day
    from public.profiles p
   cross join lateral report.days_of(p.data) x
   where x.pages > 0;

-- Internal: every live doc with whose it is and what kind. A private doc (`data/users/<uid>/…`) is its owner's;
-- a circle book is its adder's (`addedBy`); anything else its author's (`by`). kind = the collection, with a private
-- one as `my/<col>` (data/users/<uid>/my/notes → my/notes).
create or replace view report._docs as
  select case when d.col like 'data/users/%' then split_part(d.col, '/', 3)
              when d.col = 'books' then d.data ->> 'addedBy'
              else d.data ->> 'by' end as who,
         case when d.col like 'data/users/%/my/%' then 'my/' || split_part(d.col, '/', 5) else d.col end as kind,
         d.circle_id, d.data, d.updated_at
    from public.docs d
   where not d.deleted;

-- ---------------------------------------------------------------------------------------------------------------
-- report.members: one row per account
-- ---------------------------------------------------------------------------------------------------------------
-- last_active   the latest of: their last usage day (its start, Cairo), the last doc they wrote or changed, their
--               profile's last change (pages read move it). null when none of these exists.
-- circles       [{id, name, role, joined}], first joined first; [] for none.
-- pages_*       from the profile's `days` (pages read in the app, any circle); days_read_30d = days with pages > 0.
-- notes         circle notes they wrote + their private notes (`my/notes`; the `arch` docs that keep replies are
--               not notes). msgs = their messages in «المجلس»; voice = those that are voice notes; pics = their
--               pictures (circle and private); books_added = circle books they added + their private books.
-- features_30d  {key: uses} over 30 days, every circle.
-- plan, purchases, spent: there are no payments yet: always 'free', [] and 0. This is where a future subscriptions
--               or purchases table plugs in (join it on uid and fill these three columns).
create or replace view report.members as
with
pages as (
  select p.user_id,
         sum(x.pages) as total,
         sum(x.pages) filter (where x.day > report.today() - 30) as p30,
         count(*) filter (where x.pages > 0 and x.day > report.today() - 30) as d30
    from public.profiles p
   cross join lateral report.days_of(p.data) x
   group by p.user_id
),
own as (
  select who,
         count(*) filter (where kind in ('notes', 'my/notes') and coalesce(data ->> 'kind', '') <> 'arch') as notes,
         count(*) filter (where kind = 'msgs') as msgs,
         count(*) filter (where kind in ('pics', 'my/pics')) as pics,
         count(*) filter (where kind = 'msgs' and data ? 'aud') as voice,
         count(*) filter (where kind in ('books', 'my/books')) as books_added
    from report._docs
   where who is not null
   group by who
),
wrote as (
  select w.who, max(w.at) as at
    from (select d.data ->> 'by' as who, d.updated_at as at from public.docs d where d.data ? 'by'
          union all
          select d.updated_by::text, d.updated_at from public.docs d where d.updated_by is not null) w
   group by w.who
),
used as (
  select uid, max(day) as last_day from public.usage group by uid
),
circ as (
  select m.user_id,
         jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', m.role, 'joined', m.joined_at)
                   order by m.joined_at) as j
    from public.circle_members m
    join public.circles c on c.id = m.circle_id
   group by m.user_id
),
feat as (
  select f.uid, jsonb_object_agg(f.key, f.n) as j
    from (select uid, key, sum(n)::bigint as n
            from public.usage
           where day > report.today() - 30
           group by uid, key) f
   group by f.uid
)
select u.id                                           as uid,
       u.email::text                                  as email,
       pr.data ->> 'nick'                             as nick,
       u.created_at                                   as signed_up,
       u.last_sign_in_at                              as last_sign_in,
       greatest(used.last_day::timestamp at time zone 'Africa/Cairo', wrote.at, pr.updated_at) as last_active,
       coalesce(circ.j, '[]'::jsonb)                  as circles,
       coalesce(pages.total, 0)                       as pages_total,
       coalesce(pages.p30, 0)                         as pages_30d,
       coalesce(pages.d30, 0)                         as days_read_30d,
       coalesce(own.notes, 0)                         as notes,
       coalesce(own.msgs, 0)                          as msgs,
       coalesce(own.pics, 0)                          as pics,
       coalesce(own.voice, 0)                         as voice,
       coalesce(own.books_added, 0)                   as books_added,
       coalesce(feat.j, '{}'::jsonb)                  as features_30d,
       'free'::text                                   as plan,
       '[]'::jsonb                                    as purchases,
       0::numeric                                     as spent
  from auth.users u
  left join public.profiles pr on pr.user_id = u.id
  left join pages on pages.user_id = u.id
  left join own   on own.who = u.id::text
  left join wrote on wrote.who = u.id::text
  left join used  on used.uid = u.id
  left join circ  on circ.user_id = u.id
  left join feat  on feat.uid = u.id;

-- ---------------------------------------------------------------------------------------------------------------
-- report.circles
-- ---------------------------------------------------------------------------------------------------------------
-- owner_email    the owner's account email (null if the owner's account is gone).
-- active_7d      members (now in the circle) with usage counts or a doc in this circle in the last 7 days.
-- books          live circle books (private books are not the circle's).
-- docs_30d       live docs of the circle changed in the last 30 days (any collection, private ones included).
-- storage_bytes  the circle's files in the buckets `books` (PDFs, private ones too) and `pics` (pictures, voice).
create or replace view report.circles as
with
mem as (select circle_id, count(*) as n from public.circle_members group by circle_id),
own as (
  select m.circle_id, u.email::text as email
    from public.circle_members m
    join auth.users u on u.id = m.user_id
   where m.role = 'owner'
),
act as (
  select a.circle_id, count(distinct a.uid) as n
    from report._activity a
    join public.circle_members m on m.circle_id = a.circle_id and m.user_id = a.uid
   where a.day > report.today() - 7
   group by a.circle_id
),
dc as (
  select circle_id,
         count(*) filter (where col = 'books') as books,
         count(*) filter (where updated_at > now() - interval '30 days') as d30
    from public.docs
   where not deleted
   group by circle_id
),
st as (
  select split_part(o.name, '/', 1) as cid,
         sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,18}$' then (o.metadata ->> 'size')::bigint else 0 end) as bytes
    from storage.objects o
   where o.bucket_id in ('books', 'pics')
   group by 1
)
select c.id,
       c.name,
       own.email                    as owner_email,
       c.created_at                 as created,
       coalesce(mem.n, 0)           as members,
       coalesce(act.n, 0)           as active_7d,
       coalesce(dc.books, 0)        as books,
       coalesce(dc.d30, 0)          as docs_30d,
       coalesce(st.bytes, 0)::bigint as storage_bytes
  from public.circles c
  left join mem on mem.circle_id = c.id
  left join own on own.circle_id = c.id
  left join act on act.circle_id = c.id
  left join dc  on dc.circle_id = c.id
  left join st  on st.cid = c.id::text;

-- ---------------------------------------------------------------------------------------------------------------
-- report.daily: the last 180 Cairo days, oldest first, one row each (zeros on a quiet day)
-- ---------------------------------------------------------------------------------------------------------------
-- active_users  accounts active that day (see report._activity at the top).
-- new_users     accounts created that day.
-- pages         pages read in the app that day (every profile's `days`).
-- notes, msgs   live circle notes and messages written that day (by their `at`); deleted ones are not counted.
-- app_opens     the counter's `app.open` that day (one per app start on phones with the switch on).
create or replace view report.daily as
with
days as (
  select g::date as day
    from generate_series((report.today() - 179)::timestamp, report.today()::timestamp, interval '1 day') g
),
act as (
  select day, count(distinct uid) as n from report._activity where day > report.today() - 180 group by day
),
nu as (
  select (created_at at time zone 'Africa/Cairo')::date as day, count(*) as n from auth.users group by 1
),
pg as (
  select x.day, sum(x.pages) as n
    from public.profiles p
   cross join lateral report.days_of(p.data) x
   where x.day > report.today() - 180
   group by x.day
),
wr as (
  select (coalesce(report.try_ts(data ->> 'at'), updated_at) at time zone 'Africa/Cairo')::date as day,
         count(*) filter (where col = 'notes') as notes,
         count(*) filter (where col = 'msgs') as msgs
    from public.docs
   where not deleted and col in ('notes', 'msgs')
   group by 1
),
ao as (
  select day, sum(n) as n from public.usage where key = 'app.open' group by day
)
select days.day,
       coalesce(act.n, 0)       as active_users,
       coalesce(nu.n, 0)        as new_users,
       coalesce(pg.n, 0)        as pages,
       coalesce(wr.notes, 0)    as notes,
       coalesce(wr.msgs, 0)     as msgs,
       coalesce(ao.n, 0)::bigint as app_opens
  from days
  left join act on act.day = days.day
  left join nu  on nu.day = days.day
  left join pg  on pg.day = days.day
  left join wr  on wr.day = days.day
  left join ao  on ao.day = days.day
 order by days.day;

-- ---------------------------------------------------------------------------------------------------------------
-- report.features: one row per key ever counted (a key in Use.KEYS that nobody ever used has no row)
-- ---------------------------------------------------------------------------------------------------------------
-- users_30d, uses_30d, circles_30d  over 30 days; users_all = accounts that ever used it; last_day = its last day.
-- weekly  the last 12 weeks (Saturday starts, Cairo), oldest first, this week last (partial):
--         [{week: 'YYYY-MM-DD', users, uses}], zeros included.
create or replace view report.features as
with
weeks as (
  select report.week_of(report.today()) - 7 * (11 - i) as week from generate_series(0, 11) i
),
k as (
  select key,
         count(distinct uid) filter (where day > report.today() - 30)       as users_30d,
         coalesce(sum(n) filter (where day > report.today() - 30), 0)       as uses_30d,
         count(distinct circle_id) filter (where day > report.today() - 30) as circles_30d,
         count(distinct uid)                                                as users_all,
         max(day)                                                           as last_day
    from public.usage
   group by key
)
select k.key,
       k.users_30d,
       k.uses_30d::bigint as uses_30d,
       k.circles_30d,
       k.users_all,
       k.last_day,
       (select jsonb_agg(jsonb_build_object('week', w.week, 'users', w.users, 'uses', w.uses) order by w.week)
          from (select weeks.week, count(distinct u.uid) as users, coalesce(sum(u.n), 0) as uses
                  from weeks
                  left join public.usage u on u.key = k.key and u.day between weeks.week and weeks.week + 6
                 group by weeks.week) w) as weekly
  from k;

-- ---------------------------------------------------------------------------------------------------------------
-- report.member_features: per account and key, every circle together
-- ---------------------------------------------------------------------------------------------------------------
create or replace view report.member_features as
select uid,
       key,
       coalesce(sum(n) filter (where day > report.today() - 30), 0)::bigint as n_30d,
       sum(n)::bigint                                                     as n_all,
       max(day)                                                           as last_day
  from public.usage
 group by uid, key;

-- ---------------------------------------------------------------------------------------------------------------
-- report.limits: one row, against the free plan's limits (the generator holds the limits)
-- ---------------------------------------------------------------------------------------------------------------
-- db_bytes    pg_database_size of this database.
-- storage     {bucket: bytes} for every bucket (0 when empty), from storage.objects' metadata size.
-- auth_users  accounts.
-- mau         accounts active in the last 30 days (report._activity) or signed in then. Supabase's own MAU counts
--             sign-ins and token refreshes in the billing month; this is close, not the same.
-- emails_1h, emails_24h  APPROXIMATE auth emails sent in the last hour / day: auth.users keeps only the time of the
--             last email of each kind per account (confirmation_sent_at = a new account's code,
--             recovery_sent_at = a sign-in code or magic link to an existing account, email_change_sent_at,
--             reauthentication_sent_at); each one inside the window counts as one email. So two codes to the same
--             account in the hour count once (it can undercount), and an email that failed still counts.
-- last_write  the latest docs.updated_at (the free plan pauses a project after 7 days without activity).
create or replace view report.limits as
select pg_database_size(current_database())::bigint as db_bytes,
       (select coalesce(jsonb_object_agg(b.id, coalesce(s.bytes, 0)), '{}'::jsonb)
          from storage.buckets b
          left join (select o.bucket_id,
                            sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,18}$' then (o.metadata ->> 'size')::bigint else 0 end) as bytes
                       from storage.objects o
                      group by o.bucket_id) s on s.bucket_id = b.id) as storage,
       (select count(*) from auth.users) as auth_users,
       (select count(*) from (select a.uid from report._activity a where a.day > report.today() - 30
                              union
                              select u.id from auth.users u where u.last_sign_in_at > now() - interval '30 days') m) as mau,
       (select count(*) filter (where confirmation_sent_at > now() - interval '1 hour')
             + count(*) filter (where recovery_sent_at > now() - interval '1 hour')
             + count(*) filter (where email_change_sent_at > now() - interval '1 hour')
             + count(*) filter (where reauthentication_sent_at > now() - interval '1 hour')
          from auth.users) as emails_1h,
       (select count(*) filter (where confirmation_sent_at > now() - interval '24 hours')
             + count(*) filter (where recovery_sent_at > now() - interval '24 hours')
             + count(*) filter (where email_change_sent_at > now() - interval '24 hours')
             + count(*) filter (where reauthentication_sent_at > now() - interval '24 hours')
          from auth.users) as emails_24h,
       (select max(updated_at) from public.docs) as last_write;

-- ---------------------------------------------------------------------------------------------------------------
-- report.retention: one row per sign-up week (Saturday starts, Cairo), oldest first
-- ---------------------------------------------------------------------------------------------------------------
-- active_wN  of those who signed up that week, how many were active (report._activity) in their own week N after
--            sign-up: days 7N .. 7N+6 counted from each one's sign-up day. null until every account of the cohort
--            has had all of week N (cohort_week + 6 + 7N + 6 <= today), so a young cohort never shows a false 0.
create or replace view report.retention as
with
s as (
  select u.id,
         (u.created_at at time zone 'Africa/Cairo')::date as d0,
         report.week_of((u.created_at at time zone 'Africa/Cairo')::date) as wk
    from auth.users u
),
act as (select distinct uid, day from report._activity),
f as (
  select s.id, s.wk,
         exists (select 1 from act where act.uid = s.id and act.day between s.d0 + 7 and s.d0 + 13)  as w1,
         exists (select 1 from act where act.uid = s.id and act.day between s.d0 + 14 and s.d0 + 20) as w2,
         exists (select 1 from act where act.uid = s.id and act.day between s.d0 + 28 and s.d0 + 34) as w4
    from s
)
select f.wk as cohort_week,
       count(*) as signed_up,
       case when f.wk + 19 <= report.today() then count(*) filter (where f.w1) end as active_w1,
       case when f.wk + 26 <= report.today() then count(*) filter (where f.w2) end as active_w2,
       case when f.wk + 40 <= report.today() then count(*) filter (where f.w4) end as active_w4
  from f
 group by f.wk
 order by f.wk;

-- ---------------------------------------------------------------------------------------------------------------
-- report.migrations: the files recorded in naqra_meta.applied by migrate.yml (no rows where it doesn't exist,
-- as on the local test database). The generator compares them with supabase/migrations/.
-- ---------------------------------------------------------------------------------------------------------------
create or replace view report.migrations as
select name, applied_at from report.applied() order by name;

-- ---------------------------------------------------------------------------------------------------------------
-- Who may read: naqra_report only (when it exists). Nobody else.
-- ---------------------------------------------------------------------------------------------------------------
revoke all on all tables in schema report from public, anon, authenticated;
revoke all on all functions in schema report from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'naqra_report') then
    grant usage on schema report to naqra_report;
    grant select on report.members, report.circles, report.daily, report.features, report.member_features,
                    report.limits, report.retention, report.migrations
       to naqra_report;
    grant execute on all functions in schema report to naqra_report;
  end if;
end $$;
