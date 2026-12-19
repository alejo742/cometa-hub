-- Wellbeing (TTC): therapists and who is assigned to whom.
-- Restricted scope: only people with the 'wellbeing' role manage this; a member reads only their own
-- assignment and their own therapist. No session content lives here. Booking happens on each
-- therapist's own Google booking page.

alter table public.role_assignments drop constraint if exists role_assignments_role_check;
alter table public.role_assignments add constraint role_assignments_role_check check (role in ('staff', 'wellbeing'));

create or replace function public.is_wellbeing()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.role_assignments r
    join public.people p on p.id = r.person_id
    where p.auth_user_id = (select auth.uid()) and r.role = 'wellbeing'
  );
$$;

create table public.therapists (
  id text primary key default ('th-' || replace(gen_random_uuid()::text, '-', '')),
  name text not null check (length(trim(name)) > 0),
  booking_url text not null check (booking_url ~ '^https://'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.therapist_assignments (
  person_id text primary key references public.people (id) on delete cascade,
  therapist_id text not null references public.therapists (id) on delete restrict,
  assigned_at timestamptz not null default now()
);
create index therapist_assignments_therapist_idx on public.therapist_assignments (therapist_id);

alter table public.therapists enable row level security;
alter table public.therapist_assignments enable row level security;

create policy therapist_assignments_read on public.therapist_assignments for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_wellbeing()));
create policy therapist_assignments_write on public.therapist_assignments for all to authenticated
  using ((select public.is_wellbeing())) with check ((select public.is_wellbeing()));

create policy therapists_read on public.therapists for select to authenticated
  using (
    (select public.is_wellbeing())
    or id = (select a.therapist_id from public.therapist_assignments a where a.person_id = (select public.current_person_id()))
  );
create policy therapists_write on public.therapists for all to authenticated
  using ((select public.is_wellbeing())) with check ((select public.is_wellbeing()));

grant select, insert, update, delete on public.therapists, public.therapist_assignments to authenticated;
grant execute on function public.is_wellbeing() to authenticated;
