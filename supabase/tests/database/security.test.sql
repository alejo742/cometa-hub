-- RLS, RPC and storage policy tests. Run: supabase test db
-- Uses only the synthetic seed. Everything runs in a transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

-- ---------------------------------------------------------------- accounts
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-00000000000a', 'valeria@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-00000000000c', 'carmen@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-0000000000ff', 'nadie@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

select is(public.admin_link_user('valeria@example.test', 'p-valeria', false), 'linked', 'admin links an existing account');
select is(public.admin_link_user('carmen@example.test', 'p-carmen', true), 'linked', 'admin links a staff account');
select alike(public.admin_link_user('renato@example.test', 'p-renato', false), 'pending%', 'unknown email becomes a pending link');
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-00000000000e', 'Renato@example.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
select is((select auth_user_id from public.people where id = 'p-renato'), '00000000-0000-4000-8000-00000000000e'::uuid, 'signing up links the pending account');
select is((select count(*)::int from public.pending_links), 0, 'pending link is consumed');

-- ---------------------------------------------------------------- anonymous
set local role anon;
select throws_like($$ select count(*) from public.people $$, '%permission denied%', 'anon cannot read people');
select throws_like($$ select public.current_person_id() $$, '%permission denied%', 'anon cannot call RPC helpers');
reset role;

-- ---------------------------------------------------------------- unlinked account sees nothing
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000ff","role":"authenticated"}';
select is((select count(*)::int from public.people where lifecycle <> 'staff'), 0, 'unlinked: no member records');
select is((select count(*)::int from public.request_assignments), 0, 'unlinked: no assignments');
select is((select count(*)::int from public.resource_versions), 0, 'unlinked: no resources');
select is((select count(*)::int from public.awards), 0, 'unlinked: no awards');
select throws_like($$ select public.save_draft('a-val-libros', '{}', '[]') $$, '%No encontramos%', 'unlinked: cannot write');
reset role;

-- ---------------------------------------------------------------- member (Valeria)
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select is(public.current_person_id(), 'p-valeria', 'member resolves to her person');
select is(public.is_staff(), false, 'member is not staff');
select is((select count(*)::int from public.request_assignments), 6, 'member sees only her 6 assignments');
select is((select count(*)::int from public.people where lifecycle <> 'staff'), 1, 'member sees no other members');
select is((select count(*)::int from public.submission_revisions), 1, 'member sees only her revisions');
select is((select count(*)::int from public.awards where person_id <> 'p-valeria'), 0, 'member sees no one else''s awards');
select is((select count(*)::int from public.resource_drafts), 0, 'member cannot see drafts');
select is((select count(*)::int from public.pending_links), 0, 'member cannot see pending links');
select throws_like($$ insert into public.request_assignments (request_id, person_id, due_at, time_zone) values ('req-libros', 'p-valeria', now(), 'UTC') $$, '%row-level security%', 'member cannot create assignments');
update public.request_assignments set state = 'completed' where id = 'a-val-libros';
select is((select state::text from public.request_assignments where id = 'a-val-libros'), 'assigned', 'member cannot change state directly');
select throws_like($$ select public.admin_link_user('valeria@example.test', 'p-carmen', true) $$, '%permission denied%', 'member cannot self-promote');
select throws_like($$ select public.review_submission('a-cam-libros', 'approved', '', '{}') $$, '%Solo el equipo%', 'member cannot review');
select throws_like($$ select public.save_draft('a-ren-libros', '{}', '[]') $$, '%No encontramos%', 'member cannot write someone else''s assignment');

select lives_ok($$ select public.save_draft('a-val-libros', '{"merchant":{"value":"Librería (ficticia)"}}', '[]') $$, 'member saves a draft');
select is((select state::text from public.request_assignments where id = 'a-val-libros'), 'in_progress', 'draft starts the request');
select throws_like($$ select public.submit_revision('a-val-libros', 'k1', '{}', '[]') $$, '%Falta%', 'submission without evidence is refused');
select throws_like(
  $$ select public.submit_revision('a-val-libros', 'k1',
       '{"merchant":{"value":"L"},"purchaseDate":{"value":"2026-11-02"},"total":{"value":"12.345"},"currency":{"value":"USD"}}',
       '[{"id":"e1","requirementId":"ev-recibo","origin":"synthetic-sample","extraction":"confirmed"}]') $$,
  '%decimales%', 'too many decimals for USD is refused');
select throws_like(
  $$ select public.submit_revision('a-val-libros', 'k1', '{"merchant":{"value":"L"},"purchaseDate":{"value":"2026-11-02"},"total":{"value":"12.34"},"currency":{"value":"USD"}}',
       '[{"id":"e1","requirementId":"ev-recibo","origin":"local-selection","extraction":"confirmed","storagePath":"p-renato/a-ren-libros/x.pdf"}]') $$,
  '%Ruta de archivo no permitida%', 'evidence path in another person''s folder is refused');

select is(
  (public.submit_revision('a-val-libros', 'k1', '{"merchant":{"value":"L"},"purchaseDate":{"value":"2026-11-02"},"total":{"value":"12.34"},"currency":{"value":"USD"}}',
     '[{"id":"e1","requirementId":"ev-recibo","origin":"synthetic-sample","extraction":"confirmed"}]')) ->> 'replayed',
  'false', 'valid submission is accepted');
select is(
  (public.submit_revision('a-val-libros', 'k1', '{}', '[]')) ->> 'replayed',
  'true', 'retry with the same key returns the original');
select is((select count(*)::int from public.submission_revisions r join public.submissions s on s.id = r.submission_id where s.assignment_id = 'a-val-libros'), 1, 'retry adds no revision');
select throws_like($$ select public.submit_revision('a-val-libros', 'k2', '{}', '[]') $$, '%Ya enviaste%', 'a second submission with a new key is refused');

select lives_ok($$ select public.submit_revision('a-val-taller', 't1', '{}', '[]', 'no') $$, 'answering "no" to an optional workshop');
select is((select state::text from public.request_assignments where id = 'a-val-taller'), 'completed', 'response-required, attendance-optional completes on "no"');
select throws_like($$ select public.mark_not_applicable('a-val-tray', 'x') $$, '%no admite%', 'not-applicable refused where not allowed');
select lives_ok($$ select public.mark_not_applicable('a-val-trib', 'Mis datos no cambiaron.') $$, 'not-applicable with a basis');

-- storage: own folder with own assignment only
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('evidence', 'p-valeria/a-val-libros/test.pdf') $$, 'member uploads into her own folder');
select throws_like($$ insert into storage.objects (bucket_id, name) values ('evidence', 'p-renato/a-ren-libros/test.pdf') $$, '%row-level security%', 'member cannot upload into another folder');
select throws_like($$ insert into storage.objects (bucket_id, name) values ('evidence', 'p-valeria/a-ren-libros/test.pdf') $$, '%row-level security%', 'member cannot upload against another assignment');
reset role;

-- ---------------------------------------------------------------- staff (Carmen)
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'evidence'), 1, 'staff can read evidence objects');
select throws_like($$ select public.review_submission('a-val-libros', 'changes_requested', '', '{}') $$, '%Explica%', 'changes need a message');
select lives_ok($$ select public.review_submission('a-val-libros', 'approved', 'Listo.', '{}') $$, 'staff approves');
select is(
  (select string_agg(to_state::text, '>' order by id) from public.assignment_transitions where assignment_id = 'a-val-libros'),
  'in_progress>submitted>in_review>completed', 'full transition history is kept');
select is((select count(*)::int from public.disbursements where award_id = 'aw-val-libros'), 1, 'approval records no payment');
select throws_like($$ insert into public.disbursements (award_id, amount_minor, currency, state, date) values ('aw-ren-libros', 100, 'USD', 'scheduled', '2026-12-10') $$, '%moneda%', 'payment currency must match the award');
reset role;

select * from finish();
rollback;
