-- =====================================================================
-- Merge writes for my reading progress (fix round 41, after 20261202000000_merge_writes.sql).
--
-- The app wrote `prog/<book>~<me>` (and a private book's `data/users/<me>/my/prog/<book>`) whole, built from the
-- copy on the phone. A phone that had not caught up (a cache shown before the refresh, a dropped live channel, back
-- from the background) then erased what another device of mine had saved: pages read (`seen`), «خلّصته» marks
-- (`done` / `doneR` / `doneP`), `last`, `finished`, `from`, `in`. prog_merge changes only what the phone changed, on
-- the row as the server has it now:
--   p_patch   objects merge key by key (public.jsonb_deep_merge: arrays and other values replace);
--   p_drop    paths to remove, e.g. [["done", "w3"], ["doneR", "w3"]] (un-marking a portion);
--   p_ranges  page ranges ([[a, b], …]) that add up instead of replacing:
--             {"seen": {"add": [[9, 10]], "del": [[1, 2]]}, "doneP": {…}} → (server's ∪ add) − del, sorted and joined.
--             «del» is how pages are taken away on purpose (un-counting pages, un-marking a portion);
--   p_init    the whole doc to write when there is none yet (or only a deleted one).
-- SECURITY INVOKER: the docs RLS (members of the circle; a private tree only its owner) and the owner guard (only
-- you write your own progress) still decide; on top of that only my own progress docs are accepted here.
-- Older apps keep writing whole docs as before; the data's shape does not change.
-- =====================================================================

-- Page ranges a ∪ b: [[a, b], …] sorted, overlapping or touching ones joined; anything that is not a pair of
-- numbers with a <= b is left out.
create or replace function public.jsonb_ranges_union(a jsonb, b jsonb)
returns jsonb language plpgsql immutable parallel safe set search_path = '' as $$
declare
  res jsonb := '[]';
  cs numeric;
  ce numeric;
  r record;
begin
  for r in
    select (e ->> 0)::numeric as x, (e ->> 1)::numeric as y
      from (select v.value as e from jsonb_array_elements(case when jsonb_typeof(a) = 'array' then a else '[]' end) as v
            union all
            select v.value from jsonb_array_elements(case when jsonb_typeof(b) = 'array' then b else '[]' end) as v) s
     where jsonb_typeof(e) = 'array' and jsonb_typeof(e -> 0) = 'number' and jsonb_typeof(e -> 1) = 'number'
       and (e ->> 0)::numeric <= (e ->> 1)::numeric
     order by 1, 2
  loop
    if cs is null then
      cs := r.x; ce := r.y;
    elsif r.x <= ce + 1 then
      ce := greatest(ce, r.y);
    else
      res := res || jsonb_build_array(jsonb_build_array(cs, ce));
      cs := r.x; ce := r.y;
    end if;
  end loop;
  if cs is not null then
    res := res || jsonb_build_array(jsonb_build_array(cs, ce));
  end if;
  return res;
end $$;

-- Page ranges a − del (both as above), sorted and joined.
create or replace function public.jsonb_ranges_minus(a jsonb, del jsonb)
returns jsonb language plpgsql immutable parallel safe set search_path = '' as $$
declare
  res jsonb := '[]';
  dd jsonb := public.jsonb_ranges_union(del, '[]');
  r record;
  d record;
  cs numeric;
begin
  for r in select (e.value ->> 0)::numeric as x, (e.value ->> 1)::numeric as y
             from jsonb_array_elements(public.jsonb_ranges_union(a, '[]')) as e loop
    cs := r.x;
    for d in select (e.value ->> 0)::numeric as x, (e.value ->> 1)::numeric as y
               from jsonb_array_elements(dd) as e loop
      continue when d.y < cs or d.x > r.y;
      if d.x > cs then
        res := res || jsonb_build_array(jsonb_build_array(cs, d.x - 1));
      end if;
      cs := d.y + 1;
      exit when cs > r.y;
    end loop;
    if cs <= r.y then
      res := res || jsonb_build_array(jsonb_build_array(cs, r.y));
    end if;
  end loop;
  return res;
end $$;

create or replace function public.prog_merge(p_circle uuid, p_col text, p_id text, p_patch jsonb,
                                             p_drop jsonb default '[]', p_ranges jsonb default '{}', p_init jsonb default null)
returns public.docs language plpgsql security invoker set search_path = '' as $$
declare
  v_me text := (select auth.uid())::text;
  v_doc public.docs;
  d jsonb;
  k text;
  rg jsonb;
  i int;
begin
  if v_me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_col is distinct from 'prog' and p_col is distinct from 'data/users/' || v_me || '/my/prog' then
    raise exception 'only reading progress' using errcode = '22023';
  end if;
  if p_col = 'prog' and right(coalesce(p_id, ''), length(v_me) + 1) <> '~' || v_me then
    raise exception 'you can only write your own reading progress' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'patch must be a JSON object' using errcode = '22023';
  end if;
  if p_drop is not null and jsonb_typeof(p_drop) <> 'array' then
    raise exception 'drop must be a JSON array' using errcode = '22023';
  end if;
  if p_ranges is not null and jsonb_typeof(p_ranges) <> 'object' then
    raise exception 'ranges must be a JSON object' using errcode = '22023';
  end if;
  if p_init is not null and jsonb_typeof(p_init) <> 'object' then
    raise exception 'init must be a JSON object' using errcode = '22023';
  end if;

  for i in 1 .. 3 loop
    -- the doc as it is now, locked until this transaction ends (a second merge waits, then reads this one's result)
    select * into v_doc from public.docs where circle_id = p_circle and col = p_col and id = p_id for update;
    if found and not v_doc.deleted then
      d := public.jsonb_drop_paths(public.jsonb_deep_merge(v_doc.data, p_patch), p_drop);
      for k, rg in select e.key, e.value from jsonb_each(coalesce(p_ranges, '{}')) as e loop
        continue when jsonb_typeof(rg) <> 'object';
        d := jsonb_set(d, array[k],
               public.jsonb_ranges_minus(public.jsonb_ranges_union(d -> k, rg -> 'add'), rg -> 'del'));
      end loop;
      if p_col = 'prog' then d := d || jsonb_build_object('u', v_me); end if;
      update public.docs set data = d
       where circle_id = p_circle and col = p_col and id = p_id
      returning * into v_doc;
      if not found then
        raise exception 'not allowed' using errcode = '42501';
      end if;
      return v_doc;
    end if;
    -- nothing there yet (or only a deleted doc): the whole doc the phone built
    d := coalesce(p_init, p_patch);
    if p_col = 'prog' then d := d || jsonb_build_object('u', v_me); end if;
    if found then
      update public.docs set data = d, deleted = false
       where circle_id = p_circle and col = p_col and id = p_id
      returning * into v_doc;
      if not found then
        raise exception 'not allowed' using errcode = '42501';
      end if;
      return v_doc;
    end if;
    insert into public.docs (circle_id, col, id, data, deleted) values (p_circle, p_col, p_id, d, false)
      on conflict (circle_id, col, id) do nothing
    returning * into v_doc;
    if found then
      return v_doc;
    end if;
    -- another device made it meanwhile: merge into that one
  end loop;
  raise exception 'not allowed' using errcode = '42501';
end $$;

revoke all on function public.jsonb_ranges_union(jsonb, jsonb) from public, anon;
revoke all on function public.jsonb_ranges_minus(jsonb, jsonb) from public, anon;
revoke all on function public.prog_merge(uuid, text, text, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.jsonb_ranges_union(jsonb, jsonb) to authenticated;
grant execute on function public.jsonb_ranges_minus(jsonb, jsonb) to authenticated;
grant execute on function public.prog_merge(uuid, text, text, jsonb, jsonb, jsonb, jsonb) to authenticated;
