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

