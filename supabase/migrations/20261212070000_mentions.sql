-- Mentions in «المجلس» (notes64 M, 2026-12-12; council .ui-climb/notes64/council/ §4). Safe to re-run.
--
--   msgs/<id>.men = [{u, n}]   who the words mention: u = a member's uid, n = the name as it was put in the words
--                              («@n»). Written by the app when the message is sent (≤10, never me, one each).
--   docs_msgs_men_guard        on a new message (or a deleted id written again): `men`, when there, is an array of at
--                              most 10 objects {u, n}, u a lowercase uuid of a current member of the circle, never the
--                              author, not twice, n a non-empty string of at most 60 characters that the words hold as
--                              «@n» (no hidden mentions: a push needs a visible @). After that `men` never
--                              changes (an edit or a reaction merges and leaves it; a whole-doc write must carry it).
--                              A message without `men` (older apps) passes as before. tg_docs_author_guard is left
--                              alone. Errors: 42501 'mention refused …'.
--                              «@n» counts only as a word of its own (msg_men_tok: the app's boundary rule), and
--                              (fix3) only where it is the longest name of `men` at that «@» (msg_men_hits: the app's
--                              menScan; entries with the same name all count there).
--   mention_pushes             (fix2) one row per message and target, written by docs_notify_mention: pushed = false
--                              when the target blocked the sender in «خاص» or the sender pushed 5 to them in the last
--                              hour (counted on this table; one sender at a time, fix3). Web push and Android both
--                              obey it.
--   docs_notify_mention        AFTER INSERT (so an edit, a reaction or a retry of the same id never notifies again):
--                              a live message with a non-empty `men` (not an `hd-` channel) records each target's
--                              decision, then, when someone is to be pushed, calls qs_call_notify({type: 'mention',
--                              circle, msg}); `notify` pushes only the rows with pushed = true and sends no words.
--                              Calls nothing where push.sql was never run (no qs_call_notify); a push or a decision
--                              that fails never takes the message with it (logged and swallowed).
--   device_inbox               re-created from 20261212064000_dm.sql (five arguments, `dms` kept) with one change: a phone whose
--                              `caps` hold 'mention' (new APKs; older ones never send it and get what they got before)
--                              gets a `mention` event (id 'n:<message>', who, circle, book; never words) for each new
--                              message of someone else that still mentions me (my «@n» a word in its words) and whose
--                              mention_pushes row for me says pushed; such a message is then neither a `msgreply`
--                              event nor counted in the folded `msgs` lines (one line per message). One that isn't
--                              a mention event (capped, the sender blocked, «@me» edited out) keeps its ordinary
--                              line: its reply line or its place in the folded count (fix3 #2: device_inbox_men).

-- does this message mention me? (u is compared as text; a malformed men mentions nobody)
create or replace function public.msg_mentions(p_data jsonb, p_uid text)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_data -> 'men') = 'array'
     and exists (select 1 from jsonb_array_elements(p_data -> 'men') e
                  where jsonb_typeof(e) = 'object' and e ->> 'u' = p_uid)
$$;
revoke all on function public.msg_mentions(jsonb, text) from public, anon, authenticated;

-- the characters a mention's «@n» may stand between (majlis.js's BND: \s and the punctuation), written as escapes,
-- never raw (fix3 #9)
create or replace function public.msg_men_bnd()
returns text language sql immutable set search_path = '' as $f$
  select E' \t\n\r\x0b\f.,!?\u061F\u060C:\u061B()[]\u00AB\u00BB"''\u2026\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'
$f$;
revoke all on function public.msg_men_bnd() from public, anon, authenticated;

-- fix2 #11: does the text hold «@n» as a word of its own? At the start or after a blank or punctuation, and the end,
-- a blank or punctuation after it (majlis.js's BND: the same characters). Never a substring («@سارةx», «x@سارة»).
create or replace function public.msg_men_tok(p_text text, p_n text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  v_t   text := coalesce(p_text, '');
  v_k   text := '@' || coalesce(p_n, '');
  v_bnd text := public.msg_men_bnd();
  v_i   int := 0;
  v_p   int;
  v_b   text;
  v_a   text;
begin
  if coalesce(p_n, '') = '' then return false; end if;
  loop
    v_p := strpos(substr(v_t, v_i + 1), v_k);
    exit when v_p = 0;
    v_i := v_i + v_p;                                   -- where this «@» is (1-based)
    v_b := case when v_i = 1 then '' else substr(v_t, v_i - 1, 1) end;
    v_a := substr(v_t, v_i + char_length(v_k), 1);
    if (v_b = '' or strpos(v_bnd, v_b) > 0) and (v_a = '' or strpos(v_bnd, v_a) > 0) then
      return true;
    end if;
  end loop;
  return false;
end $$;
revoke all on function public.msg_men_tok(text, text) from public, anon, authenticated;

-- fix3 #3: who the words mention, by the app's one rule (majlis.js menScan): the words read from the start, each «@»
-- at a word's start taken once, by the longest name of `men` that fits there as a whole word; every entry with that
-- name counts there (two members with the same name can both be mentioned). Returns their uids (as written).
create or replace function public.msg_men_hits(p_text text, p_men jsonb)
returns text[] language plpgsql immutable set search_path = '' as $$
declare
  v_t   text := coalesce(p_text, '');
  v_len int := char_length(coalesce(p_text, ''));
  v_bnd text := public.msg_men_bnd();
  v_ns  text[];
  v_out text[] := '{}';
  v_i   int := 1;
  v_p   int;
  v_n   text;
  v_hit text;
  v_b   text;
  v_a   text;
begin
  if jsonb_typeof(p_men) is distinct from 'array' then return v_out; end if;
  select array_agg(x.n order by char_length(x.n) desc, x.n) into v_ns
    from (select distinct e ->> 'n' as n from jsonb_array_elements(p_men) e
           where jsonb_typeof(e) = 'object' and jsonb_typeof(e -> 'n') = 'string' and e ->> 'n' <> '') x;
  if v_ns is null then return v_out; end if;
  while v_i <= v_len loop
    v_p := strpos(substr(v_t, v_i), '@');
    exit when v_p = 0;
    v_i := v_i + v_p - 1;                               -- where this «@» is (1-based)
    v_hit := null;
    v_b := case when v_i = 1 then '' else substr(v_t, v_i - 1, 1) end;
    if v_b = '' or strpos(v_bnd, v_b) > 0 then
      foreach v_n in array v_ns loop
        if substr(v_t, v_i + 1, char_length(v_n)) = v_n then
          v_a := substr(v_t, v_i + 1 + char_length(v_n), 1);
          if v_a = '' or strpos(v_bnd, v_a) > 0 then
            v_hit := v_n;
            exit;
          end if;
        end if;
      end loop;
    end if;
    if v_hit is null then
      v_i := v_i + 1;
    else
      v_out := v_out || array(select e ->> 'u' from jsonb_array_elements(p_men) e
                               where jsonb_typeof(e) = 'object' and jsonb_typeof(e -> 'u') = 'string' and e ->> 'n' = v_hit);
      v_i := v_i + 1 + char_length(v_hit);
    end if;
  end loop;
  return v_out;
end $$;
revoke all on function public.msg_men_hits(text, jsonb) from public, anon, authenticated;

-- …and does this message still mention me: my entry in `men` claims an «@» of the words (msg_men_hits: an edit that
-- took it out drops the Android line, as the app drops its «منشن من …» line)
create or replace function public.msg_mentions_tok(p_data jsonb, p_uid text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_uid = any (public.msg_men_hits(p_data ->> 'text', p_data -> 'men')), false)
$$;
revoke all on function public.msg_mentions_tok(jsonb, text) from public, anon, authenticated;

-- fix2 #10: one push decision per message and target, made on the server when the message goes in (the trigger
-- below), for web push (`notify`) and Android (`device_inbox`) alike. pushed = false when the target blocked the sender
-- in «خاص» or the sender already pushed 5 to that target in the hour before (counted here: a delete, an edit or a
-- reaction changes nothing). Server only (no grants, no policies); rows past 7 days go when that sender mentions again.
create table if not exists public.mention_pushes (
  circle_id uuid not null references public.circles (id) on delete cascade,
  msg       text not null,
  sender    uuid not null,
  target    uuid not null,
  at        timestamptz not null default now(),
  pushed    boolean not null,
  primary key (circle_id, msg, target)
);
create index if not exists mention_pushes_pair on public.mention_pushes (sender, target, at);
alter table public.mention_pushes enable row level security;
revoke all on table public.mention_pushes from public, anon, authenticated;

-- is `men` a list a new message may carry? (reads circle_members as the definer; answers only a member of that
-- circle, so nobody learns who is in a circle they are not in)
drop function if exists public.msg_men_ok(uuid, text, jsonb);
create or replace function public.msg_men_ok(p_circle uuid, p_by text, p_men jsonb, p_text text default '')
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  e jsonb;
  v_u text;
  v_seen text[] := '{}';
  v_hits text[];
begin
  if p_men is null or jsonb_typeof(p_men) = 'null' then return true; end if;
  if not exists (select 1 from public.circle_members m where m.circle_id = p_circle and m.user_id = auth.uid()) then
    return false;
  end if;
  if jsonb_typeof(p_men) <> 'array' or jsonb_array_length(p_men) > 10 then return false; end if;
  v_hits := public.msg_men_hits(p_text, p_men);
  for e in select * from jsonb_array_elements(p_men) loop
    if jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'u') is distinct from 'string'
       or jsonb_typeof(e -> 'n') is distinct from 'string' then
      return false;
    end if;
    v_u := e ->> 'u';  -- lowercase only: msg_mentions, device_inbox and notify compare it as it is
    if v_u !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
    if char_length(e ->> 'n') not between 1 and 60 then return false; end if;
    -- a whole «@n» word (fix2 #11) that is the longest name of `men` at its «@» (fix3 #3: never a short name under
    -- a longer one's «@», as the app draws it)
    if not (v_u = any (v_hits)) then return false; end if;
    if v_u = lower(coalesce(p_by, '')) or v_u = any (v_seen) then return false; end if;
    if not exists (select 1 from public.circle_members m where m.circle_id = p_circle and m.user_id = v_u::uuid) then
      return false;
    end if;
    v_seen := v_seen || v_u;
  end loop;
  return true;
end $$;
revoke all on function public.msg_men_ok(uuid, text, jsonb, text) from public, anon;
grant execute on function public.msg_men_ok(uuid, text, jsonb, text) to authenticated;

create or replace function public.tg_docs_msgs_men_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
begin
  if v_uid is null then return new; end if;                  -- service role, maintenance jobs
  if new.col <> 'msgs' or new.deleted then return new; end if; -- tombstones carry no content
  -- an upsert of a key already there: the UPDATE that follows judges it (as the author guard does)
  if tg_op = 'INSERT' and exists (select 1 from public.docs d where d.circle_id = new.circle_id and d.col = new.col and d.id = new.id) then
    return new;
  end if;
  if tg_op = 'INSERT' or old.deleted then
    if not public.msg_men_ok(new.circle_id, coalesce(new.data ->> 'by', v_uid), new.data -> 'men', new.data ->> 'text') then
      raise exception 'mention refused: up to 10 other members of this circle' using errcode = '42501';
    end if;
    return new;
  end if;
  if (old.data -> 'men') is distinct from (new.data -> 'men') then
    raise exception 'mention refused: the mentions of a message never change' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.tg_docs_msgs_men_guard() from public, anon, authenticated;

drop trigger if exists docs_msgs_men_guard on public.docs;
create trigger docs_msgs_men_guard before insert or update on public.docs
  for each row execute function public.tg_docs_msgs_men_guard();

-- the push: once, when the message goes in. Each target's decision goes into mention_pushes first (whether or not web
-- push is installed: Android reads it too); `notify` is called only when someone is to be pushed. Nothing here ever
-- takes the message with it (logged and swallowed).
create or replace function public.tg_docs_notify_mention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_re  text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_by  uuid;
  v_u   uuid;
  v_ok  boolean;
  v_any boolean := false;
  v_now timestamptz;
  e     jsonb;
begin
  if new.col <> 'msgs' or new.deleted or jsonb_typeof(new.data -> 'men') is distinct from 'array'
     or jsonb_array_length(new.data -> 'men') = 0 or coalesce(new.data ->> 'ch', '') ~ '^hd-'
     or lower(coalesce(new.data ->> 'by', '')) !~ v_re then
    return null;
  end if;
  begin
    v_by := lower(new.data ->> 'by')::uuid;
    -- fix3 #1: one message of this sender at a time (two at once would each count without the other's rows), and the
    -- hour measured from when the lock was had
    perform pg_advisory_xact_lock(hashtext('men-rate:' || v_by::text));
    v_now := clock_timestamp();
    delete from public.mention_pushes where sender = v_by and at < v_now - interval '7 days';
    for e in select x from jsonb_array_elements(new.data -> 'men') x limit 10 loop
      continue when jsonb_typeof(e) <> 'object' or coalesce(e ->> 'u', '') !~ v_re;
      v_u := (e ->> 'u')::uuid;
      continue when v_u = v_by;
      v_ok := not exists (select 1 from public.dm_state s join public.dm_threads t on t.id = s.thread_id
                           where s.user_id = v_u and s.blocked
                             and t.user_a = least(v_by, v_u) and t.user_b = greatest(v_by, v_u))
              and (select count(*) from public.mention_pushes p
                    where p.sender = v_by and p.target = v_u and p.pushed and p.at > v_now - interval '1 hour') < 5;
      insert into public.mention_pushes (circle_id, msg, sender, target, at, pushed)
      values (new.circle_id, new.id, v_by, v_u, v_now, v_ok)
      on conflict (circle_id, msg, target) do nothing;
      if found and v_ok then v_any := true; end if;
    end loop;
  exception when others then
    raise warning 'mention decision failed: %', sqlerrm;
    return null;
  end;
  if v_any and to_regprocedure('public.qs_call_notify(jsonb)') is not null then
    begin
      execute 'select public.qs_call_notify($1)'
        using jsonb_build_object('type', 'mention', 'circle', new.circle_id, 'msg', new.id);
    exception when others then
      raise warning 'mention push failed: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
revoke all on function public.tg_docs_notify_mention() from public, anon, authenticated;

drop trigger if exists docs_notify_mention on public.docs;
create trigger docs_notify_mention after insert on public.docs
  for each row execute function public.tg_docs_notify_mention();

-- fix3 #2: is this message a «mention» event for me on Android? «@me» still a word of it (the scan), not an `hd-`
-- channel, and the server's push decision for me says pushed. The same test takes it out of `msgreply` and the folded
-- `msgs` lines, so a message that is no mention event (capped, the sender blocked, «@me» edited out) keeps its
-- ordinary line.
create or replace function public.device_inbox_men(p_circle uuid, p_msg text, p_data jsonb, p_user uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_data ->> 'ch', '') !~ '^hd-'
     and public.msg_mentions_tok(p_data, p_user::text)
     and exists (select 1 from public.mention_pushes p
                  where p.circle_id = p_circle and p.msg = p_msg and p.target = p_user and p.pushed)
$$;
revoke all on function public.device_inbox_men(uuid, text, jsonb, uuid) from public, anon, authenticated;

-- device_inbox: as in 20261212064000_dm.sql (never edited: p_dsince and the `dms` lines), plus the `mention` events
-- (see the header). The same five arguments, so the grants and PostgREST's call by names stay as they were. The
-- four-argument one (msgnew's, or this file's first version) is dropped again in case it came back: two overloads
-- would make the call by names ambiguous.
drop function if exists public.device_inbox(text, timestamptz, text[], timestamptz);

create or replace function public.device_inbox(p_token text, p_since timestamptz default null,
                                               p_caps text[] default null, p_msince timestamptz default null,
                                               p_dsince timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_dev    public.devices;
  v_uid    text;
  v_now    timestamptz := clock_timestamp();
  v_floor  timestamptz := clock_timestamp() - interval '3 days';
  v_since  timestamptz;
  v_msince timestamptz;
  v_men    boolean := coalesce('mention' = any (p_caps), false); -- notes64 M: this phone shows «منشن …» lines
  v_dsince timestamptz;
  v_events jsonb;
  v_msgs   jsonb;
  v_dms    jsonb;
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
  recent as (
    select d.* from public.docs d join circles c on c.circle_id = d.circle_id
     where d.col in ('pokes', 'notes', 'msgs') and not d.deleted
       and d.updated_at > v_since - interval '1 hour'
  ),
  ev as (
    select 'p:' || d.id as id,
           case when d.data ->> 'kind' = 'cheer' then 'cheer' else 'poke' end as kind,
           public.device_inbox_ts(d.data ->> 'at') as at,
           d.circle_id, d.data ->> 'from' as by, d.data ->> 'b' as b, d.data ->> 'wid' as wid, null::text as text
      from recent d
     where d.col = 'pokes' and d.data ->> 'to' = v_uid and coalesce(d.data ->> 'from', '') <> v_uid
    union all
    select 'r:' || d.id || ':' || r.key, 'reply', public.device_inbox_ts(r.value ->> 'at'),
           d.circle_id, r.value ->> 'by', d.data ->> 'b', null, r.value ->> 'text'
      from recent d
      cross join lateral jsonb_each(case when jsonb_typeof(d.data -> 'replies') = 'object' then d.data -> 'replies' else '{}'::jsonb end) r
     where d.col = 'notes' and d.data ->> 'by' = v_uid
       and jsonb_typeof(r.value) = 'object'
       and coalesce(r.value ->> 'by', '') not in ('', v_uid)
       and coalesce(r.value ->> 'text', '') <> ''
    union all
    select 'm:' || d.id, 'msgreply', public.device_inbox_ts(d.data ->> 'at'),
           d.circle_id, d.data ->> 'by', nullif(d.data ->> 'b', ''), null,
           case when public.device_inbox_placed(d.data) or public.device_inbox_placed(o.data) then null
                else d.data ->> 'text' end
      from recent d
      join public.docs o on o.circle_id = d.circle_id and o.col = 'msgs' and o.id = d.data ->> 're'
                        and not o.deleted and o.data ->> 'by' = v_uid
     where d.col = 'msgs' and coalesce(d.data ->> 'by', '') not in ('', v_uid)
       and not (v_men and public.device_inbox_men(d.circle_id, d.id, d.data, v_dev.user_id)) -- a «mention» (fix3 #2)
    union all
    -- notes64 M: messages of others that mention me (never words: the server can't see how far I've got)
    select 'n:' || d.id, 'mention', public.device_inbox_ts(d.data ->> 'at'),
           d.circle_id, d.data ->> 'by',
           nullif(coalesce(nullif(case when jsonb_typeof(d.data -> 'ref') = 'object' then d.data -> 'ref' ->> 'b' end, ''),
                           d.data ->> 'b'), ''), null, null
      from recent d
     where v_men and d.col = 'msgs' and coalesce(d.data ->> 'by', '') not in ('', v_uid)
       and public.device_inbox_men(d.circle_id, d.id, d.data, v_dev.user_id) -- «@me» a word, pushed (fix2 #10/#11)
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

  -- private messages: only for a phone that shows them
  if p_caps is not null and 'dm' = any (p_caps) then
    v_dsince := greatest(coalesce(p_dsince, v_now), v_floor);
    if exists (select 1 from public.profiles p where p.user_id = v_dev.user_id and p.data -> 'dmOff' = 'true'::jsonb) then
      v_dms := '[]'::jsonb;
    else
      select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'thread', g.thread, 'from', nullif(btrim(p.data ->> 'nick'), ''), 'n', g.n, 'at', g.at
             )) order by g.at), '[]'::jsonb)
        into v_dms
        from (
          select t.id as thread, case when t.user_a = v_dev.user_id then t.user_b else t.user_a end as other,
                 count(*) as n, max(m.created_at) as at
            from public.dm_threads t
            join public.dm_messages m on m.thread_id = t.id
            left join public.dm_state s on s.user_id = v_dev.user_id and s.thread_id = t.id
           where (t.user_a = v_dev.user_id or t.user_b = v_dev.user_id)
             and m.sender <> v_dev.user_id and not m.deleted
             and m.created_at > v_dsince and m.created_at <= v_now + interval '5 minutes'
             and m.seq > coalesce(s.seen_seq, 0)
             and not coalesce(s.muted, false) and not coalesce(s.blocked, false)
           group by t.id, t.user_a, t.user_b
        ) g
        left join public.profiles p on p.user_id = g.other;
    end if;
    v_out := v_out || jsonb_build_object('dms', v_dms);
  end if;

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
       and not (v_men and public.device_inbox_men(d.circle_id, d.id, d.data, v_dev.user_id)) -- its own line (fix3 #2)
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
     group by t.circle_id, t.bid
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

revoke all on function public.device_inbox(text, timestamptz, text[], timestamptz, timestamptz) from public;
grant execute on function public.device_inbox(text, timestamptz, text[], timestamptz, timestamptz) to anon, authenticated;
