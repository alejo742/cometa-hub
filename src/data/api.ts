// One async facade for every write the UI makes. Signatures mirror Repository so call sites stay the same.
//   demo   → the in-memory synthetic repository (unchanged behaviour).
//   remote → Supabase. State changes go through SECURITY DEFINER functions that enforce the state machine,
//            ownership and idempotency; simple staff-owned rows are written directly under RLS. After each
//            write the visible state is re-read from the server, so the UI never shows an unconfirmed change.

import type { PostgrestError } from '@supabase/supabase-js';
import { repo } from '../app/AppContext';
import { requireSupabase } from '../lib/supabase';
import type { Json } from '../lib/database.types';
import type { Money } from '../domain/money';
import type { RequestEvent } from '../domain/requests';
import type {
  AcademicEnrollment,
  BenefitDefinition,
  EvidenceRef,
  Experience,
  FieldValue,
  PersonId,
  Profile,
  RequestAssignment,
  RequestDefinition,
  ResourceDraft,
  ReviewDecision,
} from '../domain/types';
import { ME } from './fixtures';
import { selectedFiles, uploadedPaths } from './files';
import { getMode } from './mode';
import { fetchServerSlices, mergeServerSlices } from './remote';
import type { Result } from './repository';

type J = NonNullable<Json>;
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error });
const remote = () => getMode() === 'remote';

/** Server-raised messages (P0001) are already written for people; anything else gets a calm generic message. */
function friendly(e: PostgrestError | Error | { message: string; code?: string }): string {
  const code = 'code' in e ? e.code : undefined;
  if (code === 'P0001') return e.message;
  if (code === '42501' || /row-level security|permission denied/i.test(e.message)) return 'No tienes permiso para hacer esto.';
  if (/Failed to fetch|NetworkError|network/i.test(e.message)) return 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo otra vez.';
  return 'No pudimos guardar el cambio. Inténtalo otra vez.';
}

export async function refresh(): Promise<void> {
  const server = await fetchServerSlices();
  repo.replace(mergeServerSlices(repo.getState(), server, ME));
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<Result<T>> {
  const { data, error } = await requireSupabase().rpc(fn as never, args as never);
  if (error) return fail(friendly(error));
  return ok(data as T);
}

/** Apply locally (validation and ids come from the shared repository), then write the row. Roll back on failure. */
async function persist<T>(local: () => Result<T>, write: (value: T) => PromiseLike<{ error: PostgrestError | null }>): Promise<Result<T>> {
  const r = local();
  if (!r.ok || !remote()) return r;
  const { error } = await write(r.value);
  if (error) {
    await refresh().catch(() => undefined);
    return fail(friendly(error));
  }
  return r;
}

const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

/** Uploads local selections to `{me}/{assignment}/{uuid}.{ext}` in the private bucket, once per evidence item. */
async function uploadEvidence(assignmentId: string, evidence: EvidenceRef[]): Promise<Result<EvidenceRef[]>> {
  const out: EvidenceRef[] = [];
  for (const ev of evidence) {
    if (ev.origin !== 'local-selection' || ev.storagePath || ['unsupported', 'unreadable', 'too_large'].includes(ev.extraction)) {
      out.push(ev);
      continue;
    }
    let path = uploadedPaths.get(ev.id);
    if (!path) {
      const file = selectedFiles.get(ev.id);
      if (!file) return fail(`Vuelve a elegir «${ev.fileName}»: el archivo ya no está disponible en esta pestaña.`);
      const ext = EXT[ev.mimeType];
      if (!ext) return fail('Formato no admitido.');
      path = `${ME}/${assignmentId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await requireSupabase().storage.from('evidence').upload(path, file, { contentType: ev.mimeType, upsert: false });
      if (error) return fail(/size|large/i.test(error.message) ? 'El archivo supera el límite de 10 MB.' : 'No pudimos subir el archivo. Inténtalo otra vez.');
      uploadedPaths.set(ev.id, path);
    }
    out.push({ ...ev, storagePath: path });
  }
  return ok(out);
}

function profileRow(personId: PersonId) {
  const p = repo.getState().profiles.find((x) => x.personId === personId)!;
  return {
    person_id: p.personId,
    bio: p.bio,
    topics: p.topics,
    education: p.education as unknown as J,
    experiences: p.experiences as unknown as J,
    peer_visible: p.peerVisible as unknown as J,
    updated_at: new Date().toISOString(),
  };
}
const saveProfile = (personId: PersonId) => requireSupabase().from('profiles').upsert(profileRow(personId));

const methods = {
  // ---------------------------------------------------------------- member: requests

  async saveDraft(assignmentId: string, values: Record<string, FieldValue>, evidence: EvidenceRef[], actor: PersonId) {
    if (!remote()) return repo.saveDraft(assignmentId, values, evidence, actor);
    const up = await uploadEvidence(assignmentId, evidence);
    if (!up.ok) return up;
    const r = await rpc<null>('save_draft', { p_assignment_id: assignmentId, p_values: values, p_evidence: up.value });
    if (!r.ok) return r;
    await refresh();
    return ok(repo.submissionFor(assignmentId)!);
  },

  async submit(input: { assignmentId: string; idempotencyKey: string; actor: PersonId; values: Record<string, FieldValue>; evidence: EvidenceRef[]; response?: 'yes' | 'no' }) {
    if (!remote()) return repo.submit(input);
    const up = await uploadEvidence(input.assignmentId, input.evidence);
    if (!up.ok) return up;
    const r = await rpc<{ reference: string; replayed: boolean }>('submit_revision', {
      p_assignment_id: input.assignmentId,
      p_idempotency_key: input.idempotencyKey,
      p_values: input.values,
      p_evidence: up.value,
      p_response: input.response ?? null,
    });
    if (!r.ok) return r;
    await refresh();
    const revision = repo.submissionFor(input.assignmentId)?.revisions.find((x) => x.reference === r.value.reference);
    if (!revision) return fail('Tu envío se registró, pero no pudimos mostrarlo. Recarga la página.');
    return ok({ revision, replayed: r.value.replayed });
  },

  async memberTransition(assignmentId: string, event: 'mark_not_applicable', actor: PersonId, basis: string) {
    if (!remote()) return repo.memberTransition(assignmentId, event, actor, basis);
    const r = await rpc<null>('mark_not_applicable', { p_assignment_id: assignmentId, p_basis: basis });
    if (!r.ok) return r;
    await refresh();
    return ok(repo.assignment(assignmentId)!);
  },

  // ---------------------------------------------------------------- staff: review

  async beginReview(assignmentId: string, reviewerId: PersonId) {
    // Connected mode folds "begin review" into the review call, so history is written atomically.
    if (!remote()) return repo.beginReview(assignmentId, reviewerId);
    return ok(repo.assignment(assignmentId)!);
  },

  async review(assignmentId: string, decision: ReviewDecision['decision'], reviewerId: PersonId, message: string, fieldNotes: Record<string, string>) {
    if (!remote()) return repo.review(assignmentId, decision, reviewerId, message, fieldNotes);
    const r = await rpc<null>('review_submission', { p_assignment_id: assignmentId, p_decision: decision, p_message: message, p_field_notes: fieldNotes });
    if (!r.ok) return r;
    await refresh();
    const rev = repo.submissionFor(assignmentId)?.revisions.at(-1);
    return ok(rev!.reviews.at(-1)!);
  },

  async staffTransition(assignmentId: string, event: Exclude<RequestEvent, 'submit' | 'start'>, actor: PersonId, note = '') {
    if (!remote()) return repo.staffTransition(assignmentId, event, actor, note);
    if (event !== 'waive' && event !== 'cancel') return fail('Esta acción no está disponible en modo conectado.');
    const r = await rpc<null>('staff_transition', { p_assignment_id: assignmentId, p_event: event, p_note: note });
    if (!r.ok) return r;
    await refresh();
    return ok(repo.assignment(assignmentId)!);
  },

  // ---------------------------------------------------------------- staff: requests

  async createRequest(input: Omit<RequestDefinition, 'id' | 'opensAt'>, assignees: PersonId[]) {
    if (!remote()) return repo.createRequest(input, assignees);
    const r = await rpc<string>('create_request', {
      p_def: { ...input, defaultDueAt: new Date(input.defaultDueAt).toISOString() },
      p_assignees: assignees,
    });
    if (!r.ok) return r;
    await refresh();
    return ok(repo.definition(r.value)!);
  },

  // On-demand starts and request edits are demo-only until the server schema has them.
  async startOnDemand(requestId: string, personId: string) {
    if (remote()) return fail<RequestAssignment>('Aún no disponible en modo conectado.');
    return repo.startOnDemand(requestId, personId);
  },

  async updateRequest(requestId: string, patch: { title?: string; description?: string; defaultDueAt?: number }, assignees?: string[]) {
    if (remote()) return fail<RequestDefinition>('Aún no disponible en modo conectado.');
    return repo.updateRequest(requestId, patch, assignees);
  },

  // ---------------- wellbeing (restricted: the database only allows the 'wellbeing' role)
  async addTherapist(name: string, bookingUrl: string) {
    return persist(
      () => repo.addTherapist(name, bookingUrl),
      (t) => requireSupabase().from('therapists').insert({ id: t.id, name: t.name, booking_url: t.bookingUrl, active: t.active }),
    );
  },

  async updateTherapist(id: string, patch: { name?: string; bookingUrl?: string; active?: boolean }) {
    return persist(
      () => repo.updateTherapist(id, patch),
      (t) => requireSupabase().from('therapists').update({ name: t.name, booking_url: t.bookingUrl, active: t.active }).eq('id', id),
    );
  },

  async removeTherapist(id: string) {
    return persist(
      () => repo.removeTherapist(id),
      () => requireSupabase().from('therapists').delete().eq('id', id),
    );
  },

  async assignTherapist(personId: string, therapistId: string | null) {
    return persist(
      () => repo.assignTherapist(personId, therapistId),
      () =>
        therapistId
          ? requireSupabase().from('therapist_assignments').upsert({ person_id: personId, therapist_id: therapistId, assigned_at: new Date().toISOString() })
          : requireSupabase().from('therapist_assignments').delete().eq('person_id', personId),
    );
  },

  async attachResource(requestId: string, resourceId: string) {
    return persist(
      () => repo.attachResource(requestId, resourceId),
      (d) => requireSupabase().from('request_definitions').update({ resource_ids: d.resourceIds }).eq('id', requestId),
    );
  },

  async detachResource(requestId: string, resourceId: string) {
    repo.detachResource(requestId, resourceId);
    if (!remote()) return ok(true);
    const ids = repo.definition(requestId)?.resourceIds ?? [];
    const { error } = await requireSupabase().from('request_definitions').update({ resource_ids: ids }).eq('id', requestId);
    if (error) {
      await refresh().catch(() => undefined);
      return fail(friendly(error));
    }
    return ok(true);
  },

  // ---------------------------------------------------------------- staff: benefits

  async createBenefit(input: Omit<BenefitDefinition, 'id' | 'createdAt'>) {
    return persist(
      () => repo.createBenefit(remote() ? { ...input, createdBy: ME } : input),
      (b) =>
        requireSupabase()
          .from('benefit_definitions')
          .insert({
            id: b.id,
            code: b.code,
            label: b.label,
            purpose: b.purpose,
            funding_mode: b.fundingMode,
            period: b.period,
            evidence: b.evidence as unknown as J,
            fields: b.fields as unknown as J,
            policy_resource_id: b.policyResourceId ?? null,
            created_by: b.createdBy,
          }),
    );
  },

  async createAward(personId: PersonId, benefitId: string, amount: Money, periodLabel: string, note: string) {
    return persist(
      () => repo.createAward(personId, benefitId, amount, periodLabel, note),
      (a) =>
        requireSupabase().from('awards').insert({
          id: a.id,
          person_id: a.personId,
          benefit_id: a.benefitId,
          amount_minor: a.amount.amountMinor,
          currency: a.amount.currency,
          period_label: a.periodLabel,
          approval_note: a.approvalNote,
        }),
    );
  },

  async recordDisbursement(awardId: string, amount: Money, date: string, note: string) {
    return persist(
      () => repo.recordDisbursement(awardId, amount, date, note),
      (d) =>
        requireSupabase().from('disbursements').insert({
          id: d.id,
          award_id: d.awardId,
          amount_minor: d.amount.amountMinor,
          currency: d.amount.currency,
          state: d.state,
          date: d.date,
          note: d.note,
        }),
    );
  },

  // ---------------------------------------------------------------- staff: resources

  async saveResourceDraft(resourceId: string | null, draft: Omit<ResourceDraft, 'updatedAt' | 'basedOnVersion'>) {
    return persist(
      () => repo.saveResourceDraft(resourceId, draft),
      async (r) => {
        const sb = requireSupabase();
        if (!resourceId) {
          const { error } = await sb.from('resources').insert({ id: r.id, kind: r.kind });
          if (error) return { error };
        }
        const d = r.draft!;
        return sb.from('resource_drafts').upsert({
          resource_id: r.id,
          title: d.title,
          summary: d.summary,
          body: d.body,
          owner: d.owner,
          audiences: d.audiences,
          topics: d.topics,
          review_by: d.reviewBy || null,
          external_url: d.externalUrl || null,
          change_note: d.changeNote,
          based_on_version: d.basedOnVersion,
          updated_at: new Date().toISOString(),
        });
      },
    );
  },

  async publishResource(resourceId: string) {
    if (!remote()) return repo.publishResource(resourceId);
    const r = await rpc<number>('publish_resource', { p_resource_id: resourceId });
    if (!r.ok) return r;
    await refresh();
    return ok(repo.resource(resourceId)!.versions.find((v) => v.version === r.value)!);
  },

  async discardResourceDraft(resourceId: string) {
    repo.discardResourceDraft(resourceId);
    if (!remote()) return ok(true);
    const { error } = await requireSupabase().from('resource_drafts').delete().eq('resource_id', resourceId);
    if (error) {
      await refresh().catch(() => undefined);
      return fail(friendly(error));
    }
    return ok(true);
  },

  // ---------------------------------------------------------------- member: trajectory

  async updateProfile(personId: PersonId, patch: Partial<Pick<Profile, 'bio' | 'topics' | 'peerVisible'>>) {
    return persist(() => repo.updateProfile(personId, patch), () => saveProfile(personId));
  },

  async upsertExperience(personId: PersonId, exp: Experience) {
    return persist(() => repo.upsertExperience(personId, exp), () => saveProfile(personId));
  },

  async upsertEducation(personId: PersonId, edu: AcademicEnrollment) {
    return persist(() => repo.upsertEducation(personId, edu), () => saveProfile(personId));
  },

  async removeExperience(personId: PersonId, expId: string) {
    return persist(
      () => {
        repo.removeExperience(personId, expId);
        return ok(true);
      },
      () => saveProfile(personId),
    );
  },

  /** The CV proposals are simulated; accepting one changes the real profile, which is then saved. */
  async decideCvChange(personId: PersonId, changeId: string, decision: 'accepted' | 'rejected', edited?: Experience) {
    return persist(() => repo.decideCvChange(personId, changeId, decision, edited), () => saveProfile(personId));
  },

  async confirmSnapshot(personId: PersonId, assignmentId: string, periodLabel: string, idempotencyKey: string) {
    if (!remote()) return repo.confirmSnapshot(personId, assignmentId, periodLabel, idempotencyKey);
    const pending = repo.getState().cvProposals.filter((c) => c.state === 'pending');
    if (repo.getState().cvReviewStarted && pending.length > 0) return fail(`Decide los ${pending.length} cambios propuestos antes de confirmar.`);
    const saved = await saveProfile(personId);
    if (saved.error) return fail(friendly(saved.error));
    const r = await rpc<{ id: string }>('confirm_profile_snapshot', { p_assignment_id: assignmentId, p_period_label: periodLabel, p_idempotency_key: idempotencyKey });
    if (!r.ok) return r;
    await refresh();
    return ok(repo.getState().profileSnapshots.find((s) => s.id === r.value.id)!);
  },
};

type Methods = typeof methods;
/** Every method resolves to a Result; unexpected errors (network, refresh) become a calm message instead of a rejection. */
export const api = Object.fromEntries(
  Object.entries(methods).map(([name, fn]) => [
    name,
    async (...args: unknown[]) => {
      try {
        return await (fn as (...a: unknown[]) => Promise<unknown>)(...args);
      } catch (e) {
        return fail(friendly(e as Error));
      }
    },
  ]),
) as Methods;

/** Short-lived signed URL for an uploaded original (owner or staff only; enforced by storage policies). */
export async function signedEvidenceUrl(path: string): Promise<string | null> {
  const { data, error } = await requireSupabase().storage.from('evidence').createSignedUrl(path, 300);
  return error ? null : data.signedUrl;
}
