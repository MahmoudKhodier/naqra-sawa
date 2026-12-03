-- =====================================================================
-- Merge writes for my private documents (round 43, after 20261202000700_prog_merge.sql).
--
-- The app wrote `data/users/<me>/priv` whole, built from the copy on the phone (D.privUpdate). A phone that had not
-- caught up (a cache shown before the refresh, a dropped live channel, back from the background) then erased what
-- another device of mine had saved: private notes, bookmarks, «وقفت هنا», notes moved or hidden, the day's quests,
-- what I had seen. my_doc_merge changes only what the phone changed, on the doc as the server has it now:
--   p_patch   objects merge key by key (public.jsonb_deep_merge: arrays and other values replace);
--   p_drop    paths to remove, e.g. [["notes", "n1"], ["marks", "bk", "12"]] (public.jsonb_drop_paths);
--   p_init    the whole doc to write when there is none yet (or only a deleted one).
-- Only my own private tree: col 'data/users/<me>' or 'data/users/<me>/…'. SECURITY INVOKER: the docs RLS (members of
-- the circle; a private tree only its owner) still decides. Older apps keep writing whole docs as before; the data's
-- shape does not change.
-- =====================================================================

create or replace function public.my_doc_merge(p_circle uuid, p_col text, p_id text, p_patch jsonb,
                                               p_drop jsonb default '[]', p_init jsonb default null)
returns public.docs language plpgsql security invoker set search_path = '' as $$
declare
  v_me text := (select auth.uid())::text;
  v_doc public.docs;
  d jsonb;
  i int;
begin
  if v_me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_col is null or (p_col <> ('data/users/' || v_me) and not starts_with(p_col, 'data/users/' || v_me || '/')) then
    raise exception 'only my own private documents' using errcode = '42501';
  end if;
  if p_id is null or p_id = '' then
    raise exception 'id missing' using errcode = '22023';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'patch must be a JSON object' using errcode = '22023';
  end if;
  if p_drop is not null and jsonb_typeof(p_drop) <> 'array' then
    raise exception 'drop must be a JSON array' using errcode = '22023';
  end if;
  if p_init is not null and jsonb_typeof(p_init) <> 'object' then
    raise exception 'init must be a JSON object' using errcode = '22023';
  end if;

  for i in 1 .. 3 loop
    -- the doc as it is now, locked until this transaction ends (a second merge waits, then reads this one's result)
    select * into v_doc from public.docs where circle_id = p_circle and col = p_col and id = p_id for update;
    if found and not v_doc.deleted then
      d := public.jsonb_drop_paths(public.jsonb_deep_merge(v_doc.data, p_patch), p_drop);
      update public.docs set data = d
       where circle_id = p_circle and col = p_col and id = p_id
      returning * into v_doc;
      if not found then
        raise exception 'not allowed' using errcode = '42501';
      end if;
      return v_doc;
    end if;
    -- nothing there yet (or only a deleted doc): the whole doc the phone built
    d := public.jsonb_drop_paths(coalesce(p_init, p_patch), p_drop);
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

revoke all on function public.my_doc_merge(uuid, text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.my_doc_merge(uuid, text, text, jsonb, jsonb, jsonb) to authenticated;
