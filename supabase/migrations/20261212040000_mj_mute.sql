-- «اسكت رسايل الكتاب ده» (notes63 B5-1, 2026-12-11): mute one book's «المجلس» lines. Safe to re-run.
-- Re-creates public.device_inbox whole from its latest version, 20261204180000_msgnew.sql (which replaced the one in
-- 20261031000000_device_inbox.sql); both files are never edited. Everything it did stays as it was (the events, the
-- caps, the older-APK answer, the per-phone switch, the cursor); only the «المجلس» lines (`msgs`) change:
--
--   A book's line is left out when that book is quiet for the phone's owner (public.mj_quiet):
--     my private doc in that circle (docs col 'data/users/<me>', id 'priv', only I can read or write it, merged by
--     my_doc_merge) holds `mjMute = {<book id>: 1 | 0}`: 1 = muted, 0 = on even though I don't read it;
--     no key = the default: quiet when I don't read the book (G.reads in game.js: prog.in, else the adder, else
--     nobody for a book added from 2026-12-01, else whoever already read in it).
--   Replies to my messages stay `msgreply` events (never in `msgs`), so they still come for a muted book; the
--   circle's own line (untagged messages) is never muted; session reminders are on the phone.
--   Older APKs call device_inbox the same way: one with the `msgnew` cap gets the filtered lines too; one without
--   it never got `msgs` at all.
--
-- The app keeps the same rule for the red badge (majlis.js V.mjMuted / V.mjUnread). No new table, no data change.

-- a JSON value as JavaScript's !!v would read it (null, false, 0, '' → false)
create or replace function public.mj_truthy(v jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case jsonb_typeof(v)
           when 'boolean' then v = 'true'::jsonb
           when 'number' then (v #>> '{}')::numeric <> 0
           when 'string' then (v #>> '{}') <> ''
           when 'object' then true
           when 'array' then true
           else false
         end
$$;

-- G.reads(book, uid) on the server: does this member read this circle book?
create or replace function public.mj_reads(p_circle uuid, p_bid text, p_uid text)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  b jsonb;
  p jsonb;
begin
  select d.data into b from public.docs d
   where d.circle_id = p_circle and d.col = 'books' and d.id = p_bid and not d.deleted;
  if b is null then return true; end if; -- not a live circle book: nothing to say
  select d.data into p from public.docs d
   where d.circle_id = p_circle and d.col = 'prog' and d.id = p_bid || '~' || p_uid and not d.deleted;
  if p is not null and p ? 'in' and jsonb_typeof(p -> 'in') <> 'null' then
    return public.mj_truthy(p -> 'in');                       -- my own choice: «اقرا معاهم» / «مش دلوقتي»
  end if;
  if b ->> 'addedBy' = p_uid then return true; end if;       -- whoever added it
  if coalesce(left(b ->> 'addedAt', 10), '') >= '2026-12-01' then return false; end if; -- G.JOIN_V
  return p is not null and (public.mj_truthy(p -> 'finished') or public.mj_truthy(p -> 'from')
         or (jsonb_typeof(p -> 'done') = 'object' and p -> 'done' <> '{}'::jsonb)
         or (jsonb_typeof(p -> 'seen') = 'array' and jsonb_array_length(p -> 'seen') > 0));
end $$;

-- is this book's «المجلس» quiet for this member? (their own switch, else quiet when they don't read it)
create or replace function public.mj_quiet(p_circle uuid, p_bid text, p_uid text)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  v jsonb;
begin
  if p_bid is null or p_bid = '' or p_uid is null then return false; end if;
  select d.data -> 'mjMute' -> p_bid into v from public.docs d
   where d.circle_id = p_circle and d.col = 'data/users/' || p_uid and d.id = 'priv' and not d.deleted
     and jsonb_typeof(d.data -> 'mjMute') = 'object';
  if v is not null and jsonb_typeof(v) in ('number', 'boolean') then
    return public.mj_truthy(v);
  end if;
  return not public.mj_reads(p_circle, p_bid, p_uid);
end $$;

revoke all on function public.mj_truthy(jsonb)            from public, anon, authenticated;
revoke all on function public.mj_reads(uuid, text, text)  from public, anon, authenticated;
revoke all on function public.mj_quiet(uuid, text, text)  from public, anon, authenticated;

create or replace function public.device_inbox(p_token text, p_since timestamptz default null,
                                               p_caps text[] default null, p_msince timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_dev    public.devices;
  v_uid    text;
  v_now    timestamptz := clock_timestamp();
  v_floor  timestamptz := clock_timestamp() - interval '3 days';
  v_since  timestamptz;
  v_msince timestamptz;
  v_events jsonb;
  v_msgs   jsonb;
  v_out    jsonb;
begin
  if p_token is null or char_length(p_token) not between 32 and 200 then
    return jsonb_build_object('events', '[]'::jsonb);
  end if;
  select * into v_dev from public.devices
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
   for update;
  if not found then
    return jsonb_build_object('events', '[]'::jsonb);
  end if;
  if v_dev.last_seen is not null and v_dev.last_seen > v_now - interval '60 seconds' then
    return jsonb_build_object('events', '[]'::jsonb, 'limited', true,
                              'retry', ceil(extract(epoch from (v_dev.last_seen + interval '60 seconds' - v_now))));
  end if;
  update public.devices set last_seen = v_now where id = v_dev.id;

  v_uid := v_dev.user_id::text;
  v_since := greatest(coalesce(p_since, v_floor), v_floor);

  with circles as (
    select m.circle_id, c.name
      from public.circle_members m join public.circles c on c.id = m.circle_id
     where m.user_id = v_dev.user_id
  ),
  -- documents written since then (updated_at is server time; an hour of slack for phones whose clock runs ahead)
  recent as (
    select d.* from public.docs d join circles c on c.circle_id = d.circle_id
     where d.col in ('pokes', 'notes', 'msgs') and not d.deleted
       and d.updated_at > v_since - interval '1 hour'
  ),
  ev as (
    -- cheers and nudges to me
    select 'p:' || d.id as id,
           case when d.data ->> 'kind' = 'cheer' then 'cheer' else 'poke' end as kind,
           public.device_inbox_ts(d.data ->> 'at') as at,
           d.circle_id, d.data ->> 'from' as by, d.data ->> 'b' as b, d.data ->> 'wid' as wid, null::text as text
      from recent d
     where d.col = 'pokes' and d.data ->> 'to' = v_uid and coalesce(d.data ->> 'from', '') <> v_uid
    union all
    -- replies by others to my notes
    select 'r:' || d.id || ':' || r.key, 'reply', public.device_inbox_ts(r.value ->> 'at'),
           d.circle_id, r.value ->> 'by', d.data ->> 'b', null, r.value ->> 'text'
      from recent d
      cross join lateral jsonb_each(case when jsonb_typeof(d.data -> 'replies') = 'object' then d.data -> 'replies' else '{}'::jsonb end) r
     where d.col = 'notes' and d.data ->> 'by' = v_uid
       and jsonb_typeof(r.value) = 'object'
       and coalesce(r.value ->> 'by', '') not in ('', v_uid)
       and coalesce(r.value ->> 'text', '') <> ''
    union all
    -- messages answering one of mine; no words when the answer or my message is at a page or portion
    -- (the app may lock it «من غير حرق», and the server can't see how far I've got)
    select 'm:' || d.id, 'msgreply', public.device_inbox_ts(d.data ->> 'at'),
           d.circle_id, d.data ->> 'by', nullif(d.data ->> 'b', ''), null,
           case when public.device_inbox_placed(d.data) or public.device_inbox_placed(o.data) then null
                else d.data ->> 'text' end
      from recent d
      join public.docs o on o.circle_id = d.circle_id and o.col = 'msgs' and o.id = d.data ->> 're'
                        and not o.deleted and o.data ->> 'by' = v_uid
     where d.col = 'msgs' and coalesce(d.data ->> 'by', '') not in ('', v_uid)
  ),
  picked as (
    select * from ev
     where at > v_since and at <= v_now + interval '5 minutes'
     order by at desc
     limit 20
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', e.id,
           'kind', e.kind,
           'at', e.at,
           'circle', c.name,
           'from', nullif(btrim(p.data ->> 'nick'), ''),
           'book', bk.data ->> 'title',
           'wird', (select case when w ->> 'n' ~ '^\d{1,5}$' then (w ->> 'n')::int end
                      from jsonb_array_elements(case when jsonb_typeof(bk.data -> 'wirds') = 'array' then bk.data -> 'wirds' else '[]'::jsonb end) w
                     where e.wid is not null and e.wid <> '' and w ->> 'id' = e.wid limit 1),
           'text', left(e.text, 120)
         )) order by e.at), '[]'::jsonb)
    into v_events
    from picked e
    join circles c on c.circle_id = e.circle_id
    left join public.profiles p on p.user_id::text = e.by
    left join public.docs bk on bk.circle_id = e.circle_id and bk.col = 'books' and bk.id = e.b
                            and e.b is not null and e.b <> '' and not bk.deleted;

  v_out := jsonb_build_object('events', v_events, 'now', v_now);
  if p_caps is null or not ('msgnew' = any (p_caps)) then
    return v_out; -- an older app: nothing new
  end if;
  if not v_dev.msgnew then
    return v_out || jsonb_build_object('msgs', '[]'::jsonb, 'moff', true);
  end if;

  v_msince := greatest(coalesce(p_msince, v_now), v_floor);
  with circles as (
    select m.circle_id, c.name
      from public.circle_members m join public.circles c on c.id = m.circle_id
     where m.user_id = v_dev.user_id
  ),
  m as (
    select d.circle_id, public.device_inbox_ts(d.data ->> 'at') as at,
           nullif(coalesce(nullif(case when jsonb_typeof(d.data -> 'ref') = 'object' then d.data -> 'ref' ->> 'b' end, ''),
                           d.data ->> 'b'), '') as b
      from public.docs d join circles c on c.circle_id = d.circle_id
     where d.col = 'msgs' and not d.deleted
       and d.updated_at > v_msince - interval '1 hour'
       and coalesce(d.data ->> 'by', '') not in ('', v_uid)
       and coalesce(d.data ->> 'ch', '') !~ '^hd-'
       and not exists (select 1 from public.docs o
                        where o.circle_id = d.circle_id and o.col = 'msgs' and o.id = d.data ->> 're'
                          and not o.deleted and o.data ->> 'by' = v_uid)
  ),
  tagged as (
    select m.circle_id, m.at, bk.id as bid, bk.data ->> 'title' as title
      from m
      left join public.docs bk on bk.circle_id = m.circle_id and bk.col = 'books' and bk.id = m.b
                              and m.b is not null and m.b <> '_c' and not bk.deleted
     where m.at > v_msince and m.at <= v_now + interval '5 minutes'
  ),
  groups as (
    select t.circle_id, t.bid, max(t.title) as title, count(*) as n, max(t.at) as at
      from tagged t
     group by t.circle_id, t.bid -- all of them: the phone's cursor moves past every one
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'circle', c.name,
           'bid', g.bid,
           'book', nullif(btrim(g.title), ''),
           'n', g.n,
           'at', g.at
         )) order by g.at), '[]'::jsonb)
    into v_msgs
    from groups g join circles c on c.circle_id = g.circle_id
   where g.bid is null or not public.mj_quiet(g.circle_id, g.bid, v_uid); -- a muted book (notes63 B5-1)

  return v_out || jsonb_build_object('msgs', v_msgs);
end $$;

revoke all on function public.device_inbox(text, timestamptz, text[], timestamptz)   from public;
grant execute on function public.device_inbox(text, timestamptz, text[], timestamptz) to anon, authenticated;
