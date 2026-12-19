// Typed records for the prototype. All instances in this project are synthetic fixtures.

import type { Money, CurrencyCode } from './money';
import type { Interval, WorkingWindow, BusySource } from './meetings';
import type { Instant } from './time';

export type PersonId = string;

// ---------------------------------------------------------------- people & membership

export interface Person {
  id: PersonId;
  preferredName: string;
  fullName: string;
  pronouns?: string;
  timeZone: string;
  locale: 'es-PE' | 'en-US';
  lifecycle: 'student' | 'graduating' | 'alumni' | 'staff';
  currentCity: string;
  avatarColor: 'green' | 'pink' | 'yellow' | 'snow';
}

/** Community affiliation. Separate from financial awards and from academic enrollment. */
export interface Membership {
  id: string;
  personId: PersonId;
  program: 'Comunidad Cometa';
  cohort: string; // program cohort, e.g. "Cohorte 2024"
  basis: 'cometa_funded' | 'university_aid' | 'alumni';
  startsOn: string;
  status: 'active' | 'alumni';
}

export interface AcademicEnrollment {
  id: string;
  institution: string;
  program: string;
  major: string;
  expectedGraduationYear: number;
  calendar: 'semestres' | 'trimestres';
  startedOn: string;
  endedOn?: string;
}

export type ExperienceKind = 'work' | 'research' | 'project' | 'volunteering';

export interface Experience {
  id: string;
  kind: ExperienceKind;
  title: string;
  organization: string;
  startMonth: string; // YYYY-MM
  endMonth?: string; // YYYY-MM or undefined = ongoing
  description: string;
  source: 'manual' | 'cv-simulated';
}

export interface Profile {
  personId: PersonId;
  bio: string;
  topics: string[];
  education: AcademicEnrollment[];
  experiences: Experience[];
  peerVisible: { bio: boolean; experiences: boolean; education: boolean };
  updatedAt: Instant;
}

export interface ProfileSnapshot {
  id: string;
  personId: PersonId;
  assignmentId: string;
  periodLabel: string;
  confirmedAt: Instant;
  /** Deep copy of the profile at confirmation; never mutated afterwards. */
  content: Omit<Profile, 'peerVisible' | 'updatedAt'>;
}

export type ProposedChangeState = 'pending' | 'accepted' | 'rejected';

export interface ProposedProfileChange {
  id: string;
  kind: 'add-experience' | 'update-experience' | 'update-bio';
  targetExperienceId?: string;
  field?: keyof Experience | 'bio';
  original?: string;
  proposed: string | Experience;
  provenance: string;
  confidence: 'alta' | 'media' | 'baja';
  state: ProposedChangeState;
}

// ---------------------------------------------------------------- resources

export interface ResourceVersion {
  version: number;
  title: string;
  summary: string;
  body: string;
  owner: string;
  audiences: string[];
  topics: string[];
  reviewBy: string; // YYYY-MM-DD
  externalUrl?: string;
  publishedAt: Instant;
  changeNote: string;
}

export interface ResourceDraft extends Omit<ResourceVersion, 'version' | 'publishedAt'> {
  basedOnVersion: number | null;
  updatedAt: Instant;
}

export interface Resource {
  id: string;
  kind: 'policy' | 'guide' | 'booking' | 'recording';
  restricted?: boolean;
  versions: ResourceVersion[];
  draft?: ResourceDraft;
  archived: boolean;
}

// ---------------------------------------------------------------- benefits

export type FundingMode = 'advance_with_evidence' | 'reimbursement' | 'allowance_no_evidence';

export interface EvidenceRequirement {
  id: string;
  label: string;
  required: boolean;
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'date' | 'money' | 'number';
  required: boolean;
}

/** Configurable benefit category. Created as data; no source change needed. */
export interface BenefitDefinition {
  id: string;
  code: string;
  label: string;
  purpose: string;
  fundingMode: FundingMode;
  period: 'academic_year' | 'travel_year' | 'event' | 'month';
  evidence: EvidenceRequirement[];
  fields: FieldDefinition[];
  policyResourceId?: string;
  createdAt: Instant;
  createdBy: PersonId;
}

export interface BenefitAward {
  id: string;
  personId: PersonId;
  benefitId: string;
  amount: Money;
  periodLabel: string;
  fundingSource: 'cometa';
  approvalNote: string;
}

/** Recorded payment status lives here, never inferred from evidence approval. */
export interface Disbursement {
  id: string;
  awardId: string;
  amount: Money;
  state: 'scheduled' | 'recorded';
  date: string;
  note: string;
}

/** Coverage by another source (e.g. university aid), with an explicit reason; not an eligibility rule. */
export interface CoverageNote {
  id: string;
  personId: PersonId;
  benefitId: string;
  reason: string;
  effectiveFrom: string;
}

// ---------------------------------------------------------------- requests

export type AssignmentState =
  | 'assigned'
  | 'in_progress'
  | 'submitted'
  | 'in_review'
  | 'changes_requested'
  | 'resubmitted'
  | 'completed'
  | 'not_applicable'
  | 'waived'
  | 'cancelled';

export type RequestKind = 'evidence' | 'profile_update' | 'response' | 'conditional_document';

export interface RequestDefinition {
  id: string;
  title: string;
  kind: RequestKind;
  description: string;
  benefitId?: string;
  responseRequired: boolean;
  attendanceRequired: boolean;
  completionRule: 'self_reported' | 'staff_verified';
  allowNotApplicable: boolean;
  resourceIds: string[];
  owner: string;
  audienceNote: string;
  opensAt: Instant;
  defaultDueAt: Instant;
  externalUrl?: string;
  capacity?: { seats: number; taken: number };
  /** Fields and evidence for this request; default to the linked benefit's. */
  fields?: FieldDefinition[];
  evidence?: EvidenceRequirement[];
  /**
   * Member-initiated and repeatable, without a deadline (e.g. book receipts whenever books are bought).
   * Each submission is its own assignment.
   */
  onDemand?: boolean;
}

export interface TransitionRecord {
  at: Instant;
  from: AssignmentState;
  to: AssignmentState;
  actor: PersonId;
  note?: string;
}

export interface RequestAssignment {
  id: string;
  requestId: string;
  personId: PersonId;
  state: AssignmentState;
  dueAt: Instant;
  timeZone: string;
  basis?: string; // reason for not_applicable / waived
  history: TransitionRecord[];
  /** Started by the member on an on-demand request; no deadline. */
  onDemand?: boolean;
}

export type ExtractionStatus =
  | 'needs_confirmation'
  | 'manual_entry'
  | 'unsupported'
  | 'unreadable'
  | 'too_large'
  | 'confirmed';

export interface EvidenceRef {
  id: string;
  requirementId: string;
  /** Synthetic sample files are part of the fixtures; local selections never leave this browser tab. */
  origin: 'synthetic-sample' | 'local-selection';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  pages: number;
  extraction: ExtractionStatus;
  duplicateOf?: string;
  /** Connected mode only: object path in the private `evidence` bucket, `{personId}/{assignmentId}/{uuid}.{ext}`. */
  storagePath?: string;
}

export interface FieldValue {
  value: string;
  /** What the simulated extractor proposed, kept even if the person changed it. */
  proposed?: string;
  provenance?: string;
  confidence?: 'alta' | 'media' | 'baja';
}

export interface ReviewDecision {
  id: string;
  reviewerId: PersonId;
  decision: 'approved' | 'changes_requested';
  message: string;
  fieldNotes: Record<string, string>;
  at: Instant;
}

export interface SubmissionRevision {
  number: number;
  reference: string;
  submittedAt: Instant;
  idempotencyKey: string;
  values: Record<string, FieldValue>;
  evidence: EvidenceRef[];
  /** Resource versions the person saw when submitting (policy provenance). */
  policyVersions: { resourceId: string; version: number }[];
  response?: 'yes' | 'no';
  reviews: ReviewDecision[];
}

export interface SubmissionDraft {
  values: Record<string, FieldValue>;
  evidence: EvidenceRef[];
  savedAt: Instant;
}

export interface Submission {
  id: string;
  assignmentId: string;
  ownerId: PersonId;
  draft?: SubmissionDraft;
  revisions: SubmissionRevision[];
}

// ---------------------------------------------------------------- mentoring & meetings

/**
 * Cometa opens a call for mentors; becarios sign up with topics and how many mentees they can take (1–2);
 * staff then assign pairs. Being a mentor and a mentee at the same time is allowed.
 */
export interface MentorCall {
  id: string;
  title: string;
  topics: string[];
  closesOn: string;
  state: 'open' | 'closed';
  createdAt: Instant;
  createdBy: PersonId;
}

export interface MentorSignup {
  id: string;
  callId: string;
  personId: PersonId;
  topics: string[];
  maxMentees: 1 | 2;
  note: string;
  createdAt: Instant;
}

export interface MentorPair {
  id: string;
  callId: string;
  mentorId: PersonId;
  menteeId: PersonId;
  topic: string;
  assignedAt: Instant;
  assignedBy: PersonId;
}

export type MeetingState = 'proposed' | 'confirmed' | 'declined' | 'cancelled';

export interface MeetingRequest {
  id: string;
  organizerId: PersonId;
  participantIds: PersonId[];
  title: string;
  durationMinutes: number;
  bufferMinutes: number;
  range: Interval;
  proposedSlot: Interval;
  state: MeetingState;
  createdAt: Instant;
  pairId?: string;
  /** Prototype control: the other person's deterministic reply. */
  simulatedReply?: 'accept' | 'decline';
}

export interface AvailabilityProfile {
  personId: PersonId;
  workingWindows: WorkingWindow[];
  sources: BusySource[];
  manualFree: Interval[];
  /** Default consent for meeting-specific sharing in the prototype. */
  sharesForMeetings: boolean;
}

/**
 * Wellbeing (TTC): each becario is assigned a therapist, and sessions are booked on that therapist's own
 * Google booking page. Restricted scope: never shown to peers, never on profiles or shared calendars,
 * and no session content lives here.
 */
export interface Therapist {
  id: string;
  name: string;
  bookingUrl: string;
  /** Inactive therapists keep their history but can't be newly assigned. */
  active: boolean;
}

export interface TherapistAssignment {
  personId: PersonId;
  therapistId: string;
  assignedAt: Instant;
}

/**
 * Help wanted: staff post an opportunity (volunteering, events, mentoring…) with tags, share its link
 * anywhere, and members sign up through the platform.
 */
export interface Opportunity {
  id: string;
  title: string;
  description: string;
  tags: string[];
  /** Day it happens, if it's an event. */
  happensOn?: string;
  /** Last day to sign up. */
  closesOn?: string;
  capacity?: number;
  /** One optional question for people who sign up. */
  question?: string;
  state: 'open' | 'closed';
  createdAt: Instant;
  createdBy: PersonId;
}

export interface OpportunitySignup {
  id: string;
  opportunityId: string;
  personId: PersonId;
  answer?: string;
  createdAt: Instant;
}

export type { CurrencyCode };
