-- The dashboard's read-only login role `naqra_report` (spec .ui-climb/notes56/dashboard/spec.md, Part A2).
-- NOT a migration. Run it ONCE in the Supabase SQL Editor, after migration 20261210000000_report.sql is applied:
--   1. Replace CHANGE-ME-TO-A-LONG-RANDOM-PASSWORD below (both places) with a long random password. Never commit it.
--   2. Run the whole file. Running it again is safe (it sets the password again).
-- How the PC connects (Session pooler; the Supabase dashboard › Connect › "Session pooler" shows the host):
--   host     aws-0-<region>.pooler.supabase.com   (this project: eu-central-1)
--   port     5432
--   database postgres
--   user     naqra_report.<project ref>           (this project: naqra_report.ecptsvagvauqpxtapwst)
--   sslmode  require
-- On the PC it lives in ~/.pg_service.conf as service `naqra_report` with the password in ~/.pgpass
-- (tools/dash/README.md). The role can read the views in schema `report` and nothing else.
-- What protects the data is the privileges below: the role has none on public, auth, storage or naqra_meta, and
-- only select on report's views. Read-only transactions by default are a second line (a session could turn them
-- off, but it still has nothing it may write). The service-role key and SUPABASE_DB_URL never go on the PC.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'naqra_report') then
    create role naqra_report login noinherit connection limit 3 password 'CHANGE-ME-TO-A-LONG-RANDOM-PASSWORD';
  end if;
end $$;
alter role naqra_report with login noinherit connection limit 3 password 'CHANGE-ME-TO-A-LONG-RANDOM-PASSWORD';
alter role naqra_report set default_transaction_read_only = on;
alter role naqra_report set statement_timeout = '30s';

-- Nothing on the app's own schemas (a warning such as "no privileges could be revoked" is fine)
revoke all on schema public from naqra_report;
revoke all on all tables in schema public from naqra_report;
revoke all on all sequences in schema public from naqra_report;
revoke all on all functions in schema public from naqra_report;
revoke all on schema auth from naqra_report;
revoke all on all tables in schema auth from naqra_report;
revoke all on all functions in schema auth from naqra_report;
revoke all on schema storage from naqra_report;
revoke all on all tables in schema storage from naqra_report;
revoke all on all functions in schema storage from naqra_report;
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'naqra_meta') then
    execute 'revoke all on schema naqra_meta from naqra_report';
    execute 'revoke all on all tables in schema naqra_meta from naqra_report';
  end if;
end $$;

-- Only the report (the same grants as the end of 20261210000000_report.sql), and the views added later
grant usage on schema report to naqra_report;
grant select on report.members, report.circles, report.daily, report.features, report.member_features,
                report.limits, report.retention, report.migrations
   to naqra_report;
grant execute on all functions in schema report to naqra_report;
alter default privileges in schema report grant select on tables to naqra_report;
alter default privileges in schema report grant execute on functions to naqra_report;

-- A check: both lines should say true
select has_schema_privilege('naqra_report', 'report', 'usage')          as reads_report,
       not has_table_privilege('naqra_report', 'public.docs', 'select') as no_docs;
