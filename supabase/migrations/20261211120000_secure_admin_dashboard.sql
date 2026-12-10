-- Server-controlled administrator roles and a minimal aggregate dashboard RPC.
-- No role can be assigned through the browser; only trusted database operators can write private.user_roles.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
alter table private.user_roles enable row level security;
revoke all on private.user_roles from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Admins can read all attempts" on public.omr_attempts;
create policy "Admins can read all attempts"
on public.omr_attempts for select
to authenticated
using ((select public.is_admin()));

create or replace function public.get_admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if (select auth.uid()) is null or not (select public.is_admin()) then
    raise insufficient_privilege using message = 'Administrator access required.';
  end if;

  select jsonb_build_object(
    'totalStudents', (select count(*) from auth.users u where not exists (
      select 1 from private.user_roles r where r.user_id = u.id and r.role = 'admin'
    )),
    'totalAttempts', (select count(*) from public.omr_attempts),
    'evaluatedAttempts', (select count(*) from public.omr_attempts where stage = 'result'),
    'students', coalesce((
      select jsonb_agg(student order by student->>'lastActive' desc)
      from (
        select jsonb_build_object(
          'userId', u.id,
          'email', u.email,
          'attemptCount', count(a.id),
          'evaluatedCount', count(a.id) filter (where a.stage = 'result'),
          'bestScore', max(nullif(a.payload->'result'->>'marks', '')::numeric),
          'lastActive', max(a.updated_at)
        ) as student
        from auth.users u
        left join public.omr_attempts a on a.user_id = u.id
        where not exists (
          select 1 from private.user_roles r where r.user_id = u.id and r.role = 'admin'
        )
        group by u.id, u.email
      ) rows
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_admin_dashboard() from public, anon;
grant execute on function public.get_admin_dashboard() to authenticated;

-- Bootstrap the first administrator by exact, pre-existing Auth email.
insert into private.user_roles (user_id, role, created_by)
select id, 'admin', id
from auth.users
where lower(email) = lower('vishwajeetsingh80558055@gmail.com')
on conflict (user_id) do update set role = excluded.role;
