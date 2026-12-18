// Request assignment state machine. Pure; the repository applies it.

import type { AssignmentState, RequestAssignment, RequestDefinition } from './types';
import type { Instant } from './time';

export type RequestEvent =
  | 'start'
  | 'submit'
  | 'begin_review'
  | 'request_changes'
  | 'approve'
  | 'mark_not_applicable'
  | 'waive'
  | 'cancel';

const ACTIVE: AssignmentState[] = ['assigned', 'in_progress', 'submitted', 'in_review', 'changes_requested', 'resubmitted'];

const TABLE: Record<RequestEvent, Partial<Record<AssignmentState, AssignmentState>>> = {
  start: { assigned: 'in_progress' },
  submit: { assigned: 'submitted', in_progress: 'submitted', changes_requested: 'resubmitted' },
  begin_review: { submitted: 'in_review', resubmitted: 'in_review' },
  request_changes: { in_review: 'changes_requested', submitted: 'changes_requested', resubmitted: 'changes_requested' },
  approve: { in_review: 'completed', submitted: 'completed', resubmitted: 'completed' },
  mark_not_applicable: { assigned: 'not_applicable', in_progress: 'not_applicable' },
  waive: { assigned: 'waived', in_progress: 'waived', changes_requested: 'waived' },
  cancel: Object.fromEntries(ACTIVE.map((s) => [s, 'cancelled'])) as Partial<Record<AssignmentState, AssignmentState>>,
};

export type TransitionResult = { ok: true; to: AssignmentState } | { ok: false; error: string };

export function nextState(from: AssignmentState, event: RequestEvent): TransitionResult {
  const to = TABLE[event][from];
  if (!to) return { ok: false, error: `No se puede «${EVENT_LABEL[event]}» desde «${STATE_LABEL[from]}».` };
  return { ok: true, to };
}

/** Self-reported requests complete on submission; staff-verified ones wait for review. */
export function stateAfterSubmit(from: AssignmentState, def: RequestDefinition): TransitionResult {
  const r = nextState(from, 'submit');
  if (!r.ok) return r;
  if (def.completionRule === 'self_reported') return { ok: true, to: 'completed' };
  return r;
}

export function requiresBasis(event: RequestEvent): boolean {
  return event === 'mark_not_applicable' || event === 'waive' || event === 'cancel';
}

export function isAwaitingMember(state: AssignmentState): boolean {
  return state === 'assigned' || state === 'in_progress' || state === 'changes_requested';
}

export function isAwaitingStaff(state: AssignmentState): boolean {
  return state === 'submitted' || state === 'in_review' || state === 'resubmitted';
}

/** Deadline used for on-demand assignments: never overdue, sorts last. */
export const NO_DEADLINE = 8_640_000_000_000_000;

export const hasDeadline = (a: { dueAt: number; onDemand?: boolean }) => !a.onDemand && a.dueAt < NO_DEADLINE;

export function isResolved(state: AssignmentState): boolean {
  return state === 'completed' || state === 'not_applicable' || state === 'waived' || state === 'cancelled';
}

/** Overdue is derived: only when the member still owes an action. Pending review is never "missing". */
export function isOverdue(a: Pick<RequestAssignment, 'state' | 'dueAt'>, now: Instant): boolean {
  return isAwaitingMember(a.state) && a.dueAt < now;
}

export const STATE_LABEL: Record<AssignmentState, string> = {
  assigned: 'Pendiente',
  in_progress: 'Borrador guardado',
  submitted: 'Enviado',
  in_review: 'En revisión',
  changes_requested: 'Te pidieron un cambio',
  resubmitted: 'Reenviado',
  completed: 'Completado',
  not_applicable: 'No aplica',
  waived: 'Exonerado',
  cancelled: 'Cancelado',
};

export const STATE_TONE: Record<AssignmentState, 'action' | 'waiting' | 'done' | 'neutral'> = {
  assigned: 'action',
  in_progress: 'action',
  changes_requested: 'action',
  submitted: 'waiting',
  in_review: 'waiting',
  resubmitted: 'waiting',
  completed: 'done',
  not_applicable: 'neutral',
  waived: 'neutral',
  cancelled: 'neutral',
};

export const EVENT_LABEL: Record<RequestEvent, string> = {
  start: 'empezar',
  submit: 'enviar',
  begin_review: 'empezar revisión',
  request_changes: 'pedir cambios',
  approve: 'aprobar',
  mark_not_applicable: 'marcar no aplica',
  waive: 'exonerar',
  cancel: 'cancelar',
};
