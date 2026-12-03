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

  it('respects mentor capacity', () => {
    const repo = make();
    expect(repo.requestMentorship('mo-mateo', 'p-valeria', 'Empleo', 'Quiero orientación').ok).toBe(false);
    const r = repo.requestMentorship('mo-ana', 'p-valeria', 'Ensayos', 'Revisar mi ensayo');
    expect(r.ok).toBe(true);
    if (r.ok) expect(repo.simulateMentorReply(r.value.id)).toMatchObject({ ok: true, value: { state: 'declined' } });
  });
});
