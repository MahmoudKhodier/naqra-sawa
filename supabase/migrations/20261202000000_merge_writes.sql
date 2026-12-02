-- =====================================================================
-- Merge writes for my profile and the circle's settings (fix round 41).
--
-- The app used to write `profiles.data` (members/<me>) and `circles.settings` (meta/circle) whole, from the copy on
-- the phone. A phone that had not caught up yet (a second device, a cache shown before the refresh) then erased what
-- another device or admin had written meanwhile: today's pages and quest days, a pin, a day off. These two RPCs
-- change only what the phone changed, on the row as the server has it now:
--   p_patch  objects merge key by key (public.jsonb_deep_merge: arrays and other values replace);
--   p_drop   paths to remove, e.g. [["goal", "2026"]];
--   p_add    (profile only) counters to add to: {"days": {"2026-12-02": 5}, "secs": {...}}; a counter never goes
--            below 0, so pages counted on two devices on the same day add up.
-- Both are SECURITY INVOKER: the RLS on profiles (only your own row) and on circles (only the owner or an admin
-- update) still decide. Older apps keep writing whole rows as before; the data's shape does not change.
-- =====================================================================

-- p_drop as a jsonb array of paths (arrays of keys) → removed from d, one by one.
create or replace function public.jsonb_drop_paths(d jsonb, p_drop jsonb)
returns jsonb language plpgsql immutable parallel safe set search_path = '' as $$
declare
  p jsonb;
begin
  if d is null or p_drop is null or jsonb_typeof(p_drop) <> 'array' then return d; end if;
  for p in select e.value from jsonb_array_elements(p_drop) as e loop
    if jsonb_typeof(p) = 'array' and jsonb_array_length(p) > 0 then
      d := d #- array(select jsonb_array_elements_text(p));
    end if;
  end loop;
  return d;
end $$;

create or replace function public.profile_merge(p_patch jsonb, p_drop jsonb default '[]', p_add jsonb default '{}')
returns public.profiles language plpgsql security invoker set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_row public.profiles;
  d jsonb;
  k text;
  sub jsonb;
  s text;
  n jsonb;
  cur numeric;
begin
  if v_me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'patch must be a JSON object' using errcode = '22023';
  end if;
  if p_drop is not null and jsonb_typeof(p_drop) <> 'array' then
    raise exception 'drop must be a JSON array' using errcode = '22023';
  end if;
  if p_add is not null and jsonb_typeof(p_add) <> 'object' then
    raise exception 'add must be a JSON object' using errcode = '22023';
  end if;
  -- the row as it is now, locked until this transaction ends (a second merge waits, then reads this one's result)
  select * into v_row from public.profiles where user_id = v_me for update;
  d := public.jsonb_drop_paths(public.jsonb_deep_merge(coalesce(v_row.data, '{}'), p_patch), p_drop);
  for k, sub in select e.key, e.value from jsonb_each(coalesce(p_add, '{}')) as e loop
    continue when jsonb_typeof(sub) <> 'object';
    if jsonb_typeof(d -> k) is distinct from 'object' then
      d := jsonb_set(d, array[k], '{}');
    end if;
    for s, n in select e.key, e.value from jsonb_each(sub) as e loop
      continue when jsonb_typeof(n) <> 'number';
      cur := case when jsonb_typeof(d -> k -> s) = 'number' then (d -> k ->> s)::numeric else 0 end;
      d := jsonb_set(d, array[k, s], to_jsonb(greatest(0, cur + (n #>> '{}')::numeric)));
    end loop;
  end loop;
  if v_row.user_id is null then
    insert into public.profiles (user_id, data) values (v_me, d)
      on conflict (user_id) do update set data = public.jsonb_deep_merge(public.profiles.data, excluded.data)
      returning * into v_row;
  else
    update public.profiles set data = d where user_id = v_me returning * into v_row;
  end if;
  if v_row.user_id is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return v_row;
end $$;

create or replace function public.circle_settings_merge(p_circle uuid, p_patch jsonb, p_drop jsonb default '[]', p_name text default null)
returns public.circles language plpgsql security invoker set search_path = '' as $$
declare
  v_row public.circles;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'patch must be a JSON object' using errcode = '22023';
  end if;
  if p_drop is not null and jsonb_typeof(p_drop) <> 'array' then
    raise exception 'drop must be a JSON array' using errcode = '22023';
  end if;
  -- One UPDATE: it re-reads the row after waiting for its lock, so two admins changing different keys both stay.
  -- RLS (circles_update) lets only the owner or an admin through; anyone else updates nothing.
  update public.circles
     set settings = public.jsonb_drop_paths(public.jsonb_deep_merge(settings, p_patch), p_drop),
         name = coalesce(nullif(btrim(p_name), ''), name)
   where id = p_circle
  returning * into v_row;
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return v_row;
end $$;

revoke all on function public.jsonb_drop_paths(jsonb, jsonb) from public, anon;
revoke all on function public.profile_merge(jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.circle_settings_merge(uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.jsonb_drop_paths(jsonb, jsonb) to authenticated;
grant execute on function public.profile_merge(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.circle_settings_merge(uuid, jsonb, jsonb, text) to authenticated;
