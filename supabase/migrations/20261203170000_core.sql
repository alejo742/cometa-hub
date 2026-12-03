-- Cometa Hub core schema.
-- Security model:
--   * Every table has RLS. A signed-in account sees nothing until an admin links it to a person.
--   * Members read their own records; people with the 'staff' role read operational records.
--   * State changes on requests/submissions/reviews only happen through SECURITY DEFINER functions
--     that validate the caller, the state machine and idempotency.
--   * Approving evidence never records a payment; disbursements are separate rows.

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------------ people & roles

create table public.people (
  id text primary key default gen_random_uuid()::text,
  auth_user_id uuid unique references auth.users (id) on delete set null,
  preferred_name text not null,
  full_name text not null,
  pronouns text,
  time_zone text not null default 'America/Lima',
  locale text not null default 'es-PE' check (locale in ('es-PE', 'en-US')),
  lifecycle text not null check (lifecycle in ('student', 'graduating', 'alumni', 'staff')),
  current_city text not null default '',
  avatar_color text not null default 'snow' check (avatar_color in ('green', 'pink', 'yellow', 'snow')),
  graduation_year int,
  created_at timestamptz not null default now()
);

-- Pending invitations live apart from people so contact addresses are never exposed through people reads.
create table public.pending_links (
  email text primary key check (email = lower(email)),
  person_id text not null references public.people (id) on delete cascade,
  grant_staff boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.role_assignments (
  person_id text not null references public.people (id) on delete cascade,
  role text not null check (role in ('staff')),
  primary key (person_id, role)
);

create table public.memberships (
  id text primary key default gen_random_uuid()::text,
  person_id text not null references public.people (id) on delete cascade,
  program text not null default 'Comunidad Cometa',
  cohort text not null,
  basis text not null check (basis in ('cometa_funded', 'university_aid', 'alumni')),
  starts_on date not null,
  status text not null check (status in ('active', 'alumni'))
);

create table public.app_config (
  key text primary key,
  value jsonb not null
);

-- ------------------------------------------------------------------ helpers

create or replace function public.current_person_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.people p where p.auth_user_id = (select auth.uid());
$$;

create or replace function public.is_staff()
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
    where p.auth_user_id = (select auth.uid()) and r.role = 'staff'
  );
$$;

create or replace function public.config_flag(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (c.value)::text::boolean from public.app_config c where c.key = p_key), false);
$$;

-- ------------------------------------------------------------------ profiles

create table public.profiles (
  person_id text primary key references public.people (id) on delete cascade,
  bio text not null default '',
  topics text[] not null default '{}',
  education jsonb not null default '[]',
  experiences jsonb not null default '[]',
  peer_visible jsonb not null default '{"bio": true, "experiences": true, "education": true}',
  updated_at timestamptz not null default now()
);

create table public.profile_snapshots (
  id text primary key default gen_random_uuid()::text,
  person_id text not null references public.people (id) on delete cascade,
  assignment_id text not null,
  period_label text not null,
  confirmed_at timestamptz not null default now(),
  content jsonb not null,
  unique (assignment_id)
);

-- ------------------------------------------------------------------ resources

create table public.resources (
  id text primary key default gen_random_uuid()::text,
  kind text not null default 'guide' check (kind in ('policy', 'guide', 'booking', 'recording')),
  restricted boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.resource_versions (
  resource_id text not null references public.resources (id) on delete cascade,
  version int not null check (version > 0),
  title text not null,
  summary text not null default '',
  body text not null default '',
  owner text not null,
  audiences text[] not null check (cardinality(audiences) > 0),
  topics text[] not null default '{}',
  review_by date not null,
  external_url text check (external_url is null or external_url ~ '^https?://'),
  published_at timestamptz not null default now(),
  change_note text not null,
  primary key (resource_id, version)
);

-- Drafts are staff-only; members only ever read published versions.
create table public.resource_drafts (
  resource_id text primary key references public.resources (id) on delete cascade,
  title text not null,
  summary text not null default '',
  body text not null default '',
  owner text not null default '',
  audiences text[] not null default '{}',
  topics text[] not null default '{}',
  review_by date,
  external_url text,
  change_note text not null default '',
  based_on_version int,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ benefits & money

create table public.benefit_definitions (
  id text primary key default gen_random_uuid()::text,
  code text not null unique check (code = upper(code) and length(code) between 2 and 32),
  label text not null,
  purpose text not null default '',
  funding_mode text not null check (funding_mode in ('advance_with_evidence', 'reimbursement', 'allowance_no_evidence')),
  period text not null check (period in ('academic_year', 'travel_year', 'event', 'month')),
  evidence jsonb not null default '[]',
  fields jsonb not null default '[]',
  policy_resource_id text references public.resources (id),
  created_at timestamptz not null default now(),
  created_by text references public.people (id),
  check (funding_mode = 'allowance_no_evidence' or jsonb_array_length(evidence) > 0)
);

create table public.awards (
  id text primary key default gen_random_uuid()::text,
  person_id text not null references public.people (id) on delete cascade,
  benefit_id text not null references public.benefit_definitions (id),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency in ('PEN', 'USD', 'EUR', 'CLP', 'JPY')),
  period_label text not null,
  funding_source text not null default 'cometa' check (funding_source = 'cometa'),
  approval_note text not null default ''
);

create table public.disbursements (
  id text primary key default gen_random_uuid()::text,
  award_id text not null references public.awards (id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency in ('PEN', 'USD', 'EUR', 'CLP', 'JPY')),
  state text not null check (state in ('scheduled', 'recorded')),
  date date not null,
  note text not null default ''
);

-- A payment must be in the award's currency; conversion is never implicit.
create or replace function public.check_disbursement_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.currency <> (select a.currency from public.awards a where a.id = new.award_id) then
    raise exception 'La moneda del pago debe coincidir con la asignación (no convertimos).';
  end if;
  return new;
end;
$$;

create trigger disbursement_currency before insert or update on public.disbursements
  for each row execute function public.check_disbursement_currency();

create table public.coverage_notes (
  id text primary key default gen_random_uuid()::text,
  person_id text not null references public.people (id) on delete cascade,
  benefit_id text not null references public.benefit_definitions (id),
  reason text not null,
  effective_from date not null
);

-- ------------------------------------------------------------------ requests

create table public.request_definitions (
  id text primary key default gen_random_uuid()::text,
  title text not null check (length(trim(title)) > 0),
  kind text not null check (kind in ('evidence', 'profile_update', 'response', 'conditional_document')),
  description text not null default '',
  benefit_id text references public.benefit_definitions (id),
  response_required boolean not null default true,
  attendance_required boolean not null default false,
  completion_rule text not null check (completion_rule in ('self_reported', 'staff_verified')),
  allow_not_applicable boolean not null default false,
  resource_ids text[] not null default '{}',
  owner text not null default '',
  audience_note text not null default '',
  opens_at timestamptz not null default now(),
  default_due_at timestamptz not null,
  external_url text check (external_url is null or external_url ~ '^https?://'),
  capacity_seats int,
  capacity_taken int
);

create type public.assignment_state as enum (
  'assigned', 'in_progress', 'submitted', 'in_review', 'changes_requested',
  'resubmitted', 'completed', 'not_applicable', 'waived', 'cancelled'
);

create table public.request_assignments (
  id text primary key default gen_random_uuid()::text,
  request_id text not null references public.request_definitions (id) on delete cascade,
  person_id text not null references public.people (id) on delete cascade,
  state public.assignment_state not null default 'assigned',
  due_at timestamptz not null,
  time_zone text not null,
  basis text,
  unique (request_id, person_id)
);

create table public.assignment_transitions (
  id bigint generated always as identity primary key,
  assignment_id text not null references public.request_assignments (id) on delete cascade,
  at timestamptz not null default now(),
  from_state public.assignment_state not null,
  to_state public.assignment_state not null,
  actor_id text references public.people (id),
  note text
);

create table public.submissions (
  id text primary key default gen_random_uuid()::text,
  assignment_id text not null unique references public.request_assignments (id) on delete cascade,
  owner_id text not null references public.people (id) on delete cascade,
  draft jsonb,
  draft_saved_at timestamptz
);

create sequence public.submission_reference_seq start 1100;

create table public.submission_revisions (
  id text primary key default gen_random_uuid()::text,
  submission_id text not null references public.submissions (id) on delete cascade,
  number int not null,
  reference text not null unique,
  submitted_at timestamptz not null default now(),
  idempotency_key text not null,
  "values" jsonb not null default '{}',
  evidence jsonb not null default '[]',
  policy_versions jsonb not null default '[]',
  response text check (response in ('yes', 'no')),
  unique (submission_id, number),
  unique (submission_id, idempotency_key)
);

create table public.review_decisions (
  id text primary key default gen_random_uuid()::text,
  revision_id text not null references public.submission_revisions (id) on delete cascade,
  reviewer_id text not null references public.people (id),
  decision text not null check (decision in ('approved', 'changes_requested')),
  message text not null default '',
  field_notes jsonb not null default '{}',
  at timestamptz not null default now()
);

create index on public.request_assignments (person_id);
create index on public.assignment_transitions (assignment_id);
create index on public.submission_revisions (submission_id);
create index on public.review_decisions (revision_id);
create index on public.awards (person_id);
create index on public.disbursements (award_id);

-- ------------------------------------------------------------------ RLS

alter table public.people enable row level security;
alter table public.pending_links enable row level security;
alter table public.role_assignments enable row level security;
alter table public.memberships enable row level security;
alter table public.app_config enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_snapshots enable row level security;
alter table public.resources enable row level security;
alter table public.resource_versions enable row level security;
alter table public.resource_drafts enable row level security;
alter table public.benefit_definitions enable row level security;
alter table public.awards enable row level security;
alter table public.disbursements enable row level security;
alter table public.coverage_notes enable row level security;
alter table public.request_definitions enable row level security;
alter table public.request_assignments enable row level security;
alter table public.assignment_transitions enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_revisions enable row level security;
alter table public.review_decisions enable row level security;
-- pending_links: no policies at all (admin SQL only).

-- People: yourself, staff see everyone, and members can see staff names (they appear in histories).
create policy people_read on public.people for select to authenticated
  using (auth_user_id = (select auth.uid()) or (select public.is_staff()) or lifecycle = 'staff');

create policy roles_read on public.role_assignments for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_staff()));

create policy memberships_read on public.memberships for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_staff()));

create policy config_read on public.app_config for select to authenticated
  using ((select public.current_person_id()) is not null);

create policy profiles_read on public.profiles for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_staff()));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (person_id = (select public.current_person_id()));
create policy profiles_update on public.profiles for update to authenticated
  using (person_id = (select public.current_person_id()))
  with check (person_id = (select public.current_person_id()));

create policy snapshots_read on public.profile_snapshots for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_staff()));

-- Published resources: any linked person. Drafts and resource rows: staff writes.
create policy resources_read on public.resources for select to authenticated
  using ((select public.current_person_id()) is not null);
create policy resources_staff_insert on public.resources for insert to authenticated
  with check ((select public.is_staff()));
create policy resources_staff_update on public.resources for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy versions_read on public.resource_versions for select to authenticated
  using ((select public.current_person_id()) is not null);

create policy drafts_staff_all on public.resource_drafts for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy benefits_read on public.benefit_definitions for select to authenticated
  using ((select public.current_person_id()) is not null);
create policy benefits_staff_insert on public.benefit_definitions for insert to authenticated
  with check ((select public.is_staff()));

create policy awards_read on public.awards for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_staff()));
create policy awards_staff_insert on public.awards for insert to authenticated
  with check ((select public.is_staff()));

create policy disbursements_read on public.disbursements for select to authenticated
  using ((select public.is_staff()) or exists (
    select 1 from public.awards a where a.id = award_id and a.person_id = (select public.current_person_id())));
create policy disbursements_staff_insert on public.disbursements for insert to authenticated
  with check ((select public.is_staff()));

create policy coverage_read on public.coverage_notes for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_staff()));

create policy definitions_read on public.request_definitions for select to authenticated
  using ((select public.is_staff()) or exists (
    select 1 from public.request_assignments a
    where a.request_id = request_definitions.id and a.person_id = (select public.current_person_id())));
create policy definitions_staff_update on public.request_definitions for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy assignments_read on public.request_assignments for select to authenticated
  using (person_id = (select public.current_person_id()) or (select public.is_staff()));

create policy transitions_read on public.assignment_transitions for select to authenticated
  using ((select public.is_staff()) or exists (
    select 1 from public.request_assignments a
    where a.id = assignment_transitions.assignment_id and a.person_id = (select public.current_person_id())));

create policy submissions_read on public.submissions for select to authenticated
  using (owner_id = (select public.current_person_id()) or (select public.is_staff()));

create policy revisions_read on public.submission_revisions for select to authenticated
  using ((select public.is_staff()) or exists (
    select 1 from public.submissions s
    where s.id = submission_revisions.submission_id and s.owner_id = (select public.current_person_id())));

create policy reviews_read on public.review_decisions for select to authenticated
  using ((select public.is_staff()) or exists (
    select 1 from public.submission_revisions r join public.submissions s on s.id = r.submission_id
    where r.id = review_decisions.revision_id and s.owner_id = (select public.current_person_id())));

-- ------------------------------------------------------------------ state machine (mirrors src/domain/requests.ts)

create or replace function public.next_assignment_state(p_from public.assignment_state, p_event text)
returns public.assignment_state
language sql
immutable
set search_path = ''
as $$
  select (case p_event
    when 'start' then case p_from when 'assigned' then 'in_progress' end
    when 'submit' then case p_from when 'assigned' then 'submitted' when 'in_progress' then 'submitted' when 'changes_requested' then 'resubmitted' end
    when 'begin_review' then case p_from when 'submitted' then 'in_review' when 'resubmitted' then 'in_review' end
    when 'request_changes' then case p_from when 'in_review' then 'changes_requested' when 'submitted' then 'changes_requested' when 'resubmitted' then 'changes_requested' end
    when 'approve' then case p_from when 'in_review' then 'completed' when 'submitted' then 'completed' when 'resubmitted' then 'completed' end
    when 'mark_not_applicable' then case p_from when 'assigned' then 'not_applicable' when 'in_progress' then 'not_applicable' end
    when 'waive' then case p_from when 'assigned' then 'waived' when 'in_progress' then 'waived' when 'changes_requested' then 'waived' end
    when 'cancel' then case when p_from in ('assigned', 'in_progress', 'submitted', 'in_review', 'changes_requested', 'resubmitted') then 'cancelled' end
  end)::public.assignment_state;
$$;

create or replace function public.apply_transition(p_assignment_id text, p_to public.assignment_state, p_actor text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.assignment_state;
begin
  select state into v_from from public.request_assignments where id = p_assignment_id;
  insert into public.assignment_transitions (assignment_id, from_state, to_state, actor_id, note)
    values (p_assignment_id, v_from, p_to, p_actor, p_note);
  update public.request_assignments set state = p_to where id = p_assignment_id;
end;
$$;

-- Evidence uploaded to storage must live in the submitter's own folder and actually exist.
create or replace function public.assert_evidence_paths(p_person text, p_evidence jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ev jsonb;
  v_path text;
begin
  for v_ev in select * from jsonb_array_elements(coalesce(p_evidence, '[]'::jsonb)) loop
    v_path := v_ev ->> 'storagePath';
    if v_path is null then
      if coalesce(v_ev ->> 'origin', '') <> 'synthetic-sample'
         and coalesce(v_ev ->> 'extraction', '') not in ('unsupported', 'unreadable', 'too_large') then
        raise exception 'Este archivo no se subió. Vuelve a elegirlo.';
      end if;
      continue;
    end if;
    if split_part(v_path, '/', 1) <> p_person then
      raise exception 'Ruta de archivo no permitida.';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'evidence' and o.name = v_path) then
      raise exception 'No encontramos el archivo subido. Vuelve a elegirlo.';
    end if;
  end loop;
end;
$$;

create or replace function public.validate_submission(p_def public.request_definitions, p_values jsonb, p_evidence jsonb, p_response text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_benefit public.benefit_definitions;
  v_req jsonb;
  v_field jsonb;
  v_value text;
  v_currency text;
  v_exp int;
begin
  if p_def.kind = 'response' then
    if p_response is null then raise exception 'Elige sí o no.'; end if;
    return;
  end if;
  if p_def.kind = 'profile_update' then
    if coalesce(p_values #>> '{snapshot,value}', '') = '' then raise exception 'Confirma tu trayectoria primero.'; end if;
    return;
  end if;
  if p_def.kind = 'conditional_document' then
    if coalesce(p_values #>> '{confirmation,value}', '') <> 'done' then raise exception 'Confirma que completaste el formulario.'; end if;
    return;
  end if;

  select * into v_benefit from public.benefit_definitions where id = p_def.benefit_id;
  for v_req in select * from jsonb_array_elements(coalesce(v_benefit.evidence, '[{"id":"ev-doc","label":"Documento","required":true}]'::jsonb)) loop
    if (v_req ->> 'required')::boolean and not exists (
      select 1 from jsonb_array_elements(coalesce(p_evidence, '[]'::jsonb)) e
      where e ->> 'requirementId' = v_req ->> 'id' and e ->> 'extraction' not in ('unsupported', 'unreadable', 'too_large')
    ) then
      raise exception 'Falta: %. Si tu archivo no se pudo leer, sube otro.', lower(v_req ->> 'label');
    end if;
  end loop;

  for v_field in select * from jsonb_array_elements(coalesce(v_benefit.fields, '[]'::jsonb)) loop
    v_value := trim(coalesce(p_values #>> array[v_field ->> 'key', 'value'], ''));
    if (v_field ->> 'required')::boolean and v_value = '' then
      raise exception 'Completa «%».', v_field ->> 'label';
    end if;
    if v_field ->> 'type' = 'money' and v_value <> '' then
      v_currency := coalesce(p_values #>> '{currency,value}', '');
      v_exp := case v_currency when 'PEN' then 2 when 'USD' then 2 when 'EUR' then 2 when 'CLP' then 0 when 'JPY' then 0 end;
      if v_exp is null then raise exception 'Elige la moneda del comprobante.'; end if;
      if (v_exp = 0 and v_value !~ '^\d+$') or (v_exp = 2 and v_value !~ '^\d+([.,]\d{1,2})?$') then
        raise exception 'Revisa el monto: % admite hasta % decimales.', v_currency, v_exp;
      end if;
    end if;
    if v_field ->> 'type' = 'date' and v_value <> '' and v_value !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Revisa la fecha en «%».', v_field ->> 'label';
    end if;
  end loop;
end;
$$;

-- ------------------------------------------------------------------ member RPCs

create or replace function public.save_draft(p_assignment_id text, p_values jsonb, p_evidence jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := public.current_person_id();
  v_a public.request_assignments;
begin
  select * into v_a from public.request_assignments where id = p_assignment_id for update;
  if v_a.id is null or v_a.person_id is distinct from v_me then
    raise exception 'No encontramos esta solicitud.';
  end if;
  if v_a.state not in ('assigned', 'in_progress', 'changes_requested') then
    raise exception 'Esta solicitud ya no acepta cambios.';
  end if;
  perform public.assert_evidence_paths(v_me, p_evidence);
  insert into public.submissions (assignment_id, owner_id, draft, draft_saved_at)
    values (p_assignment_id, v_me, jsonb_build_object('values', p_values, 'evidence', p_evidence), now())
    on conflict (assignment_id) do update set draft = excluded.draft, draft_saved_at = excluded.draft_saved_at;
  if v_a.state = 'assigned' then
    perform public.apply_transition(p_assignment_id, 'in_progress', v_me, null);
  end if;
end;
$$;

-- Idempotent per (assignment, key): a retry returns the original revision without adding history.
create or replace function public.submit_revision(
  p_assignment_id text, p_idempotency_key text, p_values jsonb, p_evidence jsonb, p_response text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := public.current_person_id();
  v_a public.request_assignments;
  v_def public.request_definitions;
  v_sub public.submissions;
  v_existing public.submission_revisions;
  v_to public.assignment_state;
  v_number int;
  v_reference text;
  v_policy jsonb;
begin
  if coalesce(trim(p_idempotency_key), '') = '' then raise exception 'Falta la clave de envío.'; end if;
  select * into v_a from public.request_assignments where id = p_assignment_id for update;
  if v_a.id is null or v_a.person_id is distinct from v_me then
    raise exception 'No encontramos esta solicitud.';
  end if;
  select * into v_def from public.request_definitions where id = v_a.request_id;

  select * into v_sub from public.submissions where assignment_id = p_assignment_id;
  if v_sub.id is not null then
    select * into v_existing from public.submission_revisions where submission_id = v_sub.id and idempotency_key = p_idempotency_key;
    if v_existing.id is not null then
      return jsonb_build_object('reference', v_existing.reference, 'number', v_existing.number, 'replayed', true);
    end if;
  end if;

  v_to := public.next_assignment_state(v_a.state, 'submit');
  if v_to is null then
    raise exception 'Ya enviaste esta solicitud. Revisa su estado antes de enviar otra vez.';
  end if;
  perform public.validate_submission(v_def, p_values, p_evidence, p_response);
  perform public.assert_evidence_paths(v_me, p_evidence);
  if v_def.completion_rule = 'self_reported' then v_to := 'completed'; end if;

  if v_sub.id is null then
    insert into public.submissions (assignment_id, owner_id) values (p_assignment_id, v_me) returning * into v_sub;
  end if;

  select coalesce(max(number), 0) + 1 into v_number from public.submission_revisions where submission_id = v_sub.id;
  v_reference := 'CMT-' || extract(year from now())::int || '-' || lpad(nextval('public.submission_reference_seq')::text, 4, '0');
  select coalesce(jsonb_agg(jsonb_build_object('resourceId', rv.resource_id, 'version', rv.version)), '[]'::jsonb)
    into v_policy
    from (
      select distinct on (resource_id) resource_id, version
      from public.resource_versions
      where resource_id = any (v_def.resource_ids)
      order by resource_id, version desc
    ) rv;

  insert into public.submission_revisions (submission_id, number, reference, idempotency_key, "values", evidence, policy_versions, response)
    values (v_sub.id, v_number, v_reference, p_idempotency_key, coalesce(p_values, '{}'), coalesce(p_evidence, '[]'), v_policy, p_response);
  update public.submissions set draft = null, draft_saved_at = null where id = v_sub.id;

  perform public.apply_transition(
    p_assignment_id, v_to, v_me,
    case when v_def.completion_rule = 'self_reported' then 'Autodeclarado · referencia ' || v_reference else 'Referencia ' || v_reference end
  );
  return jsonb_build_object('reference', v_reference, 'number', v_number, 'replayed', false);
end;
$$;

create or replace function public.mark_not_applicable(p_assignment_id text, p_basis text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := public.current_person_id();
  v_a public.request_assignments;
  v_def public.request_definitions;
  v_to public.assignment_state;
begin
  select * into v_a from public.request_assignments where id = p_assignment_id for update;
  if v_a.id is null or v_a.person_id is distinct from v_me then raise exception 'No encontramos esta solicitud.'; end if;
  select * into v_def from public.request_definitions where id = v_a.request_id;
  if not v_def.allow_not_applicable then raise exception 'Esta solicitud no admite «No aplica».'; end if;
  if coalesce(trim(p_basis), '') = '' then raise exception 'Escribe brevemente por qué no aplica.'; end if;
  v_to := public.next_assignment_state(v_a.state, 'mark_not_applicable');
  if v_to is null then raise exception 'Ya no se puede marcar como «No aplica».'; end if;
  update public.request_assignments set basis = p_basis where id = p_assignment_id;
  perform public.apply_transition(p_assignment_id, v_to, v_me, p_basis);
end;
$$;

create or replace function public.confirm_profile_snapshot(p_assignment_id text, p_period_label text, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := public.current_person_id();
  v_a public.request_assignments;
  v_snap public.profile_snapshots;
  v_profile public.profiles;
begin
  select * into v_a from public.request_assignments where id = p_assignment_id;
  if v_a.id is null or v_a.person_id is distinct from v_me then raise exception 'No encontramos esta solicitud.'; end if;
  select * into v_snap from public.profile_snapshots where assignment_id = p_assignment_id;
  if v_snap.id is null then
    select * into v_profile from public.profiles where person_id = v_me;
    if v_profile.person_id is null then raise exception 'Primero guarda tu trayectoria.'; end if;
    insert into public.profile_snapshots (person_id, assignment_id, period_label, content)
      values (v_me, p_assignment_id, p_period_label, jsonb_build_object(
        'personId', v_me, 'bio', v_profile.bio, 'topics', to_jsonb(v_profile.topics),
        'education', v_profile.education, 'experiences', v_profile.experiences))
      returning * into v_snap;
  end if;
  if v_a.state in ('assigned', 'in_progress', 'changes_requested') then
    perform public.submit_revision(p_assignment_id, p_idempotency_key, jsonb_build_object('snapshot', jsonb_build_object('value', v_snap.id)), '[]'::jsonb, null);
  end if;
  return jsonb_build_object('id', v_snap.id);
end;
$$;

-- ------------------------------------------------------------------ staff RPCs

create or replace function public.review_submission(p_assignment_id text, p_decision text, p_message text, p_field_notes jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := public.current_person_id();
  v_a public.request_assignments;
  v_rev public.submission_revisions;
  v_to public.assignment_state;
begin
  if not public.is_staff() then raise exception 'Solo el equipo puede revisar.'; end if;
  if p_decision not in ('approved', 'changes_requested') then raise exception 'Decisión no válida.'; end if;
  if p_decision = 'changes_requested' and coalesce(trim(p_message), '') = '' then raise exception 'Explica qué cambio necesitas.'; end if;
  select * into v_a from public.request_assignments where id = p_assignment_id for update;
  if v_a.id is null then raise exception 'No encontramos esta solicitud.'; end if;
  if v_a.person_id = v_me and not public.config_flag('allow_self_review') then
    raise exception 'No puedes revisar tu propio envío.';
  end if;
  select r.* into v_rev from public.submission_revisions r join public.submissions s on s.id = r.submission_id
    where s.assignment_id = p_assignment_id order by r.number desc limit 1;
  if v_rev.id is null then raise exception 'No hay un envío para revisar.'; end if;

  if v_a.state in ('submitted', 'resubmitted') then
    perform public.apply_transition(p_assignment_id, 'in_review', v_me, null);
    v_a.state := 'in_review';
  end if;
  v_to := public.next_assignment_state(v_a.state, case p_decision when 'approved' then 'approve' else 'request_changes' end);
  if v_to is null then raise exception 'Esta solicitud no está esperando revisión.'; end if;

  insert into public.review_decisions (revision_id, reviewer_id, decision, message, field_notes)
    values (v_rev.id, v_me, p_decision, coalesce(p_message, ''), coalesce(p_field_notes, '{}'));
  perform public.apply_transition(p_assignment_id, v_to, v_me, nullif(p_message, ''));
end;
$$;

create or replace function public.staff_transition(p_assignment_id text, p_event text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.request_assignments;
  v_to public.assignment_state;
begin
  if not public.is_staff() then raise exception 'Solo el equipo puede hacer esto.'; end if;
  if p_event not in ('waive', 'cancel') then raise exception 'Acción no válida.'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Indica el motivo.'; end if;
  select * into v_a from public.request_assignments where id = p_assignment_id for update;
  if v_a.id is null then raise exception 'No encontramos esta solicitud.'; end if;
  v_to := public.next_assignment_state(v_a.state, p_event);
  if v_to is null then raise exception 'No se puede hacer esto en el estado actual.'; end if;
  if p_event = 'waive' then update public.request_assignments set basis = p_note where id = p_assignment_id; end if;
  perform public.apply_transition(p_assignment_id, v_to, public.current_person_id(), p_note);
end;
$$;

create or replace function public.create_request(p_def jsonb, p_assignees text[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text;
begin
  if not public.is_staff() then raise exception 'Solo el equipo puede crear solicitudes.'; end if;
  if coalesce(trim(p_def ->> 'title'), '') = '' then raise exception 'Ponle un título a la solicitud.'; end if;
  if coalesce(cardinality(p_assignees), 0) = 0 then raise exception 'Elige al menos una persona. Las asignaciones son explícitas.'; end if;
  insert into public.request_definitions (
    title, kind, description, benefit_id, response_required, attendance_required, completion_rule,
    allow_not_applicable, resource_ids, owner, audience_note, default_due_at, external_url
  ) values (
    p_def ->> 'title', p_def ->> 'kind', coalesce(p_def ->> 'description', ''), nullif(p_def ->> 'benefitId', ''),
    coalesce((p_def ->> 'responseRequired')::boolean, true), coalesce((p_def ->> 'attendanceRequired')::boolean, false),
    p_def ->> 'completionRule', coalesce((p_def ->> 'allowNotApplicable')::boolean, false),
    coalesce(array(select jsonb_array_elements_text(p_def -> 'resourceIds')), '{}'),
    coalesce(p_def ->> 'owner', ''), coalesce(p_def ->> 'audienceNote', ''),
    (p_def ->> 'defaultDueAt')::timestamptz, nullif(p_def ->> 'externalUrl', '')
  ) returning id into v_id;
  insert into public.request_assignments (request_id, person_id, due_at, time_zone)
    select v_id, p.id, (p_def ->> 'defaultDueAt')::timestamptz, p.time_zone
    from public.people p where p.id = any (p_assignees);
  return v_id;
end;
$$;

create or replace function public.publish_resource(p_resource_id text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.resource_drafts;
  v_version int;
begin
  if not public.is_staff() then raise exception 'Solo el equipo puede publicar.'; end if;
  select * into v_d from public.resource_drafts where resource_id = p_resource_id for update;
  if v_d.resource_id is null then raise exception 'No hay un borrador para publicar.'; end if;
  if coalesce(trim(v_d.change_note), '') = '' then raise exception 'Escribe una nota de cambio para esta versión.'; end if;
  if coalesce(trim(v_d.owner), '') = '' then raise exception 'Asigna una persona o equipo responsable.'; end if;
  if v_d.review_by is null then raise exception 'Indica una fecha de revisión.'; end if;
  if coalesce(cardinality(v_d.audiences), 0) = 0 then raise exception 'Elige al menos una audiencia.'; end if;
  select coalesce(max(version), 0) + 1 into v_version from public.resource_versions where resource_id = p_resource_id;
  insert into public.resource_versions (resource_id, version, title, summary, body, owner, audiences, topics, review_by, external_url, change_note)
    values (p_resource_id, v_version, v_d.title, v_d.summary, v_d.body, v_d.owner, v_d.audiences, v_d.topics, v_d.review_by, nullif(v_d.external_url, ''), v_d.change_note);
  delete from public.resource_drafts where resource_id = p_resource_id;
  return v_version;
end;
$$;

-- ------------------------------------------------------------------ account linking (admin only)

-- Run from the SQL editor (as postgres). Not callable by app users.
create or replace function public.admin_link_user(p_email text, p_person_id text, p_staff boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not exists (select 1 from public.people where id = p_person_id) then
    raise exception 'No existe la persona %', p_person_id;
  end if;
  select id into v_user from auth.users where lower(email) = lower(p_email);
  if v_user is null then
    insert into public.pending_links (email, person_id, grant_staff) values (lower(p_email), p_person_id, p_staff)
      on conflict (email) do update set person_id = excluded.person_id, grant_staff = excluded.grant_staff;
    return 'pending: se vinculará cuando esa cuenta se registre';
  end if;
  update public.people set auth_user_id = null where auth_user_id = v_user and id <> p_person_id;
  update public.people set auth_user_id = v_user where id = p_person_id;
  if p_staff then
    insert into public.role_assignments (person_id, role) values (p_person_id, 'staff') on conflict do nothing;
  end if;
  return 'linked';
end;
$$;

create or replace function public.link_pending_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.pending_links;
begin
  select * into v_link from public.pending_links where email = lower(new.email);
  if v_link.email is not null then
    update public.people set auth_user_id = new.id where id = v_link.person_id and auth_user_id is null;
    if v_link.grant_staff then
      insert into public.role_assignments (person_id, role) values (v_link.person_id, 'staff') on conflict do nothing;
    end if;
    delete from public.pending_links where email = v_link.email;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created_link after insert on auth.users
  for each row execute function public.link_pending_user();

-- ------------------------------------------------------------------ function privileges
-- Supabase grants EXECUTE on new public functions to anon/authenticated by default; lock down internals.

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.current_person_id() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.save_draft(text, jsonb, jsonb) to authenticated;
grant execute on function public.submit_revision(text, text, jsonb, jsonb, text) to authenticated;
grant execute on function public.mark_not_applicable(text, text) to authenticated;
grant execute on function public.confirm_profile_snapshot(text, text, text) to authenticated;
grant execute on function public.review_submission(text, text, text, jsonb) to authenticated;
grant execute on function public.staff_transition(text, text, text) to authenticated;
grant execute on function public.create_request(jsonb, text[]) to authenticated;
grant execute on function public.publish_resource(text) to authenticated;

-- Signed-out visitors get nothing from this schema (RLS would return no rows anyway; this denies outright).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon, public;

-- ------------------------------------------------------------------ evidence storage (private)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Path convention: {person_id}/{assignment_id}/{uuid}.{ext}
create policy evidence_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidence'
    and (storage.foldername(name))[1] = (select public.current_person_id())
    and exists (
      select 1 from public.request_assignments a
      where a.id = (storage.foldername(name))[2] and a.person_id = (select public.current_person_id())
    )
  );

create policy evidence_owner_or_staff_read on storage.objects for select to authenticated
  using (
    bucket_id = 'evidence'
    and ((storage.foldername(name))[1] = (select public.current_person_id()) or (select public.is_staff()))
  );
-- No update/delete policies: originals are immutable once uploaded.
