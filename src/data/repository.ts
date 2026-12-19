// Small typed mock repository. In-memory, synchronous core with async wrappers that simulate latency.
// It is NOT an authorization boundary: the demo role switch only changes the view.

import * as fx from './fixtures';
import { isResolved, nextState, NO_DEADLINE, stateAfterSubmit, type RequestEvent } from '../domain/requests';
import { parseMajorToMinor, isCurrencyCode, type Money } from '../domain/money';
import type {
  AcademicEnrollment,
  AvailabilityProfile,
  BenefitAward,
  BenefitDefinition,
  CoverageNote,
  Disbursement,
  EvidenceRef,
  Experience,
  FieldValue,
  MeetingRequest,
  MentorCall,
  MentorPair,
  MentorSignup,
  Membership,
  Person,
  PersonId,
  Profile,
  ProfileSnapshot,
  ProposedProfileChange,
  RequestAssignment,
  RequestDefinition,
  Resource,
  ResourceDraft,
  ResourceVersion,
  Therapist,
  TherapistAssignment,
  Opportunity,
  OpportunitySignup,
  ReviewDecision,
  Submission,
  SubmissionRevision,
} from '../domain/types';
import type { Interval } from '../domain/meetings';
import { now as clockNow } from './clock';

export interface AppState {
  schema: 3;
  people: Person[];
  memberships: Membership[];
  graduationYears: Record<string, number>;
  profiles: Profile[];
  profileSnapshots: ProfileSnapshot[];
  cvProposals: ProposedProfileChange[];
  cvReviewStarted: boolean;
  resources: Resource[];
  benefitDefinitions: BenefitDefinition[];
  awards: BenefitAward[];
  disbursements: Disbursement[];
  coverageNotes: CoverageNote[];
  requestDefinitions: RequestDefinition[];
  assignments: RequestAssignment[];
  submissions: Submission[];
  mentorCalls: MentorCall[];
  mentorSignups: MentorSignup[];
  mentorPairs: MentorPair[];
  meetingRequests: MeetingRequest[];
  availability: AvailabilityProfile[];
  therapists: Therapist[];
  opportunities: Opportunity[];
  opportunitySignups: OpportunitySignup[];
  therapistAssignments: TherapistAssignment[];
  referenceCounter: number;
  /** In-app reminder previews. Nothing is ever sent. */
  reminderPreviews: { id: string; assignmentId: string; text: string; at: number }[];
}

export function initialState(now = clockNow()): AppState {
  return structuredClone({
    schema: 3 as const,
    people: fx.people,
    memberships: fx.memberships,
    graduationYears: fx.graduationYears,
    profiles: fx.profiles,
    profileSnapshots: fx.profileSnapshots,
    cvProposals: fx.cvProposals,
    cvReviewStarted: false,
    resources: fx.resources,
    benefitDefinitions: fx.benefitDefinitions,
    awards: fx.awards,
    disbursements: fx.disbursements,
    coverageNotes: fx.coverageNotes,
    requestDefinitions: fx.requestDefinitions,
    assignments: fx.assignments,
    submissions: fx.submissions,
    mentorCalls: fx.mentorCalls,
    mentorSignups: fx.mentorSignups,
    mentorPairs: fx.mentorPairs,
    meetingRequests: fx.meetingRequests,
    availability: fx.buildAvailability(now),
    therapists: fx.therapists,
    opportunities: fx.opportunities,
    opportunitySignups: fx.opportunitySignups,
    therapistAssignments: fx.therapistAssignments,
    referenceCounter: 1100,
    reminderPreviews: [],
  });
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error });

let idCounter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

// ---------------------------------------------------------------- core (pure-ish, operates on a draft state)

export class Repository {
  private state: AppState;
  private listeners = new Set<() => void>();
  constructor(
    initial: AppState,
    private readonly clock: () => number = clockNow,
  ) {
    this.state = initial;
  }

  getState = (): AppState => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  replace(next: AppState) {
    this.state = next;
    this.emit();
  }
  private commit(mutator: (s: AppState) => void) {
    const next = structuredClone(this.state);
    mutator(next);
    this.state = next;
    this.emit();
  }
  private emit() {
    this.listeners.forEach((l) => l());
  }

  // ---------------- lookups
  person = (id: PersonId) => this.state.people.find((p) => p.id === id);
  definition = (id: string) => this.state.requestDefinitions.find((d) => d.id === id);
  assignment = (id: string) => this.state.assignments.find((a) => a.id === id);
  submissionFor = (assignmentId: string) => this.state.submissions.find((s) => s.assignmentId === assignmentId);
  resource = (id: string) => this.state.resources.find((r) => r.id === id);

  // ---------------- requests & submissions

  private transition(s: AppState, assignmentId: string, event: RequestEvent, actor: PersonId, note?: string, forcedTo?: RequestAssignment['state']): Result<RequestAssignment> {
    const a = s.assignments.find((x) => x.id === assignmentId);
    if (!a) return fail('No encontramos esta solicitud.');
    const r = nextState(a.state, event);
    if (!r.ok) return r;
    const to = forcedTo ?? r.to;
    a.history.push({ at: this.clock(), from: a.state, to, actor, note });
    a.state = to;
    return ok(a);
  }

  saveDraft(assignmentId: string, values: Record<string, FieldValue>, evidence: EvidenceRef[], actor: PersonId): Result<Submission> {
    const a = this.assignment(assignmentId);
    if (!a) return fail('No encontramos esta solicitud.');
    if (!['assigned', 'in_progress', 'changes_requested'].includes(a.state)) return fail('Esta solicitud ya no acepta cambios.');
    let out!: Submission;
    this.commit((s) => {
      let sub = s.submissions.find((x) => x.assignmentId === assignmentId);
      if (!sub) {
        sub = { id: newId('s'), assignmentId, ownerId: actor, revisions: [] };
        s.submissions.push(sub);
      }
      sub.draft = { values: structuredClone(values), evidence: structuredClone(evidence), savedAt: this.clock() };
      const asg = s.assignments.find((x) => x.id === assignmentId)!;
      if (asg.state === 'assigned') this.transition(s, assignmentId, 'start', actor);
      out = sub;
    });
    return ok(out);
  }

  /**
   * Submits a revision. Idempotent per key: retrying with the same key returns the original revision
   * and does not add history. A new key while already awaiting review is rejected (prevents double submission).
   */
  submit(input: {
    assignmentId: string;
    idempotencyKey: string;
    actor: PersonId;
    values: Record<string, FieldValue>;
    evidence: EvidenceRef[];
    response?: 'yes' | 'no';
  }): Result<{ revision: SubmissionRevision; replayed: boolean }> {
    const a = this.assignment(input.assignmentId);
    const def = a && this.definition(a.requestId);
    if (!a || !def) return fail('No encontramos esta solicitud.');
    const existing = this.submissionFor(a.id)?.revisions.find((r) => r.idempotencyKey === input.idempotencyKey);
    if (existing) return ok({ revision: existing, replayed: true });

    const validation = validateSubmission(this.state, def, input.values, input.evidence, input.response);
    if (!validation.ok) return validation;

    const target = stateAfterSubmit(a.state, def);
    if (!target.ok) return fail('Ya enviaste esta solicitud. Revisa su estado antes de enviar otra vez.');

    let revision!: SubmissionRevision;
    this.commit((s) => {
      let sub = s.submissions.find((x) => x.assignmentId === a.id);
      if (!sub) {
        sub = { id: newId('s'), assignmentId: a.id, ownerId: input.actor, revisions: [] };
        s.submissions.push(sub);
      }
      s.referenceCounter += 1;
      revision = {
        number: sub.revisions.length + 1,
        reference: `CMT-2026-${String(s.referenceCounter).padStart(4, '0')}`,
        submittedAt: this.clock(),
        idempotencyKey: input.idempotencyKey,
        values: structuredClone(input.values),
        evidence: structuredClone(input.evidence),
        policyVersions: def.resourceIds
          .map((rid) => s.resources.find((r) => r.id === rid))
          .filter((r): r is Resource => !!r && r.versions.length > 0)
          .map((r) => ({ resourceId: r.id, version: r.versions[r.versions.length - 1].version })),
        response: input.response,
        reviews: [],
      };
      sub.revisions.push(revision); // earlier revisions are never modified or removed
      sub.draft = undefined;
      const fromState = s.assignments.find((x) => x.id === a.id)!.state;
      this.transition(s, a.id, 'submit', input.actor, `Referencia ${revision.reference}`, target.to);
      if (def.completionRule === 'self_reported' && fromState !== 'changes_requested') {
        // Self-reported: completion is recorded as such, never as staff-verified.
        const asg = s.assignments.find((x) => x.id === a.id)!;
        asg.history[asg.history.length - 1].note = `Autodeclarado · referencia ${revision.reference}`;
      }
    });
    return ok({ revision, replayed: false });
  }

  memberTransition(assignmentId: string, event: 'mark_not_applicable', actor: PersonId, basis: string): Result<RequestAssignment> {
    const def = this.definition(this.assignment(assignmentId)?.requestId ?? '');
    if (event === 'mark_not_applicable' && !def?.allowNotApplicable) return fail('Esta solicitud no admite «No aplica».');
    if (!basis.trim()) return fail('Escribe brevemente por qué no aplica.');
    let out!: Result<RequestAssignment>;
    this.commit((s) => {
      out = this.transition(s, assignmentId, event, actor, basis);
      if (out.ok) s.assignments.find((x) => x.id === assignmentId)!.basis = basis;
    });
    return out;
  }

  staffTransition(assignmentId: string, event: Exclude<RequestEvent, 'submit' | 'start'>, actor: PersonId, note = ''): Result<RequestAssignment> {
    if ((event === 'waive' || event === 'cancel') && !note.trim()) return fail('Indica el motivo.');
    let out!: Result<RequestAssignment>;
    this.commit((s) => {
      out = this.transition(s, assignmentId, event, actor, note || undefined);
      if (out.ok && (event === 'waive' || event === 'mark_not_applicable')) s.assignments.find((x) => x.id === assignmentId)!.basis = note;
    });
    return out;
  }

  review(assignmentId: string, decision: ReviewDecision['decision'], reviewerId: PersonId, message: string, fieldNotes: Record<string, string>): Result<ReviewDecision> {
    const a = this.assignment(assignmentId);
    const sub = this.submissionFor(assignmentId);
    if (!a || !sub || sub.revisions.length === 0) return fail('No hay un envío para revisar.');
    if (decision === 'changes_requested' && !message.trim()) return fail('Explica qué cambio necesitas.');
    const event: RequestEvent = decision === 'approved' ? 'approve' : 'request_changes';
    const check = nextState(a.state, event);
    if (!check.ok) return check;
    const rd: ReviewDecision = { id: newId('rv'), reviewerId, decision, message, fieldNotes, at: this.clock() };
    this.commit((s) => {
      const sb = s.submissions.find((x) => x.assignmentId === assignmentId)!;
      sb.revisions[sb.revisions.length - 1].reviews.push(rd);
      this.transition(s, assignmentId, event, reviewerId, message || undefined);
    });
    return ok(rd);
  }

  beginReview(assignmentId: string, reviewerId: PersonId): Result<RequestAssignment> {
    const a = this.assignment(assignmentId);
    if (a?.state === 'in_review') return ok(a);
    return this.staffTransition(assignmentId, 'begin_review', reviewerId);
  }

  previewReminder(assignmentId: string): Result<string> {
    const a = this.assignment(assignmentId);
    const def = a && this.definition(a.requestId);
    if (!a || !def) return fail('No encontramos la solicitud.');
    const person = this.person(a.personId);
    // Check current response state before composing a reminder.
    if (!['assigned', 'in_progress', 'changes_requested'].includes(a.state))
      return fail('No hace falta recordatorio: esta persona ya respondió o la solicitud está resuelta.');
    const text = `Hola ${person?.preferredName ?? ''}: te recordamos «${def.title}». Vista previa — no se envía nada.`;
    this.commit((s) => s.reminderPreviews.unshift({ id: newId('rem'), assignmentId, text, at: this.clock() }));
    return ok(text);
  }

  createRequest(input: Omit<RequestDefinition, 'id' | 'opensAt'>, assignees: PersonId[]): Result<RequestDefinition> {
    if (!input.title.trim()) return fail('Ponle un título a la solicitud.');
    if (assignees.length === 0) return fail('Elige al menos una persona. Las asignaciones son explícitas.');
    const def: RequestDefinition = { ...input, id: newId('req'), opensAt: this.clock() };
    this.commit((s) => {
      s.requestDefinitions.push(def);
      for (const pid of assignees) {
        const p = s.people.find((x) => x.id === pid);
        s.assignments.push({ id: newId('a'), requestId: def.id, personId: pid, state: 'assigned', dueAt: def.defaultDueAt, timeZone: p?.timeZone ?? 'America/Lima', history: [] });
      }
    });
    return ok(def);
  }

  /** Member starts a new submission on an on-demand request (e.g. a book receipt). No deadline. */
  startOnDemand(requestId: string, personId: PersonId): Result<RequestAssignment> {
    const def = this.definition(requestId);
    if (!def?.onDemand) return fail('Esta solicitud no se inicia a pedido.');
    const p = this.state.people.find((x) => x.id === personId);
    const a: RequestAssignment = { id: newId('a'), requestId, personId, state: 'assigned', dueAt: NO_DEADLINE, timeZone: p?.timeZone ?? 'America/Lima', history: [], onDemand: true };
    this.commit((s) => {
      s.assignments.push(a);
    });
    return ok(a);
  }

  /** Staff edit a request: default deadline, open assignments' deadlines and who is assigned. History is kept. */
  updateRequest(requestId: string, patch: { title?: string; description?: string; defaultDueAt?: number }, assignees?: PersonId[]): Result<RequestDefinition> {
    const def = this.definition(requestId);
    if (!def) return fail('No encontramos la solicitud.');
    if (patch.title !== undefined && !patch.title.trim()) return fail('Ponle un título a la solicitud.');
    let out!: RequestDefinition;
    this.commit((s) => {
      const d = s.requestDefinitions.find((x) => x.id === requestId)!;
      Object.assign(d, patch);
      if (patch.defaultDueAt !== undefined)
        for (const a of s.assignments) if (a.requestId === requestId && !a.onDemand && !isResolved(a.state)) a.dueAt = patch.defaultDueAt;
      if (assignees && !d.onDemand) {
        for (const pid of assignees)
          if (!s.assignments.some((a) => a.requestId === requestId && a.personId === pid)) {
            const p = s.people.find((x) => x.id === pid);
            s.assignments.push({ id: newId('a'), requestId, personId: pid, state: 'assigned', dueAt: d.defaultDueAt, timeZone: p?.timeZone ?? 'America/Lima', history: [] });
          }
      }
      out = d;
    });
    return ok(out);
  }

  attachResource(requestId: string, resourceId: string): Result<RequestDefinition> {
    const def = this.definition(requestId);
    const res = this.resource(resourceId);
    if (!def || !res) return fail('No encontramos la solicitud o el recurso.');
    if (res.versions.length === 0) return fail('Publica el recurso antes de vincularlo.');
    if (def.resourceIds.includes(resourceId)) return ok(def);
    let out!: RequestDefinition;
    this.commit((s) => {
      const d = s.requestDefinitions.find((x) => x.id === requestId)!;
      d.resourceIds.push(resourceId);
      out = d;
    });
    return ok(out);
  }

  detachResource(requestId: string, resourceId: string) {
    this.commit((s) => {
      const d = s.requestDefinitions.find((x) => x.id === requestId);
      if (d) d.resourceIds = d.resourceIds.filter((r) => r !== resourceId);
    });
  }

  // ---------------- benefits

  createBenefit(input: Omit<BenefitDefinition, 'id' | 'createdAt'>): Result<BenefitDefinition> {
    if (!input.label.trim() || !input.code.trim()) return fail('Completa el nombre y el código.');
    if (this.state.benefitDefinitions.some((b) => b.code.toUpperCase() === input.code.toUpperCase())) return fail('Ese código ya existe.');
    if (input.fundingMode !== 'allowance_no_evidence' && input.evidence.length === 0)
      return fail('Este modo de financiamiento necesita al menos un tipo de evidencia.');
    const def: BenefitDefinition = { ...input, code: input.code.toUpperCase(), id: newId('b'), createdAt: this.clock() };
    this.commit((s) => s.benefitDefinitions.push(def));
    return ok(def);
  }

  createAward(personId: PersonId, benefitId: string, amount: Money, periodLabel: string, note: string): Result<BenefitAward> {
    if (amount.amountMinor <= 0) return fail('El monto debe ser mayor que cero.');
    if (!periodLabel.trim()) return fail('Indica el periodo.');
    const aw: BenefitAward = { id: newId('aw'), personId, benefitId, amount, periodLabel, fundingSource: 'cometa', approvalNote: note || 'Asignación explícita (sintética).' };
    this.commit((s) => s.awards.push(aw));
    return ok(aw);
  }

  recordDisbursement(awardId: string, amount: Money, date: string, note: string): Result<Disbursement> {
    const aw = this.state.awards.find((a) => a.id === awardId);
    if (!aw) return fail('No encontramos la asignación.');
    if (aw.amount.currency !== amount.currency) return fail('La moneda del pago debe coincidir con la asignación (no convertimos).');
    const d: Disbursement = { id: newId('d'), awardId, amount, state: 'recorded', date, note: note || 'Registrado manualmente (sintético).' };
    this.commit((s) => s.disbursements.push(d));
    return ok(d);
  }

  // ---------------- resources

  saveResourceDraft(resourceId: string | null, draft: Omit<ResourceDraft, 'updatedAt' | 'basedOnVersion'>): Result<Resource> {
    if (!draft.title.trim()) return fail('El recurso necesita un título.');
    if (!draft.owner.trim()) return fail('Asigna una persona o equipo responsable.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.reviewBy)) return fail('Indica una fecha de revisión.');
    if (draft.audiences.length === 0) return fail('Elige al menos una audiencia.');
    if (draft.externalUrl && !/^https?:\/\//.test(draft.externalUrl)) return fail('El enlace debe empezar con https://');
    let out!: Resource;
    this.commit((s) => {
      let r = resourceId ? s.resources.find((x) => x.id === resourceId) : undefined;
      if (!r) {
        r = { id: newId('r'), kind: 'guide', versions: [], archived: false };
        s.resources.push(r);
      }
      const base = r.versions.length ? r.versions[r.versions.length - 1].version : null;
      r.draft = { ...structuredClone(draft), basedOnVersion: base, updatedAt: this.clock() };
      out = r;
    });
    return ok(out);
  }

  publishResource(resourceId: string): Result<ResourceVersion> {
    const r = this.resource(resourceId);
    if (!r?.draft) return fail('No hay un borrador para publicar.');
    if (!r.draft.changeNote.trim()) return fail('Escribe una nota de cambio para esta versión.');
    let v!: ResourceVersion;
    this.commit((s) => {
      const res = s.resources.find((x) => x.id === resourceId)!;
      const { basedOnVersion: _b, updatedAt: _u, ...rest } = res.draft!;
      v = { ...rest, version: (res.versions.at(-1)?.version ?? 0) + 1, publishedAt: this.clock() };
      res.versions.push(v); // previous versions are kept
      res.draft = undefined;
    });
    return ok(v);
  }

  discardResourceDraft(resourceId: string) {
    this.commit((s) => {
      const r = s.resources.find((x) => x.id === resourceId);
      if (r) r.draft = undefined;
    });
  }

  // ---------------- profile

  updateProfile(personId: PersonId, patch: Partial<Pick<Profile, 'bio' | 'topics' | 'peerVisible'>>): Result<Profile> {
    let out!: Profile;
    this.commit((s) => {
      const p = s.profiles.find((x) => x.personId === personId)!;
      Object.assign(p, patch, { updatedAt: this.clock() });
      out = p;
    });
    return ok(out);
  }

  upsertExperience(personId: PersonId, exp: Experience): Result<Experience> {
    if (!exp.title.trim() || !exp.organization.trim()) return fail('Completa el título y la organización.');
    if (!/^\d{4}-\d{2}$/.test(exp.startMonth)) return fail('Indica el mes de inicio (no lo inventamos).');
    if (exp.endMonth && exp.endMonth < exp.startMonth) return fail('El fin no puede ser antes del inicio.');
    this.commit((s) => {
      const p = s.profiles.find((x) => x.personId === personId)!;
      const i = p.experiences.findIndex((e) => e.id === exp.id);
      if (i >= 0) p.experiences[i] = exp;
      else p.experiences.unshift(exp);
      p.updatedAt = this.clock();
    });
    return ok(exp);
  }

  upsertEducation(personId: PersonId, edu: AcademicEnrollment): Result<AcademicEnrollment> {
    if (!edu.institution.trim() || !edu.program.trim()) return fail('Completa la institución y el programa.');
    if (!Number.isInteger(edu.expectedGraduationYear) || edu.expectedGraduationYear < 1990 || edu.expectedGraduationYear > 2100) return fail('Indica el año de graduación.');
    this.commit((s) => {
      const p = s.profiles.find((x) => x.personId === personId)!;
      const i = p.education.findIndex((e) => e.id === edu.id);
      if (i >= 0) p.education[i] = edu;
      else p.education.unshift(edu);
      p.updatedAt = this.clock();
    });
    return ok(edu);
  }

  removeExperience(personId: PersonId, expId: string) {
    this.commit((s) => {
      const p = s.profiles.find((x) => x.personId === personId)!;
      p.experiences = p.experiences.filter((e) => e.id !== expId);
    });
  }

  startCvReview() {
    this.commit((s) => {
      s.cvReviewStarted = true;
    });
  }

  /** Accepting applies the proposed value; rejecting leaves the original untouched. */
  decideCvChange(personId: PersonId, changeId: string, decision: 'accepted' | 'rejected', edited?: Experience): Result<ProposedProfileChange> {
    const ch = this.state.cvProposals.find((c) => c.id === changeId);
    if (!ch) return fail('No encontramos el cambio propuesto.');
    if (ch.state !== 'pending') return fail('Este cambio ya fue decidido.');
    if (decision === 'accepted' && ch.kind === 'add-experience') {
      const exp = edited ?? (ch.proposed as Experience);
      if (!/^\d{4}-\d{2}$/.test(exp.startMonth)) return fail('Falta la fecha de inicio. Complétala antes de aceptar; no la inventamos.');
    }
    this.commit((s) => {
      const c = s.cvProposals.find((x) => x.id === changeId)!;
      c.state = decision;
      if (decision === 'rejected') return;
      const p = s.profiles.find((x) => x.personId === personId)!;
      if (c.kind === 'add-experience') p.experiences.unshift(structuredClone(edited ?? (c.proposed as Experience)));
      if (c.kind === 'update-experience' && c.targetExperienceId && c.field) {
        const e = p.experiences.find((x) => x.id === c.targetExperienceId);
        if (e) (e as unknown as Record<string, string>)[c.field] = c.proposed as string;
      }
      if (c.kind === 'update-bio') p.bio = c.proposed as string;
      p.updatedAt = this.clock();
    });
    return ok({ ...ch, state: decision });
  }

  confirmSnapshot(personId: PersonId, assignmentId: string, periodLabel: string, idempotencyKey: string): Result<ProfileSnapshot> {
    const pending = this.state.cvProposals.filter((c) => c.state === 'pending');
    if (this.state.cvReviewStarted && pending.length > 0) return fail(`Decide los ${pending.length} cambios propuestos antes de confirmar.`);
    const already = this.state.profileSnapshots.find((s) => s.assignmentId === assignmentId);
    if (already) return ok(already);
    const profile = this.state.profiles.find((p) => p.personId === personId)!;
    const snap: ProfileSnapshot = {
      id: newId('snap'),
      personId,
      assignmentId,
      periodLabel,
      confirmedAt: this.clock(),
      content: structuredClone({ personId, bio: profile.bio, topics: profile.topics, education: profile.education, experiences: profile.experiences }),
    };
    this.commit((s) => s.profileSnapshots.unshift(snap));
    const sub = this.submit({ assignmentId, idempotencyKey, actor: personId, values: { snapshot: { value: snap.id } }, evidence: [] });
    if (!sub.ok) return sub;
    return ok(snap);
  }

  // ---------------- mentoring & meetings

  /** A becario signs up to an open call for mentors (one sign-up per call; signing again updates it). */
  signUpAsMentor(callId: string, personId: PersonId, topics: string[], maxMentees: 1 | 2, note: string): Result<MentorSignup> {
    const call = this.state.mentorCalls.find((c) => c.id === callId);
    if (!call) return fail('No encontramos la convocatoria.');
    if (call.state !== 'open') return fail('Esta convocatoria ya cerró.');
    if (topics.length === 0) return fail('Elige al menos un tema.');
    const existing = this.state.mentorSignups.find((x) => x.callId === callId && x.personId === personId);
    const su: MentorSignup = existing
      ? { ...existing, topics, maxMentees, note }
      : { id: newId('ms'), callId, personId, topics, maxMentees, note, createdAt: this.clock() };
    this.commit((s) => {
      const i = s.mentorSignups.findIndex((x) => x.id === su.id);
      if (i >= 0) s.mentorSignups[i] = su;
      else s.mentorSignups.push(su);
    });
    return ok(su);
  }

  withdrawMentorSignup(signupId: string): Result<true> {
    const su = this.state.mentorSignups.find((x) => x.id === signupId);
    if (!su) return fail('No encontramos tu inscripción.');
    if (this.state.mentorPairs.some((p) => p.callId === su.callId && p.mentorId === su.personId)) return fail('Ya tienes mentees asignados; escribe al equipo para cambiarlo.');
    this.commit((s) => {
      s.mentorSignups = s.mentorSignups.filter((x) => x.id !== signupId);
    });
    return ok(true);
  }

  createMentorCall(title: string, topics: string[], closesOn: string, createdBy: PersonId): Result<MentorCall> {
    if (!title.trim()) return fail('Ponle un nombre a la convocatoria.');
    if (topics.length === 0) return fail('Indica al menos un tema.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(closesOn)) return fail('Indica la fecha de cierre.');
    const call: MentorCall = { id: newId('mc'), title: title.trim(), topics, closesOn, state: 'open', createdAt: this.clock(), createdBy };
    this.commit((s) => s.mentorCalls.push(call));
    return ok(call);
  }

  setMentorCallState(callId: string, state: MentorCall['state']) {
    this.commit((s) => {
      const c = s.mentorCalls.find((x) => x.id === callId);
      if (c) c.state = state;
    });
  }

  /** Staff assign a mentee to a mentor who signed up for the call, within the mentor's 1–2 limit. */
  assignMentee(callId: string, mentorId: PersonId, menteeId: PersonId, topic: string, staffId: PersonId): Result<MentorPair> {
    const su = this.state.mentorSignups.find((x) => x.callId === callId && x.personId === mentorId);
    if (!su) return fail('Esta persona no se inscribió como mentora en la convocatoria.');
    if (mentorId === menteeId) return fail('Una persona no puede ser su propia mentora.');
    const current = this.state.mentorPairs.filter((p) => p.callId === callId && p.mentorId === mentorId);
    if (current.some((p) => p.menteeId === menteeId)) return fail('Ya están asignados.');
    if (current.length >= su.maxMentees) return fail(`${this.state.people.find((p) => p.id === mentorId)?.preferredName ?? 'Esta persona'} ya tiene ${su.maxMentees} ${su.maxMentees === 1 ? 'mentee' : 'mentees'}.`);
    const pair: MentorPair = { id: newId('pair'), callId, mentorId, menteeId, topic, assignedAt: this.clock(), assignedBy: staffId };
    this.commit((s) => s.mentorPairs.push(pair));
    return ok(pair);
  }

  unassignPair(pairId: string) {
    this.commit((s) => {
      s.mentorPairs = s.mentorPairs.filter((p) => p.id !== pairId);
    });
  }

  // ---------------- opportunities (help wanted)

  createOpportunity(input: Omit<Opportunity, 'id' | 'createdAt' | 'state'>): Result<Opportunity> {
    if (!input.title.trim()) return fail('Ponle un título.');
    if (input.tags.length === 0) return fail('Elige al menos una etiqueta.');
    if (input.capacity !== undefined && (!Number.isInteger(input.capacity) || input.capacity < 1)) return fail('Los cupos deben ser un número entero mayor que cero.');
    const op: Opportunity = { ...input, title: input.title.trim(), id: newId('op'), state: 'open', createdAt: this.clock() };
    this.commit((s) => s.opportunities.unshift(op));
    return ok(op);
  }

  setOpportunityState(id: string, state: Opportunity['state']) {
    this.commit((s) => {
      const o = s.opportunities.find((x) => x.id === id);
      if (o) o.state = state;
    });
  }

  /** Sign up once; signing up again returns the existing sign-up. Full or closed opportunities refuse. */
  signUpForOpportunity(id: string, personId: PersonId, answer: string, today: string): Result<OpportunitySignup> {
    const o = this.state.opportunities.find((x) => x.id === id);
    if (!o) return fail('No encontramos esta oportunidad.');
    const existing = this.state.opportunitySignups.find((x) => x.opportunityId === id && x.personId === personId);
    if (existing) return ok(existing);
    if (o.state !== 'open' || (o.closesOn && o.closesOn < today)) return fail('Las inscripciones ya cerraron.');
    const taken = this.state.opportunitySignups.filter((x) => x.opportunityId === id).length;
    if (o.capacity !== undefined && taken >= o.capacity) return fail('Ya no quedan cupos.');
    if (o.question && !answer.trim()) return fail('Responde la pregunta para inscribirte.');
    const su: OpportunitySignup = { id: newId('os'), opportunityId: id, personId, answer: answer.trim() || undefined, createdAt: this.clock() };
    this.commit((s) => s.opportunitySignups.push(su));
    return ok(su);
  }

  withdrawFromOpportunity(id: string, personId: PersonId) {
    this.commit((s) => {
      s.opportunitySignups = s.opportunitySignups.filter((x) => !(x.opportunityId === id && x.personId === personId));
    });
  }

  /** Wellbeing staff add a therapist with their own booking page (https). */
  addTherapist(name: string, bookingUrl: string): Result<Therapist> {
    const v = validateTherapist(name, bookingUrl);
    if (!v.ok) return v;
    const t: Therapist = { id: newId('th'), name: name.trim(), bookingUrl: bookingUrl.trim(), active: true };
    this.commit((s) => s.therapists.push(t));
    return ok(t);
  }

  updateTherapist(id: string, patch: { name?: string; bookingUrl?: string; active?: boolean }): Result<Therapist> {
    const cur = this.state.therapists.find((t) => t.id === id);
    if (!cur) return fail('No encontramos a esa persona del equipo.');
    const next = { ...cur, ...patch, name: (patch.name ?? cur.name).trim(), bookingUrl: (patch.bookingUrl ?? cur.bookingUrl).trim() };
    const v = validateTherapist(next.name, next.bookingUrl);
    if (!v.ok) return v;
    this.commit((s) => {
      const i = s.therapists.findIndex((t) => t.id === id);
      s.therapists[i] = next;
    });
    return ok(next);
  }

  /** Delete only when nobody is assigned; otherwise deactivate to keep history. */
  removeTherapist(id: string): Result<true> {
    if (this.state.therapistAssignments.some((a) => a.therapistId === id)) return fail('Tiene personas asignadas. Reasígnalas o desactívala.');
    this.commit((s) => {
      s.therapists = s.therapists.filter((t) => t.id !== id);
    });
    return ok(true);
  }

  /** Wellbeing staff set (or clear) a becario's therapist. */
  assignTherapist(personId: PersonId, therapistId: string | null): Result<true> {
    const th = therapistId ? this.state.therapists.find((t) => t.id === therapistId) : undefined;
    if (therapistId && !th) return fail('No encontramos a esa persona del equipo.');
    if (th && !th.active) return fail('Esta persona del equipo está inactiva.');
    this.commit((s) => {
      s.therapistAssignments = s.therapistAssignments.filter((a) => a.personId !== personId);
      if (therapistId) s.therapistAssignments.push({ personId, therapistId, assignedAt: this.clock() });
    });
    return ok(true);
  }

  /** Prototype control: the invited person answers a proposed meeting (deterministic per person). */
  simulateMeetingReply(meetingId: string): Result<MeetingRequest> {
    const m = this.state.meetingRequests.find((x) => x.id === meetingId);
    if (!m) return fail('No encontramos la reunión.');
    if (m.state !== 'proposed') return fail('Esta reunión ya tiene respuesta.');
    let out!: MeetingRequest;
    this.commit((s) => {
      const x = s.meetingRequests.find((y) => y.id === meetingId)!;
      x.state = (x.simulatedReply ?? 'accept') === 'accept' ? 'confirmed' : 'declined';
      out = x;
    });
    return ok(out);
  }

  createMeetingRequest(input: { organizerId: PersonId; participantIds: PersonId[]; title: string; durationMinutes: number; bufferMinutes: number; range: Interval; slot: Interval; pairId?: string }): Result<MeetingRequest> {
    if (input.slot.end - input.slot.start !== input.durationMinutes * 60_000) return fail('El horario no coincide con la duración.');
    const dup = this.state.meetingRequests.find(
      (m) => m.state === 'proposed' && m.proposedSlot.start === input.slot.start && m.participantIds.join() === input.participantIds.join(),
    );
    if (dup) return ok(dup);
    const mt: MeetingRequest = {
      id: newId('mt'),
      organizerId: input.organizerId,
      participantIds: input.participantIds,
      title: input.title,
      durationMinutes: input.durationMinutes,
      bufferMinutes: input.bufferMinutes,
      range: input.range,
      proposedSlot: input.slot,
      state: 'proposed',
      createdAt: this.clock(),
      pairId: input.pairId,
      simulatedReply: input.participantIds.some((p) => p !== input.organizerId && fx.simulatedMeetingReplies[p] === 'decline') ? 'decline' : 'accept',
    };
    this.commit((s) => {
      s.meetingRequests.push(mt);
    });
    return ok(mt);
  }

  cancelMeeting(id: string) {
    this.commit((s) => {
      const m = s.meetingRequests.find((x) => x.id === id);
      if (m && m.state === 'proposed') m.state = 'cancelled';
    });
  }

  setMeetingConsent(personId: PersonId, consent: boolean) {
    this.commit((s) => {
      const a = s.availability.find((x) => x.personId === personId);
      if (a) a.sharesForMeetings = consent;
    });
  }
}

// ---------------------------------------------------------------- validation

export function validateTherapist(name: string, bookingUrl: string): Result<true> {
  if (!name.trim()) return fail('Escribe el nombre.');
  let url: URL;
  try {
    url = new URL(bookingUrl.trim());
  } catch {
    return fail('Pega el enlace completo de su página de citas.');
  }
  if (url.protocol !== 'https:') return fail('El enlace debe empezar con https://');
  return ok(true);
}

export function validateSubmission(
  s: AppState,
  def: RequestDefinition,
  values: Record<string, FieldValue>,
  evidence: EvidenceRef[],
  response?: 'yes' | 'no',
): Result<true> {
  if (def.kind === 'response') return response ? ok(true) : fail('Elige sí o no.');
  if (def.kind === 'profile_update') return values.snapshot?.value ? ok(true) : fail('Confirma tu trayectoria primero.');
  if (def.kind === 'conditional_document') return values.confirmation?.value === 'done' ? ok(true) : fail('Confirma que completaste el formulario.');
  const benefit = def.benefitId ? s.benefitDefinitions.find((b) => b.id === def.benefitId) : undefined;
  const reqs = benefit?.evidence ?? [{ id: 'ev-doc', label: 'Documento', required: true }];
  for (const r of reqs) {
    if (r.required && !evidence.some((e) => e.requirementId === r.id && !['unsupported', 'unreadable', 'too_large'].includes(e.extraction)))
      return fail(`Falta: ${r.label.toLowerCase()}. Si tu archivo no se pudo leer, sube otro.`);
  }
  for (const f of benefit?.fields ?? []) {
    const v = values[f.key]?.value?.trim() ?? '';
    if (f.required && !v) return fail(`Completa «${f.label}».`);
    if (f.type === 'money' && v) {
      const cur = values.currency?.value ?? '';
      if (!isCurrencyCode(cur)) return fail('Elige la moneda del comprobante.');
      const p = parseMajorToMinor(v, cur);
      if (!p.ok) return fail(p.error);
    }
    if (f.type === 'date' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return fail(`Revisa la fecha en «${f.label}».`);
  }
  return ok(true);
}
