-- Private messages between two members (notes64 package D, «خاص»). Safe to re-run.
-- Never in `docs` (every member of a circle reads its docs): three tables of their own, readable only by the two.
--
--   dm_threads(id, user_a, user_b, created_at, last_at)   one per pair (user_a < user_b), across circles: the history
--                                                         survives leaving a circle; made by the first dm_send (never
--                                                         empty: dm_open only finds one)
--   dm_messages(id, thread_id, seq, sender, body, re, deleted, created_at, updated_at)
--                                                         text only (1–2000 characters, the raw text: padding
--                                                         counts; not only blanks); written only through
--                                                         dm_send; a delete (dm_delete) blanks the body for good;
--                                                         nothing else ever changes (dm_messages_freeze)
--   dm_state(user_id, thread_id, seen_seq, muted, blocked, updated_at)
--                                                         mine only: what I read, my mute and my block of the other
--                                                         person (they can't read it)
--   profiles.data.dmOff = true                            my own switch «الرسايل الخاصة» off: nobody starts a thread
--                                                         with me or sends to me (and I send to nobody)
--   circles.settings.dmOff = true                         the owner/admins turned them off for the whole circle (the
--                                                         circle settings' own rule: circles_update)
--
-- Who may send (dm_why, checked in dm_open and dm_send): the two share at least one circle, and at least one shared
-- circle has no dmOff; neither turned theirs off; neither blocked the other. The receiver's block is refused with
-- the neutral 'dm refused' (the app never says "blocked"); dm_can and dm_list never report it. 30 messages a minute
-- per sender. Selects: only the two (no owner/admin exception). Realtime: the three tables are published; RLS filters.
-- Web push: an AFTER INSERT trigger calls qs_call_notify (supabase/setup/push.sql; skipped when it isn't installed)
-- with {type: 'dm', thread, message}; the `notify` function finds the receiver and its mute/block/off on the server.
-- Android: device_inbox gets `p_dsince` and, for a phone whose caps hold 'dm', `dms` = one line per thread
-- [{thread, from, n, at}] (no words). Older apps never touch these tables or send the cap: nothing changes for them.

create table if not exists public.dm_threads (
  id         uuid primary key default gen_random_uuid(),
  user_a     uuid not null references auth.users (id) on delete cascade,
  user_b     uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  constraint dm_threads_pair check (user_a < user_b),
  constraint dm_threads_unique unique (user_a, user_b)
);
create index if not exists dm_threads_b on public.dm_threads (user_b);

create table if not exists public.dm_messages (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.dm_threads (id) on delete cascade,
  seq        bigint generated always as identity,
  sender     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body       text not null,
  re         uuid,
  deleted    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dm_messages_body check ((deleted and body = '') or (not deleted and char_length(body) <= 2000))
);
-- the first version measured only the trimmed text (padding with blanks passed the cap): put the check in its place.
-- Words = at least one character that is neither a blank nor invisible (zero-width U+200B–U+200F, U+2060–U+2064,
-- U+FEFF, the bidi marks U+061C, U+202A–U+202E, U+2066–U+2069, the Unicode spaces, and (fix3 #9) the soft hyphen
-- U+00AD, U+034F, the Hangul fillers U+115F, U+1160, U+3164, U+FFA0 and the braille blank U+2800); dm.js says the
-- same (DM.hasWords) and dm_send repeats it (fix2 #9). Every one is written as an escape (\uXXXX, read by the regex
-- engine), never raw: an editor or a paste that drops one would change the set unseen.
alter table public.dm_messages drop constraint if exists dm_messages_body;
alter table public.dm_messages add constraint dm_messages_body
  check ((deleted and body = '') or (not deleted and char_length(body) <= 2000
         and body ~ '[^ \t\n\r\v\f\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u180E\u2000-\u200F\u2028-\u202F\u205F-\u2064\u2066-\u2069\u2800\u3000\u3164\uFEFF\uFFA0]'));
create index if not exists dm_messages_thread_seq on public.dm_messages (thread_id, seq);
create index if not exists dm_messages_sender_at on public.dm_messages (sender, created_at);
create index if not exists dm_messages_updated on public.dm_messages (thread_id, updated_at);

create table if not exists public.dm_state (
  user_id    uuid not null references auth.users (id) on delete cascade,
  thread_id  uuid not null references public.dm_threads (id) on delete cascade,
  seen_seq   bigint not null default 0,
  muted      boolean not null default false,
  blocked    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);

alter table public.dm_threads  enable row level security;
alter table public.dm_messages enable row level security;
alter table public.dm_state    enable row level security;

revoke all on table public.dm_threads, public.dm_messages, public.dm_state from public, anon, authenticated;
grant select on table public.dm_threads, public.dm_messages, public.dm_state to authenticated;

drop policy if exists dm_threads_select on public.dm_threads;
create policy dm_threads_select on public.dm_threads for select to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);
drop policy if exists dm_messages_select on public.dm_messages;
create policy dm_messages_select on public.dm_messages for select to authenticated
  using (exists (select 1 from public.dm_threads t
                  where t.id = thread_id and (auth.uid() = t.user_a or auth.uid() = t.user_b)));
drop policy if exists dm_state_select on public.dm_state;
create policy dm_state_select on public.dm_state for select to authenticated
  using (user_id = auth.uid());

-- A message never changes, except once: deleted (its body blanked). Not undone; nothing else moves, whoever asks.
create or replace function public.dm_messages_freeze()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.deleted then
    raise exception 'dm message deleted' using errcode = '42501';
  end if;
  if new.id is distinct from old.id or new.thread_id is distinct from old.thread_id or new.seq is distinct from old.seq
     or new.sender is distinct from old.sender or new.re is distinct from old.re or new.created_at is distinct from old.created_at then
    raise exception 'dm messages never change' using errcode = '42501';
  end if;
  if new.deleted then
    new.body := '';
    new.updated_at := clock_timestamp();
    return new;
  end if;
  raise exception 'dm messages never change' using errcode = '42501';
end $$;
drop trigger if exists dm_messages_freeze on public.dm_messages;
create trigger dm_messages_freeze before update on public.dm_messages
  for each row execute function public.dm_messages_freeze();

-- Why p_me can't send to p_other now (null: they may). 'self' | 'apart' (no shared circle) | 'closed' (every shared
-- circle has dmOff) | 'off' (their switch) | 'mineoff' (mine) | 'iblocked' (I blocked them) | 'blocked' (they
-- blocked me: never shown as such).
create or replace function public.dm_why(p_me uuid, p_other uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if p_me is null or p_other is null or p_me = p_other then
    return 'self';
  end if;
  if not exists (select 1 from public.circle_members a join public.circle_members b on b.circle_id = a.circle_id
                  where a.user_id = p_me and b.user_id = p_other) then
    return 'apart';
  end if;
  if not exists (select 1 from public.circle_members a join public.circle_members b on b.circle_id = a.circle_id
                   join public.circles c on c.id = a.circle_id
                  where a.user_id = p_me and b.user_id = p_other
                    and c.settings -> 'dmOff' is distinct from 'true'::jsonb) then
    return 'closed';
  end if;
  if exists (select 1 from public.profiles p where p.user_id = p_other and p.data -> 'dmOff' = 'true'::jsonb) then
    return 'off';
  end if;
  if exists (select 1 from public.profiles p where p.user_id = p_me and p.data -> 'dmOff' = 'true'::jsonb) then
    return 'mineoff';
  end if;
  if exists (select 1 from public.dm_state s join public.dm_threads t on t.id = s.thread_id
              where s.user_id = p_me and s.blocked
                and t.user_a = least(p_me, p_other) and t.user_b = greatest(p_me, p_other)) then
    return 'iblocked';
  end if;
  if exists (select 1 from public.dm_state s join public.dm_threads t on t.id = s.thread_id
              where s.user_id = p_other and s.blocked
                and t.user_a = least(p_me, p_other) and t.user_b = greatest(p_me, p_other)) then
    return 'blocked';
  end if;
  return null;
end $$;

-- What the app may say about sending to p_other: {ok, why}; the other person's block reads as ok (the send itself is
-- refused, neutrally).
create or replace function public.dm_can(p_other uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_why text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  v_why := public.dm_why(auth.uid(), p_other);
  if v_why = 'blocked' then v_why := null; end if;
  return jsonb_build_object('ok', v_why is null, 'why', v_why);
end $$;

-- The thread with p_other when there is one (its history, whatever the rules say now), else {id: null, other} once
-- dm_why lets me write to them (their block doesn't stop it: the first send is then refused, neutrally). Nothing is
-- written: the thread is made by the first dm_send (fix2 #5), so the other person never sees an empty one, by a
-- select or realtime.
create or replace function public.dm_open(p_other uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me  uuid := auth.uid();
  v_row public.dm_threads;
  v_why text;
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_other is null or p_other = v_me then
    raise exception 'dm self' using errcode = '22023';
  end if;
  select * into v_row from public.dm_threads where user_a = least(v_me, p_other) and user_b = greatest(v_me, p_other);
  if found then
    return to_jsonb(v_row);
  end if;
  v_why := public.dm_why(v_me, p_other);
  if v_why is not null and v_why <> 'blocked' then
    raise exception 'dm %', v_why using errcode = '42501';
  end if;
  return jsonb_build_object('id', null, 'other', p_other);
end $$;

-- Send: as me, into a thread of mine (p_thread), or to a person (p_thread null, p_to: their thread, made now when
-- there is none, in the same transaction as its first message), when dm_why allows it; 30 a minute (serialized per
-- sender: two sends into two threads at once can't both count 29). p_id makes a retry safe (a message of mine with
-- that id already in that thread, or in my thread with p_to, is returned as it is). p_re is kept only when it is a
-- message of this thread. The body is checked raw (≤ 2000 with its padding) and must hold words (not only blanks or
-- invisible characters: the table's check).
-- The first version had four arguments: dropped, so the call by names never meets two.
drop function if exists public.dm_send(uuid, text, uuid, uuid);
create or replace function public.dm_send(p_thread uuid, p_body text, p_re uuid default null, p_id uuid default null,
                                          p_to uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me    uuid := auth.uid();
  v_t     public.dm_threads;
  v_other uuid;
  v_why   text;
  v_row   public.dm_messages;
  v_now   timestamptz;
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- one send of mine at a time (the rate count below), across all my threads; a retry waits for its first try
  perform pg_advisory_xact_lock(hashtext('dm-rate:' || v_me::text));
  v_now := clock_timestamp();
  if p_id is not null then
    select * into v_row from public.dm_messages where id = p_id;
    if found then
      if v_row.sender = v_me and (v_row.thread_id = p_thread
           or (p_thread is null and p_to is not null and exists (
                 select 1 from public.dm_threads t where t.id = v_row.thread_id
                    and t.user_a = least(v_me, p_to) and t.user_b = greatest(v_me, p_to)))) then
        return to_jsonb(v_row);
      end if;
      raise exception 'dm id taken' using errcode = '42501';
    end if;
  end if;
  if p_thread is null then
    if p_to is null or p_to = v_me then
      raise exception 'dm self' using errcode = '22023';
    end if;
    v_other := p_to;
  else
    select * into v_t from public.dm_threads where id = p_thread for update;
    if not found or (v_t.user_a <> v_me and v_t.user_b <> v_me) then
      raise exception 'dm not found' using errcode = '42501';
    end if;
    v_other := case when v_t.user_a = v_me then v_t.user_b else v_t.user_a end;
  end if;
  if p_body is null or char_length(p_body) > 2000
     or p_body !~ '[^ \t\n\r\v\f\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u180E\u2000-\u200F\u2028-\u202F\u205F-\u2064\u2066-\u2069\u2800\u3000\u3164\uFEFF\uFFA0]' then
    raise exception 'dm body' using errcode = '22023';
  end if;
  v_why := public.dm_why(v_me, v_other);
  if v_why = 'blocked' then
    raise exception 'dm refused' using errcode = '42501';
  elsif v_why is not null then
    raise exception 'dm %', v_why using errcode = '42501';
  end if;
  if (select count(*) from public.dm_messages where sender = v_me and created_at > v_now - interval '1 minute') >= 30 then
    raise exception 'dm rate' using errcode = '42501';
  end if;
  if p_thread is null then
    -- the first message to them: their thread now (or the one they made a moment ago)
    insert into public.dm_threads (user_a, user_b, created_at, last_at)
    values (least(v_me, v_other), greatest(v_me, v_other), v_now, v_now)
    on conflict (user_a, user_b) do nothing;
    select * into v_t from public.dm_threads
     where user_a = least(v_me, v_other) and user_b = greatest(v_me, v_other) for update;
    p_thread := v_t.id;
  end if;
  if p_re is not null and not exists (select 1 from public.dm_messages where id = p_re and thread_id = p_thread) then
    p_re := null;
  end if;
  insert into public.dm_messages (id, thread_id, sender, body, re, created_at, updated_at)
  values (coalesce(p_id, gen_random_uuid()), p_thread, v_me, p_body, p_re, v_now, v_now)
  returning * into v_row;
  update public.dm_threads set last_at = v_now where id = p_thread;
  -- my own message is read on my side
  insert into public.dm_state (user_id, thread_id, seen_seq, updated_at) values (v_me, p_thread, v_row.seq, v_now)
  on conflict (user_id, thread_id) do update set seen_seq = greatest(public.dm_state.seen_seq, excluded.seen_seq), updated_at = v_now;
  return to_jsonb(v_row);
end $$;

-- Delete my own message: a tombstone both see («اتمسحت»); once.
create or replace function public.dm_delete(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.dm_messages;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_row from public.dm_messages where id = p_id for update;
  if not found or v_row.sender <> auth.uid() then
    raise exception 'dm not found' using errcode = '42501';
  end if;
  if v_row.deleted then
    return to_jsonb(v_row);
  end if;
  update public.dm_messages set deleted = true where id = p_id returning * into v_row;
  return to_jsonb(v_row);
end $$;

-- My side of a thread: read up to p_seen (never back, never past its last message), mute, block. Null = unchanged.
create or replace function public.dm_mark(p_thread uuid, p_seen bigint default null, p_muted boolean default null, p_blocked boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me  uuid := auth.uid();
  v_max bigint;
  v_row public.dm_state;
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.dm_threads where id = p_thread and (user_a = v_me or user_b = v_me)) then
    raise exception 'dm not found' using errcode = '42501';
  end if;
  select coalesce(max(seq), 0) into v_max from public.dm_messages where thread_id = p_thread;
  insert into public.dm_state (user_id, thread_id, seen_seq, muted, blocked, updated_at)
  values (v_me, p_thread, least(greatest(coalesce(p_seen, 0), 0), v_max), coalesce(p_muted, false), coalesce(p_blocked, false), clock_timestamp())
  on conflict (user_id, thread_id) do update
    set seen_seq = greatest(public.dm_state.seen_seq, least(greatest(coalesce(p_seen, 0), 0), v_max)),
        muted = coalesce(p_muted, public.dm_state.muted),
        blocked = coalesce(p_blocked, public.dm_state.blocked),
        updated_at = clock_timestamp()
  returning * into v_row;
  return to_jsonb(v_row);
end $$;

-- My threads, newest first: [{id, other, nick?, last_at, last: {id, seq, sender, body, deleted, created_at}?, unread,
-- seen_seq, muted, blocked, why}] (why: as dm_can's; the other person's block is never told). A thread is made with
-- its first message (dm_send); one with none (made by an older build of this file) is left out.
create or replace function public.dm_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_me  uuid := auth.uid();
  v_out jsonb;
begin
  if v_me is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(x.j order by x.last_at desc), '[]'::jsonb) into v_out
    from (
      select t.last_at, jsonb_build_object(
               'id', t.id,
               'other', case when t.user_a = v_me then t.user_b else t.user_a end,
               -- their chosen name, for someone who is in none of the circles open on my phone
               'nick', (select nullif(btrim(p.data ->> 'nick'), '') from public.profiles p
                         where p.user_id = case when t.user_a = v_me then t.user_b else t.user_a end),
               'created_at', t.created_at,
               'last_at', t.last_at,
               'last', (select jsonb_build_object('id', m.id, 'seq', m.seq, 'sender', m.sender, 'body', m.body,
                                                  'deleted', m.deleted, 'created_at', m.created_at, 'updated_at', m.updated_at)
                          from public.dm_messages m where m.thread_id = t.id order by m.seq desc limit 1),
               'unread', (select count(*) from public.dm_messages m
                           where m.thread_id = t.id and m.sender <> v_me and not m.deleted and m.seq > coalesce(s.seen_seq, 0)),
               'seen_seq', coalesce(s.seen_seq, 0),
               'muted', coalesce(s.muted, false),
               'blocked', coalesce(s.blocked, false),
               'why', nullif(public.dm_why(v_me, case when t.user_a = v_me then t.user_b else t.user_a end), 'blocked')
             ) as j
        from public.dm_threads t
        left join public.dm_state s on s.user_id = v_me and s.thread_id = t.id
       where (t.user_a = v_me or t.user_b = v_me)
         and exists (select 1 from public.dm_messages m where m.thread_id = t.id)
    ) x;
  return v_out;
end $$;

-- Web push for a new message (supabase/setup/push.sql installs qs_call_notify; without it, nothing is sent). A push
-- that fails (pg_net, the vault) never takes the message with it: logged and swallowed.
create or replace function public.dm_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if to_regprocedure('public.qs_call_notify(jsonb)') is not null then
    begin
      execute 'select public.qs_call_notify($1)'
        using jsonb_build_object('type', 'dm', 'thread', new.thread_id, 'message', new.id);
    exception when others then
      raise warning 'dm push failed: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
drop trigger if exists dm_messages_notify on public.dm_messages;
create trigger dm_messages_notify after insert on public.dm_messages
  for each row execute function public.dm_notify();

revoke all on function public.dm_messages_freeze()                       from public, anon, authenticated;
revoke all on function public.dm_why(uuid, uuid)                          from public, anon, authenticated;
revoke all on function public.dm_notify()                                 from public, anon, authenticated;
revoke all on function public.dm_can(uuid)                                from public, anon;
revoke all on function public.dm_open(uuid)                               from public, anon;
revoke all on function public.dm_send(uuid, text, uuid, uuid, uuid)       from public, anon;
revoke all on function public.dm_delete(uuid)                             from public, anon;
revoke all on function public.dm_mark(uuid, bigint, boolean, boolean)     from public, anon;
revoke all on function public.dm_list()                                   from public, anon;
grant execute on function public.dm_can(uuid)                             to authenticated;
grant execute on function public.dm_open(uuid)                            to authenticated;
grant execute on function public.dm_send(uuid, text, uuid, uuid, uuid)    to authenticated;
grant execute on function public.dm_delete(uuid)                          to authenticated;
grant execute on function public.dm_mark(uuid, bigint, boolean, boolean)  to authenticated;
grant execute on function public.dm_list()                                to authenticated;

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    foreach t in array array['dm_threads', 'dm_messages', 'dm_state'] loop
      if not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- device_inbox: as in 20261204180000_msgnew.sql (never edited), plus `p_dsince` and, when `caps` holds 'dm',
-- `dms` = [{thread, from, n, at}]: new messages from others since p_dsince (≤ 3 days back) that I haven't read, one
-- line per thread, oldest first, `from` = their nick, no words. None while my own switch is off; none for a muted or
-- blocked thread; `at` = the newest of its messages (the phone's next dsince).
-- The four-argument function is dropped: two overloads would make PostgREST's call by names ambiguous. Older APKs
-- (2 or 4 named arguments) still match this one.
-- ---------------------------------------------------------------------------------------------------------------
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
