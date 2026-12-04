-- «المجلس» on the Android notifications (round 51, R5 of .ui-climb/notes48/spec-v2.md). Safe to re-run.
-- Adds to 20261031000000_device_inbox.sql (never edited).
--
--   devices.msgnew                  per phone: «إشعار برسايل المجلس» (Settings), on unless turned off
--   device_msgnew(token, on)        signed in: turn it on or off for this phone of mine; true when the phone is mine
--   device_inbox(token, since, caps, msince)
--                                   as before, plus: when `caps` holds 'msgnew' (only new APKs send it; older ones
--                                   never do and get exactly what they got before), `msgs` = new messages in
--                                   «المجلس» folded per circle and book, newer than `msince` (its own cursor, ≤ 3 days
--                                   back; the cheers' 20 are never shared with them):
--                                     [{circle, bid?, book?, n, at}]   bid/book: the message's tag (ref.b, else b) when
--                                     it is a live circle book; else the circle's (bid absent). No words, no names, no
--                                     page: only how many and where. Every group (none is cut: the phone's cursor
--                                     moves past them all), oldest first; `at` = the newest message of the group
--                                     (the phone's next msince).
--                                   Never my own messages, never a hidden chapter channel (hd-…), never an answer to
--                                   one of my messages (that one is a «msgreply» event).
--   msgreply events (an answer to my message) carry no words when the answer or my message is placed at a page or
--   portion (ref.p / ref.w, or a portion channel): the app may lock it «من غير حرق». Title and tap stay.
--                                   With the phone's switch off: `msgs` = [] and `moff` = true.
--   The read marks are kept on the phone only (mjSeen in the app), so the server can't see them: «new» means newer
--   than the phone's last check (its msince).
-- The old two-argument device_inbox is dropped: two overloads would make PostgREST's call by names ambiguous.

alter table public.devices add column if not exists msgnew boolean not null default true;

create or replace function public.device_msgnew(p_token text, p_on boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_token is null or char_length(p_token) not between 32 and 200 then
    return false;
  end if;
  update public.devices set msgnew = coalesce(p_on, true)
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and user_id = auth.uid();
  return found;
end $$;

-- a message placed at a page or portion: a tag with `p` or `w`, or a channel other than the general one
-- (an older app's portion channel, a chapter's hd-…). The app may lock its words «من غير حرق».
create or replace function public.device_inbox_placed(p_data jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_data -> 'ref') = 'object' and (p_data -> 'ref') ?| array['p', 'w'], false)
      or coalesce(p_data ->> 'ch', 'gen') not in ('', 'gen')
$$;
revoke all on function public.device_inbox_placed(jsonb) from public, anon, authenticated;

drop function if exists public.device_inbox(text, timestamptz);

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
    from groups g join circles c on c.circle_id = g.circle_id;

  return v_out || jsonb_build_object('msgs', v_msgs);
end $$;

revoke all on function public.device_msgnew(text, boolean)                           from public, anon;
revoke all on function public.device_inbox(text, timestamptz, text[], timestamptz)   from public;
grant execute on function public.device_msgnew(text, boolean)                         to authenticated;
grant execute on function public.device_inbox(text, timestamptz, text[], timestamptz) to anon, authenticated;
