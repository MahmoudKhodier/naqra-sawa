-- =====================================================================
-- An invite link's circle, before joining it: supabase/migrations/20261211000000_invite_circle.sql
-- invite_circle(code) → {id, name, member} for a valid code (P0002 otherwise), signed-in callers only, nothing
-- written, nothing else of the circle given away. Runs after test.sql (users, schema t).
-- Cast here: A makes circle cInv, B joins it; C is an outsider.
-- =====================================================================

begin;
select t.login('A');
select t.set('cInv', c.id::text) from create_circle('حلقة الدعوة') c;
commit;
select t.set('codeInv', invite_code) from circles where id = t.id('cInv');
begin;
select t.login('B');
select t.lives($$select join_circle(t.v('codeInv'))$$, 'invite_circle: (setup) B joins cInv');
commit;

-- ---------- structure ----------
select t.ok(not has_function_privilege('anon', 'public.invite_circle(text)', 'execute'),
            'invite_circle: anon cannot execute it');
select t.ok(has_function_privilege('authenticated', 'public.invite_circle(text)', 'execute'),
            'invite_circle: authenticated can execute it');
select t.ok((select prosecdef from pg_proc where oid = 'public.invite_circle(text)'::regprocedure),
            'invite_circle: security definer (a non-member can''t read circles itself)');
select t.ok((select provolatile <> 'v' from pg_proc where oid = 'public.invite_circle(text)'::regprocedure),
            'invite_circle: not volatile (it cannot write)');

-- what the tables look like before anyone asks (as the admin: every row)
select t.set('inv_circles', (select md5(coalesce(string_agg(c::text, '|' order by c.id), '')) from circles c));
select t.set('inv_members', (select md5(coalesce(string_agg(m::text, '|' order by m.circle_id, m.user_id), '')) from circle_members m));
select t.set('inv_docs', (select md5(coalesce(string_agg(d::text, '|' order by d.circle_id, d.col, d.id), '')) from docs d));

-- ---------- signed out ----------
begin;
select t.login('anon');
select t.throws($$select invite_circle(t.v('codeInv'))$$, '42501', 'invite_circle: anon gets permission denied');
commit;
begin;
-- the authenticated role with no user in the token (auth.uid() is null)
select set_config('role', 'authenticated', true), set_config('request.jwt.claim.sub', '', true),
       set_config('request.jwt.claims', '', true);
select t.throws($$select invite_circle(t.v('codeInv'))$$, '42501', 'invite_circle: no user, no answer',
                '%not authenticated%');
commit;

-- ---------- an outsider ----------
begin;
select t.login('C');
select t.is(invite_circle(t.v('codeInv')),
            jsonb_build_object('id', t.v('cInv'), 'name', 'حلقة الدعوة', 'member', false),
            'invite_circle: an outsider gets the id, the name and member false');
select t.is((select array_agg(k order by k) from jsonb_object_keys(invite_circle(t.v('codeInv'))) k),
            array['id', 'member', 'name'], 'invite_circle: exactly id, name and member, nothing else');
select t.ok(position(t.v('codeInv') in invite_circle(t.v('codeInv'))::text) = 0
            and position(t.v('A') in invite_circle(t.v('codeInv'))::text) = 0
            and position(t.v('B') in invite_circle(t.v('codeInv'))::text) = 0,
            'invite_circle: no invite code, owner or member id in the answer');
select t.is(invite_circle(upper(t.v('codeInv')))->>'id', t.v('cInv'),
            'invite_circle: the code is read like join_circle (upper case)');
select t.is(invite_circle(' ' || substr(t.v('codeInv'), 1, 6) || '-' || substr(t.v('codeInv'), 7) || ' ')->>'id', t.v('cInv'),
            'invite_circle: the code is read like join_circle (spaces and a dash)');
select t.throws($$select invite_circle('000000000000')$$, 'P0002', 'invite_circle: an unknown code raises P0002');
select t.throws($$select invite_circle('')$$, 'P0002', 'invite_circle: an empty code raises P0002');
select t.throws($$select invite_circle(null)$$, 'P0002', 'invite_circle: a null code raises P0002');
select t.throws($$select invite_circle('%')$$, 'P0002', 'invite_circle: a wildcard is no code');
select t.is((select count(*) from circles where id = t.id('cInv')), 0::bigint,
            'invite_circle: asking does not let the outsider read the circle');
select t.is((select count(*) from circle_members where circle_id = t.id('cInv')), 0::bigint,
            'invite_circle: asking does not make the outsider a member');
commit;

-- ---------- members ----------
begin;
select t.login('B');
select t.is(invite_circle(t.v('codeInv')),
            jsonb_build_object('id', t.v('cInv'), 'name', 'حلقة الدعوة', 'member', true),
            'invite_circle: a member gets member true');
select t.login('A');
select t.is(invite_circle(t.v('codeInv'))->'member', 'true'::jsonb, 'invite_circle: the owner gets member true');
commit;

-- ---------- nothing written ----------
select t.is((select md5(coalesce(string_agg(c::text, '|' order by c.id), '')) from circles c), t.v('inv_circles'),
            'invite_circle: circles unchanged');
select t.is((select md5(coalesce(string_agg(m::text, '|' order by m.circle_id, m.user_id), '')) from circle_members m), t.v('inv_members'),
            'invite_circle: circle_members unchanged (no row for the outsider)');
select t.is((select md5(coalesce(string_agg(d::text, '|' order by d.circle_id, d.col, d.id), '')) from docs d), t.v('inv_docs'),
            'invite_circle: docs unchanged');
select t.is((select count(*) from circle_members where circle_id = t.id('cInv') and user_id = t.id('C')), 0::bigint,
            'invite_circle: C is still not in cInv');
