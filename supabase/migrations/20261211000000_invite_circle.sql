-- An invite link to another circle asks first (walks-a #14, owner's «ماشي», 2026-12-11): a member already in a
-- circle who opens `#join-<code>` sees «تنضم لـ⁨حلقة ج⁩؟» before anything is joined. The app needs the circle's
-- name for that, which a non-member can't read (circles_select is members only). This reads only the name, the id
-- and whether I'm in it already, for a valid code; nothing is written. Re-runnable.
create or replace function public.invite_circle(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_code   text;
  v_circle public.circles;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- the same reading of the code as join_circle
  v_code := regexp_replace(
              lower(translate(coalesce(p_code, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')),
              '[^0-9a-f]', '', 'g');
  select * into v_circle from public.circles where invite_code = v_code;
  if not found then
    raise exception 'invite code not found' using errcode = 'P0002',
      hint = 'Check the code with the person who invited you.';
  end if;
  return jsonb_build_object(
    'id', v_circle.id,
    'name', v_circle.name,
    'member', exists (select 1 from public.circle_members m where m.circle_id = v_circle.id and m.user_id = v_uid)
  );
end $$;

revoke all on function public.invite_circle(text) from public, anon;
grant execute on function public.invite_circle(text) to authenticated;
