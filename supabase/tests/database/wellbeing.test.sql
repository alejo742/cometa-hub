-- Wellbeing scope: only the 'wellbeing' role manages therapists; members see only their own.
-- Synthetic data only; rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'valeria-w@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-0000000000a2', 'diego-w@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-0000000000a3', 'carmen-w@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.people set auth_user_id = '00000000-0000-4000-8000-0000000000a1' where id = 'p-valeria';
update public.people set auth_user_id = '00000000-0000-4000-8000-0000000000a2' where id = 'p-diego';
update public.people set auth_user_id = '00000000-0000-4000-8000-0000000000a3' where id = 'p-carmen';
insert into public.role_assignments (person_id, role) values ('p-carmen', 'staff') on conflict do nothing;

insert into public.therapists (id, name, booking_url) values ('th-a', 'Terapeuta A (ficticia)', 'https://example.org/a'), ('th-b', 'Terapeuta B (ficticio)', 'https://example.org/b');
insert into public.therapist_assignments (person_id, therapist_id) values ('p-valeria', 'th-a'), ('p-diego', 'th-b');

select throws_like($$ insert into public.therapists (name, booking_url) values ('x', 'http://inseguro') $$, '%check%', 'booking links must be https');

-- member: only her own assignment and therapist
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.therapist_assignments), 1, 'member sees only her assignment');
select is((select string_agg(id, ',') from public.therapists), 'th-a', 'member sees only her therapist');
select throws_like($$ insert into public.therapists (name, booking_url) values ('x', 'https://e.org') $$, '%row-level security%', 'member cannot add therapists');
reset role;

-- general staff without the wellbeing role: no access
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}';
select is(public.is_wellbeing(), false, 'staff is not wellbeing by default');
select is((select count(*)::int from public.therapist_assignments), 0, 'staff without wellbeing role sees no assignments');
select is((select count(*)::int from public.therapists), 0, 'staff without wellbeing role sees no therapists');
reset role;

-- wellbeing role: manages everything
insert into public.role_assignments (person_id, role) values ('p-carmen', 'wellbeing');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}';
select is((select count(*)::int from public.therapist_assignments), 2, 'wellbeing sees all assignments');
select lives_ok($$ insert into public.therapists (name, booking_url) values ('Terapeuta C (ficticia)', 'https://example.org/c') $$, 'wellbeing adds a therapist');
select lives_ok($$ update public.therapist_assignments set therapist_id = 'th-b' where person_id = 'p-valeria' $$, 'wellbeing reassigns');
reset role;

select * from finish();
rollback;
