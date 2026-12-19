import { describe, expect, it } from 'vitest';
import { initialState, Repository } from './repository';
import { awardSummary } from './selectors';
import { nextState, isOverdue } from '../domain/requests';
import type { EvidenceRef, FieldValue } from '../domain/types';

const NOW = Date.parse('2026-12-03T14:00:00Z');
const make = () => {
  let t = NOW;
  return new Repository(initialState(NOW), () => (t += 1000));
};

const evidence: EvidenceRef[] = [
  { id: 'ev-x', requirementId: 'ev-recibo', origin: 'synthetic-sample', fileName: 'ejemplo.png', mimeType: 'image/png', sizeBytes: 10, checksum: 'c1', pages: 1, extraction: 'confirmed' },
];
const values: Record<string, FieldValue> = {
  merchant: { value: 'Librería' },
  purchaseDate: { value: '2026-11-18' },
  total: { value: '87.40' },
  currency: { value: 'USD' },
};

describe('request state machine', () => {
  it('supports distinct resolution states', () => {
    expect(nextState('assigned', 'mark_not_applicable')).toEqual({ ok: true, to: 'not_applicable' });
    expect(nextState('assigned', 'waive')).toEqual({ ok: true, to: 'waived' });
    expect(nextState('in_review', 'request_changes')).toEqual({ ok: true, to: 'changes_requested' });
    expect(nextState('changes_requested', 'submit')).toEqual({ ok: true, to: 'resubmitted' });
    expect(nextState('completed', 'submit').ok).toBe(false);
    expect(nextState('submitted', 'mark_not_applicable').ok).toBe(false);
  });
  it('never marks pending review as overdue', () => {
    expect(isOverdue({ state: 'in_review', dueAt: 0 }, NOW)).toBe(false);
    expect(isOverdue({ state: 'assigned', dueAt: 0 }, NOW)).toBe(true);
  });
});

describe('repository submissions', () => {
  it('saves a draft, submits, and returns a reference', () => {
    const repo = make();
    expect(repo.saveDraft('a-val-libros', values, evidence, 'p-valeria').ok).toBe(true);
    expect(repo.assignment('a-val-libros')?.state).toBe('in_progress');
    const r = repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k1', actor: 'p-valeria', values, evidence });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.revision.reference).toMatch(/^CMT-2026-\d{4}$/);
    expect(r.value.revision.policyVersions).toEqual([{ resourceId: 'r-libros', version: 1 }]);
    expect(repo.assignment('a-val-libros')?.state).toBe('submitted');
    expect(repo.submissionFor('a-val-libros')?.draft).toBeUndefined();
  });

  it('handles double submission consistently', () => {
    const repo = make();
    const first = repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k1', actor: 'p-valeria', values, evidence });
    const replay = repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k1', actor: 'p-valeria', values, evidence });
    const second = repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k2', actor: 'p-valeria', values, evidence });
    expect(first.ok && replay.ok && replay.value.replayed && replay.value.revision.reference === first.value.revision.reference).toBe(true);
    expect(second.ok).toBe(false);
    expect(repo.submissionFor('a-val-libros')?.revisions).toHaveLength(1);
    expect(repo.assignment('a-val-libros')?.history.filter((h) => h.to === 'submitted')).toHaveLength(1);
  });

  it('preserves history across a correction and resubmission', () => {
    const repo = make();
    repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k1', actor: 'p-valeria', values, evidence });
    expect(repo.beginReview('a-val-libros', 'p-carmen').ok).toBe(true);
    expect(repo.review('a-val-libros', 'changes_requested', 'p-carmen', '', {}).ok).toBe(false); // needs a message
    expect(repo.review('a-val-libros', 'changes_requested', 'p-carmen', 'La fecha no se lee.', { purchaseDate: 'Revisa la fecha' }).ok).toBe(true);
    expect(repo.assignment('a-val-libros')?.state).toBe('changes_requested');

    const fixed = { ...values, purchaseDate: { value: '2026-11-19', proposed: '2026-11-18' } };
    const re = repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k2', actor: 'p-valeria', values: fixed, evidence });
    expect(re.ok).toBe(true);
    expect(repo.assignment('a-val-libros')?.state).toBe('resubmitted');
    const sub = repo.submissionFor('a-val-libros')!;
    expect(sub.revisions).toHaveLength(2);
    expect(sub.revisions[0].values.purchaseDate.value).toBe('2026-11-18');
    expect(sub.revisions[0].reviews[0].decision).toBe('changes_requested');
    expect(sub.revisions[1].values.purchaseDate).toEqual({ value: '2026-11-19', proposed: '2026-11-18' });
    expect(repo.assignment('a-val-libros')?.history.map((h) => h.to)).toEqual(['submitted', 'in_review', 'changes_requested', 'resubmitted']);
  });

  it('approval does not record a payment', () => {
    const repo = make();
    repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k1', actor: 'p-valeria', values, evidence });
    const disbursementsBefore = repo.getState().disbursements.length;
    repo.review('a-val-libros', 'approved', 'p-carmen', 'Gracias', {});
    expect(repo.assignment('a-val-libros')?.state).toBe('completed');
    expect(repo.getState().disbursements.length).toBe(disbursementsBefore);
    const award = repo.getState().awards.find((a) => a.id === 'aw-val-libros')!;
    const sum = awardSummary(repo.getState(), award);
    expect(sum.acceptedEvidence).toEqual({ amountMinor: 8740, currency: 'USD' });
    expect(sum.recorded).toEqual({ amountMinor: 40000, currency: 'USD' });
    expect(sum.remainingToDocument).toEqual({ amountMinor: 31260, currency: 'USD' });
  });

  it('rejects missing evidence and unreadable files', () => {
    const repo = make();
    expect(repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k', actor: 'p-valeria', values, evidence: [] }).ok).toBe(false);
    const bad = [{ ...evidence[0], extraction: 'unreadable' as const }];
    expect(repo.submit({ assignmentId: 'a-val-libros', idempotencyKey: 'k', actor: 'p-valeria', values, evidence: bad }).ok).toBe(false);
  });

  it('response-required with optional attendance completes on a "no"', () => {
    const repo = make();
    const r = repo.submit({ assignmentId: 'a-val-taller', idempotencyKey: 'k', actor: 'p-valeria', values: {}, evidence: [], response: 'no' });
    expect(r.ok).toBe(true);
    expect(repo.assignment('a-val-taller')?.state).toBe('completed');
  });

  it('marks conditional requests not applicable with a basis', () => {
    const repo = make();
    expect(repo.memberTransition('a-val-trib', 'mark_not_applicable', 'p-valeria', '').ok).toBe(false);
    expect(repo.memberTransition('a-val-trib', 'mark_not_applicable', 'p-valeria', 'Sin cambios').ok).toBe(true);
    expect(repo.assignment('a-val-trib')?.state).toBe('not_applicable');
    expect(repo.memberTransition('a-val-libros', 'mark_not_applicable', 'p-valeria', 'x').ok).toBe(false);
  });

  it('creates a new benefit category as data', () => {
    const repo = make();
    const r = repo.createBenefit({
      code: 'congreso',
      label: 'Congresos académicos',
      purpose: 'Reembolso de inscripción',
      fundingMode: 'reimbursement',
      period: 'event',
      evidence: [{ id: 'ev-inscripcion', label: 'Comprobante de inscripción', required: true }],
      fields: [{ key: 'total', label: 'Total', type: 'money', required: true }],
      createdBy: 'p-carmen',
    });
    expect(r.ok).toBe(true);
    expect(repo.getState().benefitDefinitions.some((b) => b.code === 'CONGRESO')).toBe(true);
  });

  it('publishes resource versions without losing earlier ones and attaches them', () => {
    const repo = make();
    const v1 = repo.resource('r-libros')!.versions[0];
    expect(repo.saveResourceDraft('r-libros', { ...v1, body: 'Nuevo texto', changeNote: 'Aclara recibos mixtos' }).ok).toBe(true);
    const pub = repo.publishResource('r-libros');
    expect(pub.ok && pub.value.version).toBe(2);
    expect(repo.resource('r-libros')!.versions).toHaveLength(2);
    expect(repo.attachResource('req-taller', 'r-libros').ok).toBe(true);
    expect(repo.definition('req-taller')!.resourceIds).toContain('r-libros');
  });

  it('rejecting a CV change preserves the original', () => {
    const repo = make();
    repo.startCvReview();
    repo.decideCvChange('p-valeria', 'cv-2', 'rejected');
    expect(repo.getState().profiles[0].experiences.find((e) => e.id === 'exp-1')?.title).toBe('Asistente de investigación');
    expect(repo.decideCvChange('p-valeria', 'cv-4', 'accepted').ok).toBe(false); // missing date is not invented
    expect(repo.confirmSnapshot('p-valeria', 'a-val-tray', '2026-2', 'k').ok).toBe(false); // pending decisions
  });

  it('assigns mentees within the mentor sign-up limit', () => {
    const repo = make();
    // Mateo signed up for at most 2 and already has 2 in 2026-2.
    expect(repo.assignMentee('mc-2026-2', 'p-mateo', 'p-sofia', 'Empleo', 'p-carmen')).toMatchObject({ ok: false });
    // Only people who signed up to the call can be assigned as mentors.
    expect(repo.assignMentee('mc-2027-1', 'p-valeria', 'p-sofia', 'Prácticas', 'p-carmen').ok).toBe(false);
    expect(repo.signUpAsMentor('mc-2027-1', 'p-valeria', ['Postulación a becas'], 1, '').ok).toBe(true);
    expect(repo.assignMentee('mc-2027-1', 'p-valeria', 'p-sofia', 'Postulación a becas', 'p-carmen').ok).toBe(true);
    expect(repo.assignMentee('mc-2027-1', 'p-valeria', 'p-renato', 'Postulación a becas', 'p-carmen').ok).toBe(false); // limit 1
    expect(repo.assignMentee('mc-2027-1', 'p-ana', 'p-ana', 'Postulación a becas', 'p-carmen').ok).toBe(false); // not self
    // Closed calls take no new sign-ups.
    expect(repo.signUpAsMentor('mc-2026-2', 'p-valeria', ['Investigación'], 1, '').ok).toBe(false);
  });

  it('starts on-demand receipts without a deadline, one assignment each', () => {
    const repo = make();
    const a = repo.startOnDemand('req-libros', 'p-valeria');
    const b = repo.startOnDemand('req-libros', 'p-valeria');
    expect(a.ok && b.ok && a.value.id !== b.value.id).toBe(true);
    if (a.ok) {
      expect(a.value.onDemand).toBe(true);
      expect(isOverdue(a.value, Date.parse('2099-01-01'))).toBe(false);
    }
    expect(repo.startOnDemand('req-notas-2', 'p-valeria').ok).toBe(false); // assigned requests aren't started on demand
  });

  it('edits a request deadline for open assignments only and adds people', () => {
    const repo = make();
    const due = Date.parse('2027-02-01T04:59:00Z');
    expect(repo.updateRequest('req-notas-2', { defaultDueAt: due }, ['p-camila']).ok).toBe(true);
    const st = repo.getState();
    expect(st.assignments.find((a) => a.id === 'a-val-notas2')?.dueAt).toBe(due);
    expect(st.assignments.some((a) => a.requestId === 'req-notas-2' && a.personId === 'p-camila')).toBe(true);
    expect(repo.updateRequest('req-notas-2', { title: '  ' }).ok).toBe(false);
  });

  it('validates education entries', () => {
    const repo = make();
    const base = { id: 'edu-x', institution: 'Universidad (ficticia)', program: 'Pregrado', major: 'Física', expectedGraduationYear: 2029, calendar: 'semestres' as const, startedOn: '2025-08-20' };
    expect(repo.upsertEducation('p-valeria', base).ok).toBe(true);
    expect(repo.upsertEducation('p-valeria', { ...base, institution: '' }).ok).toBe(false);
    expect(repo.upsertEducation('p-valeria', { ...base, expectedGraduationYear: NaN }).ok).toBe(false);
  });

  it('meeting proposals get a reply and declines are recorded', () => {
    const repo = make();
    const slot = { start: Date.parse('2026-12-07T17:00:00Z'), end: Date.parse('2026-12-07T17:30:00Z') };
    const range = { start: Date.parse('2026-12-07T00:00:00Z'), end: Date.parse('2026-12-12T00:00:00Z') };
    const ana = repo.createMeetingRequest({ organizerId: 'p-valeria', participantIds: ['p-valeria', 'p-ana'], title: 'x', durationMinutes: 30, bufferMinutes: 0, range, slot });
    const lucia = repo.createMeetingRequest({ organizerId: 'p-valeria', participantIds: ['p-valeria', 'p-lucia'], title: 'x', durationMinutes: 30, bufferMinutes: 0, range, slot });
    if (!ana.ok || !lucia.ok) throw new Error('setup');
    expect(repo.simulateMeetingReply(ana.value.id)).toMatchObject({ ok: true, value: { state: 'declined' } });
    expect(repo.simulateMeetingReply(lucia.value.id)).toMatchObject({ ok: true, value: { state: 'confirmed' } });
    expect(repo.simulateMeetingReply(lucia.value.id).ok).toBe(false); // already answered
  });

  it('opportunity sign-ups respect question, capacity, closing and duplicates', () => {
    const repo = make();
    const today = '2026-12-03';
    expect(repo.signUpForOpportunity('op-feria', 'p-valeria', '', today).ok).toBe(false); // question required
    const a = repo.signUpForOpportunity('op-feria', 'p-valeria', 'Tardes', today);
    const b = repo.signUpForOpportunity('op-feria', 'p-valeria', 'Otra', today);
    expect(a.ok && b.ok && a.value.id === b.value.id).toBe(true); // signing up twice keeps one sign-up
    expect(repo.signUpForOpportunity('op-ensayos', 'p-valeria', '', today)).toMatchObject({ ok: false, error: 'Ya no quedan cupos.' });
    expect(repo.signUpForOpportunity('op-video', 'p-diego', '', today).ok).toBe(false); // closed
    expect(repo.signUpForOpportunity('op-panel', 'p-diego', '', '2026-12-10').ok).toBe(false); // past its closing date
    expect(repo.createOpportunity({ title: 'x', description: '', tags: [], createdBy: 'p-carmen' }).ok).toBe(false); // needs a tag
    expect(repo.createOpportunity({ title: 'x', description: '', tags: ['Eventos'], capacity: 0, createdBy: 'p-carmen' }).ok).toBe(false);
  });

  it('manages the therapist list: https links, deactivation, delete only when unassigned', () => {
    const repo = make();
    expect(repo.addTherapist('Nueva (ficticia)', 'http://inseguro.example').ok).toBe(false);
    expect(repo.addTherapist('', 'https://example.org/x').ok).toBe(false);
    const t = repo.addTherapist('Nueva (ficticia)', 'https://example.org/nueva');
    if (!t.ok) throw new Error(t.error);
    expect(repo.assignTherapist('p-ana', t.value.id).ok).toBe(true);
    expect(repo.removeTherapist(t.value.id).ok).toBe(false); // has someone assigned
    expect(repo.updateTherapist(t.value.id, { active: false }).ok).toBe(true);
    expect(repo.assignTherapist('p-renato', t.value.id).ok).toBe(false); // inactive
    expect(repo.assignTherapist('p-ana', null).ok).toBe(true);
    expect(repo.removeTherapist(t.value.id).ok).toBe(true);
  });
});
