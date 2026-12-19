// Connected mode: reads what the signed-in person may see (Row Level Security decides) and maps rows to
// the same AppState the UI already renders. Community, meetings, CV proposals and availability stay
// synthetic in both modes; they are merged in from the current state and never sent to the server.

import { requireSupabase } from '../lib/supabase';
import type { Database } from '../lib/database.types';
import * as fx from './fixtures';
import type { AppState } from './repository';
import type {
  AcademicEnrollment,
  AssignmentState,
  BenefitDefinition,
  EvidenceRef,
  Experience,
  FieldValue,
  Person,
  Profile,
  ProfileSnapshot,
  RequestAssignment,
  RequestDefinition,
  Resource,
  ReviewDecision,
  Submission,
  SubmissionRevision,
} from '../domain/types';
import type { CurrencyCode } from '../domain/money';

type Row<N extends keyof Database['public']['Tables']> = Database['public']['Tables'][N]['Row'];

export type ServerSlices = Pick<
  AppState,
  | 'people'
  | 'memberships'
  | 'graduationYears'
  | 'profiles'
  | 'profileSnapshots'
  | 'resources'
  | 'benefitDefinitions'
  | 'awards'
  | 'disbursements'
  | 'coverageNotes'
  | 'requestDefinitions'
  | 'assignments'
  | 'submissions'
  | 'therapists'
  | 'therapistAssignments'
>;

const ms = (iso: string) => Date.parse(iso);
const opt = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

async function all<N extends keyof Database['public']['Tables']>(table: N): Promise<Row<N>[]> {
  const { data, error } = await requireSupabase().from(table).select('*');
  if (error) throw error;
  return (data ?? []) as unknown as Row<N>[];
}

export async function fetchServerSlices(): Promise<ServerSlices> {
  const [
    people,
    memberships,
    profiles,
    snapshots,
    resources,
    versions,
    drafts,
    benefits,
    awards,
    disbursements,
    coverage,
    definitions,
    assignments,
    transitions,
    submissions,
    revisions,
    reviews,
  ] = await Promise.all([
    all('people'),
    all('memberships'),
    all('profiles'),
    all('profile_snapshots'),
    all('resources'),
    all('resource_versions'),
    all('resource_drafts'),
    all('benefit_definitions'),
    all('awards'),
    all('disbursements'),
    all('coverage_notes'),
    all('request_definitions'),
    all('request_assignments'),
    all('assignment_transitions'),
    all('submissions'),
    all('submission_revisions'),
    all('review_decisions'),
  ]);
  // Wellbeing scope (RLS): members get only their own therapist; people without the role get nothing.
  const [therapistRows, therapistAssignmentRows] = await Promise.all([all('therapists'), all('therapist_assignments')]);

  const graduationYears: Record<string, number> = {};
  for (const p of people) if (p.graduation_year) graduationYears[p.id] = p.graduation_year;

  const reviewsByRevision = new Map<string, ReviewDecision[]>();
  for (const r of [...reviews].sort((a, b) => ms(a.at) - ms(b.at))) {
    const list = reviewsByRevision.get(r.revision_id) ?? [];
    list.push({
      id: r.id,
      reviewerId: r.reviewer_id,
      decision: r.decision as ReviewDecision['decision'],
      message: r.message,
      fieldNotes: r.field_notes as Record<string, string>,
      at: ms(r.at),
    });
    reviewsByRevision.set(r.revision_id, list);
  }

  const revisionsBySubmission = new Map<string, SubmissionRevision[]>();
  for (const r of [...revisions].sort((a, b) => a.number - b.number)) {
    const list = revisionsBySubmission.get(r.submission_id) ?? [];
    list.push({
      number: r.number,
      reference: r.reference,
      submittedAt: ms(r.submitted_at),
      idempotencyKey: r.idempotency_key,
      values: r.values as unknown as Record<string, FieldValue>,
      evidence: r.evidence as unknown as EvidenceRef[],
      policyVersions: r.policy_versions as unknown as SubmissionRevision['policyVersions'],
      response: opt(r.response) as SubmissionRevision['response'],
      reviews: reviewsByRevision.get(r.id) ?? [],
    });
    revisionsBySubmission.set(r.submission_id, list);
  }

  const historyByAssignment = new Map<string, RequestAssignment['history']>();
  for (const t of [...transitions].sort((a, b) => a.id - b.id)) {
    const list = historyByAssignment.get(t.assignment_id) ?? [];
    list.push({ at: ms(t.at), from: t.from_state as AssignmentState, to: t.to_state as AssignmentState, actor: t.actor_id ?? '', note: opt(t.note) });
    historyByAssignment.set(t.assignment_id, list);
  }

  const draftsByResource = new Map(drafts.map((d) => [d.resource_id, d]));

  const therapists = therapistRows.map((t) => ({ id: t.id, name: t.name, bookingUrl: t.booking_url, active: t.active }));
  const therapistAssignments = therapistAssignmentRows.map((a) => ({ personId: a.person_id, therapistId: a.therapist_id, assignedAt: ms(a.assigned_at) }));
  return {
    therapists,
    therapistAssignments,
    people: people.map(
      (p): Person => ({
        id: p.id,
        preferredName: p.preferred_name,
        fullName: p.full_name,
        pronouns: opt(p.pronouns),
        timeZone: p.time_zone,
        locale: p.locale as Person['locale'],
        lifecycle: p.lifecycle as Person['lifecycle'],
        currentCity: p.current_city,
        avatarColor: p.avatar_color as Person['avatarColor'],
      }),
    ),
    memberships: memberships.map((m) => ({
      id: m.id,
      personId: m.person_id,
      program: 'Comunidad Cometa' as const,
      cohort: m.cohort,
      basis: m.basis as AppState['memberships'][number]['basis'],
      startsOn: m.starts_on,
      status: m.status as AppState['memberships'][number]['status'],
    })),
    graduationYears,
    profiles: profiles.map(
      (p): Profile => ({
        personId: p.person_id,
        bio: p.bio,
        topics: p.topics,
        education: p.education as unknown as AcademicEnrollment[],
        experiences: p.experiences as unknown as Experience[],
        peerVisible: p.peer_visible as unknown as Profile['peerVisible'],
        updatedAt: ms(p.updated_at),
      }),
    ),
    profileSnapshots: snapshots
      .map(
        (s): ProfileSnapshot => ({
          id: s.id,
          personId: s.person_id,
          assignmentId: s.assignment_id,
          periodLabel: s.period_label,
          confirmedAt: ms(s.confirmed_at),
          content: s.content as unknown as ProfileSnapshot['content'],
        }),
      )
      .sort((a, b) => b.confirmedAt - a.confirmedAt),
    resources: resources.map((r): Resource => {
      const d = draftsByResource.get(r.id);
      return {
        id: r.id,
        kind: r.kind as Resource['kind'],
        restricted: r.restricted || undefined,
        archived: r.archived,
        versions: versions
          .filter((v) => v.resource_id === r.id)
          .sort((a, b) => a.version - b.version)
          .map((v) => ({
            version: v.version,
            title: v.title,
            summary: v.summary,
            body: v.body,
            owner: v.owner,
            audiences: v.audiences,
            topics: v.topics,
            reviewBy: v.review_by,
            externalUrl: opt(v.external_url),
            publishedAt: ms(v.published_at),
            changeNote: v.change_note,
          })),
        draft: d
          ? {
              title: d.title,
              summary: d.summary,
              body: d.body,
              owner: d.owner,
              audiences: d.audiences,
              topics: d.topics,
              reviewBy: d.review_by ?? '',
              externalUrl: opt(d.external_url),
              changeNote: d.change_note,
              basedOnVersion: d.based_on_version,
              updatedAt: ms(d.updated_at),
            }
          : undefined,
      };
    }),
    benefitDefinitions: benefits.map(
      (b): BenefitDefinition => ({
        id: b.id,
        code: b.code,
        label: b.label,
        purpose: b.purpose,
        fundingMode: b.funding_mode as BenefitDefinition['fundingMode'],
        period: b.period as BenefitDefinition['period'],
        evidence: b.evidence as unknown as BenefitDefinition['evidence'],
        fields: b.fields as unknown as BenefitDefinition['fields'],
        policyResourceId: opt(b.policy_resource_id),
        createdAt: ms(b.created_at),
        createdBy: b.created_by ?? '',
      }),
    ),
    awards: awards.map((a) => ({
      id: a.id,
      personId: a.person_id,
      benefitId: a.benefit_id,
      amount: { amountMinor: a.amount_minor, currency: a.currency as CurrencyCode },
      periodLabel: a.period_label,
      fundingSource: 'cometa' as const,
      approvalNote: a.approval_note,
    })),
    disbursements: disbursements.map((d) => ({
      id: d.id,
      awardId: d.award_id,
      amount: { amountMinor: d.amount_minor, currency: d.currency as CurrencyCode },
      state: d.state as 'scheduled' | 'recorded',
      date: d.date,
      note: d.note,
    })),
    coverageNotes: coverage.map((c) => ({ id: c.id, personId: c.person_id, benefitId: c.benefit_id, reason: c.reason, effectiveFrom: c.effective_from })),
    requestDefinitions: definitions.map(
      (d): RequestDefinition => ({
        id: d.id,
        title: d.title,
        kind: d.kind as RequestDefinition['kind'],
        description: d.description,
        benefitId: opt(d.benefit_id),
        responseRequired: d.response_required,
        attendanceRequired: d.attendance_required,
        completionRule: d.completion_rule as RequestDefinition['completionRule'],
        allowNotApplicable: d.allow_not_applicable,
        resourceIds: d.resource_ids,
        owner: d.owner,
        audienceNote: d.audience_note,
        opensAt: ms(d.opens_at),
        defaultDueAt: ms(d.default_due_at),
        externalUrl: opt(d.external_url),
        capacity: d.capacity_seats !== null ? { seats: d.capacity_seats, taken: d.capacity_taken ?? 0 } : undefined,
      }),
    ),
    assignments: assignments.map(
      (a): RequestAssignment => ({
        id: a.id,
        requestId: a.request_id,
        personId: a.person_id,
        state: a.state as AssignmentState,
        dueAt: ms(a.due_at),
        timeZone: a.time_zone,
        basis: opt(a.basis),
        history: historyByAssignment.get(a.id) ?? [],
      }),
    ),
    submissions: submissions.map((s): Submission => {
      const draft = s.draft as { values: Record<string, FieldValue>; evidence: EvidenceRef[] } | null;
      return {
        id: s.id,
        assignmentId: s.assignment_id,
        ownerId: s.owner_id,
        draft: draft && s.draft_saved_at ? { values: draft.values ?? {}, evidence: draft.evidence ?? [], savedAt: ms(s.draft_saved_at) } : undefined,
        revisions: revisionsBySubmission.get(s.id) ?? [],
      };
    }),
  };
}

/**
 * Server data replaces the server-backed slices; synthetic slices (community, meetings, CV simulation,
 * reminder previews) are kept from the current state.
 */
export function mergeServerSlices(current: AppState, server: ServerSlices, me: string): AppState {
  const people = [...server.people];
  // Members can only read their own person row and staff. The community directory stays synthetic,
  // so fill it from the fixtures (all fictional people).
  for (const p of fx.people) if (!people.some((x) => x.id === p.id)) people.push(structuredClone(p));
  const graduationYears = { ...fx.graduationYears, ...server.graduationYears };
  const profiles = [...server.profiles];
  if (!profiles.some((p) => p.personId === me)) {
    profiles.push({ personId: me, bio: '', topics: [], education: [], experiences: [], peerVisible: { bio: true, experiences: true, education: true }, updatedAt: Date.now() });
  }
  return { ...current, ...server, people, graduationYears, profiles };
}

/** Lookups for the signed-in account. */
export async function whoAmI(): Promise<{ personId: string | null; isStaff: boolean }> {
  const sb = requireSupabase();
  const [{ data: personId, error: e1 }, { data: isStaff, error: e2 }] = await Promise.all([sb.rpc('current_person_id'), sb.rpc('is_staff')]);
  if (e1) throw e1;
  if (e2) throw e2;
  return { personId: (personId as string | null) ?? null, isStaff: Boolean(isStaff) };
}
