import type { AppState } from './repository';
import { isCurrencyCode, parseMajorToMinor, totalsByCurrency, type Money } from '../domain/money';
import type { BenefitAward, RequestAssignment, Submission, SubmissionRevision } from '../domain/types';
import { isAwaitingMember, isOverdue } from '../domain/requests';

export function moneyFromRevision(rev: SubmissionRevision): Money | null {
  const cur = rev.values.currency?.value ?? '';
  const total = rev.values.total?.value ?? '';
  if (!isCurrencyCode(cur) || !total) return null;
  const p = parseMajorToMinor(total, cur);
  return p.ok ? p.value : null;
}

export const latestRevision = (sub?: Submission) => sub?.revisions[sub.revisions.length - 1];

export function isApproved(rev?: SubmissionRevision) {
  const last = rev?.reviews[rev.reviews.length - 1];
  return last?.decision === 'approved';
}

export interface AwardSummary {
  award: BenefitAward;
  recorded: Money;
  scheduled: Money;
  acceptedEvidence: Money;
  pendingEvidence: Money;
  /** Evidence in another currency: shown separately, never converted or summed. */
  otherCurrencyEvidence: Money[];
  /** Advance mode: recorded advance minus accepted evidence. Not a bank balance. */
  remainingToDocument: Money | null;
  /** Reimbursement mode: accepted claims not yet matched by recorded payments. */
  approvedNotYetPaid: Money | null;
  evidenceRequired: boolean;
}

export function awardSummary(s: AppState, award: BenefitAward): AwardSummary {
  const def = s.benefitDefinitions.find((b) => b.id === award.benefitId);
  const cur = award.amount.currency;
  const zero: Money = { amountMinor: 0, currency: cur };
  const ds = s.disbursements.filter((d) => d.awardId === award.id);
  const sumSame = (xs: Money[]) => totalsByCurrency(xs).find((m) => m.currency === cur) ?? zero;
  const recorded = sumSame(ds.filter((d) => d.state === 'recorded').map((d) => d.amount));
  const scheduled = sumSame(ds.filter((d) => d.state === 'scheduled').map((d) => d.amount));

  const relevant = s.assignments.filter((a) => a.personId === award.personId && s.requestDefinitions.find((r) => r.id === a.requestId)?.benefitId === award.benefitId);
  const accepted: Money[] = [];
  const pending: Money[] = [];
  for (const a of relevant) {
    const rev = latestRevision(s.submissions.find((x) => x.assignmentId === a.id));
    const m = rev && moneyFromRevision(rev);
    if (!m) continue;
    if (a.state === 'completed' && isApproved(rev)) accepted.push(m);
    else if (['submitted', 'in_review', 'resubmitted'].includes(a.state)) pending.push(m);
  }
  const acceptedEvidence = sumSame(accepted);
  const pendingEvidence = sumSame(pending);
  const otherCurrencyEvidence = totalsByCurrency([...accepted, ...pending].filter((m) => m.currency !== cur));
  const mode = def?.fundingMode;
  return {
    award,
    recorded,
    scheduled,
    acceptedEvidence,
    pendingEvidence,
    otherCurrencyEvidence,
    remainingToDocument: mode === 'advance_with_evidence' ? { amountMinor: Math.max(0, recorded.amountMinor - acceptedEvidence.amountMinor), currency: cur } : null,
    approvedNotYetPaid: mode === 'reimbursement' ? { amountMinor: Math.max(0, acceptedEvidence.amountMinor - recorded.amountMinor), currency: cur } : null,
    evidenceRequired: (def?.evidence.length ?? 0) > 0,
  };
}

export function memberActions(s: AppState, personId: string, now: number) {
  return s.assignments
    // An on-demand item counts once the member has started it.
    .filter((a) => a.personId === personId && isAwaitingMember(a.state) && !(a.onDemand && a.state === 'assigned' && !s.submissions.some((x) => x.assignmentId === a.id)))
    .sort((a, b) => {
      // Correction requests first, then by deadline.
      const pa = a.state === 'changes_requested' ? 0 : 1;
      const pb = b.state === 'changes_requested' ? 0 : 1;
      return pa - pb || a.dueAt - b.dueAt;
    })
    .map((a) => ({ assignment: a, def: s.requestDefinitions.find((d) => d.id === a.requestId)!, overdue: isOverdue(a, now) }));
}

export function duplicateChecksums(s: AppState, checksum: string, excludeEvidenceId?: string) {
  const hits: { reference: string; fileName: string }[] = [];
  for (const sub of s.submissions)
    for (const rev of sub.revisions)
      for (const ev of rev.evidence) if (ev.checksum === checksum && ev.id !== excludeEvidenceId) hits.push({ reference: rev.reference, fileName: ev.fileName });
  return hits;
}

export function personName(s: AppState, id: string) {
  return s.people.find((p) => p.id === id)?.preferredName ?? 'Alguien';
}

export function assignmentsAwaitingStaff(s: AppState): RequestAssignment[] {
  return s.assignments.filter((a) => ['submitted', 'in_review', 'resubmitted'].includes(a.state));
}
