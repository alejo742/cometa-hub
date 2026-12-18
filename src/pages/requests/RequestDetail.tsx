import { useRef, useState, useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { simulateLatency, useApp, useAppState } from '../../app/AppContext';
import { ME } from '../../data/fixtures';
import { newId } from '../../data/repository';
import { latestRevision } from '../../data/selectors';
import { hasDeadline, isAwaitingMember, isOverdue } from '../../domain/requests';
import { formatInZone } from '../../domain/time';
import type { SubmissionRevision } from '../../domain/types';
import { SubmissionConfirmation } from '../../ui/Celebration';
import { Button, ButtonLink, Callout, EmptyState, Field, PageHead, Pill, StatePill } from '../../ui/components';
import { EvidenceForm } from './EvidenceForm';
import { History } from './History';
import { api } from '../../data/api';
import { now as clockNow } from '../../data/clock';

export function RequestDetail() {
  const { assignmentId = '' } = useParams();
  const s = useAppState();
  const { announce } = useApp();
  const a = s.assignments.find((x) => x.id === assignmentId);
  const def = a && s.requestDefinitions.find((d) => d.id === a.requestId);
  const [justSubmitted, setJustSubmitted] = useState<{ rev: SubmissionRevision; replayed: boolean } | null>(null);
  // Keep the evidence form mounted once opened, so a lost-response recovery panel survives the state change.
  const [formOpen] = useState(() => !!a && ['assigned', 'in_progress', 'changes_requested'].includes(a.state));
  const confirmRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (justSubmitted) confirmRef.current?.querySelector<HTMLElement>('[data-confirmation]')?.focus();
  }, [justSubmitted]);

  if (!a || !def)
    return (
      <EmptyState title="No encontramos esta gestión">
        <Link to="/gestiones">Volver a Mis gestiones</Link>
      </EmptyState>
    );

  const me = s.people.find((p) => p.id === ME)!;
  const benefit = def.benefitId ? s.benefitDefinitions.find((b) => b.id === def.benefitId) : undefined;
  const sub = s.submissions.find((x) => x.assignmentId === a.id);
  const resources = def.resourceIds.map((id) => s.resources.find((r) => r.id === id)).filter((r) => r && r.versions.length);
  const canAct = isAwaitingMember(a.state);
  const onSubmitted = (rev: SubmissionRevision, replayed: boolean) => {
    setJustSubmitted({ rev, replayed });
    announce(replayed ? `Ya teníamos tu envío. Referencia ${rev.reference}.` : `Recibimos tu envío. Referencia ${rev.reference}.`);
  };
  const latest = latestRevision(sub);

  const due = formatInZone(a.dueAt, a.timeZone, { weekday: 'long', day: 'numeric', month: 'long' });
  const policy = resources[0]?.versions.at(-1);

  return (
    <div className="stack">
      <PageHead
        title={def.title}
        meta={
          <>
            <StatePill state={a.state} />
            {isOverdue(a, clockNow()) && <Pill tone="warn">Venció</Pill>}
            {canAct && hasDeadline(a) && <span>Vence el {due}</span>}
          </>
        }
      />
      {canAct && def.description && <p className="lead">{def.description}</p>}
      {canAct && policy && (
        <p className="small">
          Lee:{' '}
          <Link to={`/recursos/${resources[0]!.id}?desde=${a.id}`} style={{ fontWeight: 700 }}>
            {policy.title}
          </Link>
        </p>
      )}

      {justSubmitted && (
        <div ref={confirmRef}>
          <SubmissionConfirmation title={justSubmitted.replayed ? 'Ya teníamos tu envío' : 'Recibimos tu envío'} reference={justSubmitted.rev.reference} play={!justSubmitted.replayed}>
            <div className="row" style={{ marginTop: 'var(--s-4)' }}>
              <ButtonLink to="/" kind="primary">
                Lo siguiente
              </ButtonLink>
            </div>
          </SubmissionConfirmation>
        </div>
      )}

      {!justSubmitted && (canAct || formOpen) && def.kind === 'evidence' && <EvidenceForm assignment={a} def={def} benefit={benefit} onSubmitted={onSubmitted} />}
      {!justSubmitted && canAct && def.kind === 'response' && <ResponseForm assignmentId={a.id} capacity={def.capacity} onSubmitted={onSubmitted} />}
      {!justSubmitted && canAct && def.kind === 'conditional_document' && <ConditionalForm assignmentId={a.id} externalUrl={def.externalUrl} onSubmitted={onSubmitted} />}
      {canAct && def.kind === 'profile_update' && (
        <div>
          <ButtonLink to="/trayectoria/reporte" kind="primary">
            Ir al reporte
          </ButtonLink>
        </div>
      )}
      {!canAct && !justSubmitted && !(formOpen && def.kind === 'evidence') && (
        <Callout tone={a.state === 'completed' ? 'ok' : undefined}>
          {latest ? <p>Referencia {latest.reference}</p> : <p>{a.state === 'not_applicable' ? 'No aplica' : a.state === 'waived' ? 'Exonerado' : 'En revisión'}</p>}
          {a.basis && <p className="small">{a.basis}</p>}
        </Callout>
      )}

      <History assignment={a} submission={sub} tz={me.timeZone} />
    </div>
  );
}

function ResponseForm({ assignmentId, capacity, onSubmitted }: { assignmentId: string; capacity?: { seats: number; taken: number }; onSubmitted: (r: SubmissionRevision, replayed: boolean) => void }) {
  const [choice, setChoice] = useState<'yes' | 'no' | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newId('idem'));
  const full = capacity && capacity.taken >= capacity.seats;
  return (
    <section className="card stack" aria-labelledby="rsvp">
      <h2 id="rsvp" className="section-title">
        ¿Asistirás?
      </h2>
      {capacity && (
        <p className="small muted">
          {capacity.seats - capacity.taken} de {capacity.seats} cupos{full ? ' · lista de espera' : ''}
        </p>
      )}
      <fieldset className="choices">
        <legend className="sr-only">Tu respuesta</legend>
        {(['yes', 'no'] as const).map((v) => (
          <label key={v} className="checkbox-row">
            <input type="radio" name="rsvp" value={v} checked={choice === v} onChange={() => setChoice(v)} />
            {v === 'yes' ? 'Sí, asistiré' : 'No asistiré esta vez'}
          </label>
        ))}
      </fieldset>
      {error && <Callout tone="error">{error}</Callout>}
      <div>
        <Button
          kind="primary"
          loading={busy}
          onClick={async () => {
            if (!choice) return setError('Elige sí o no.');
            setBusy(true);
            await simulateLatency(400);
            const r = await api.submit({ assignmentId, idempotencyKey: key.current, actor: ME, values: {}, evidence: [], response: choice });
            setBusy(false);
            if (!r.ok) return setError(r.error);
            onSubmitted(r.value.revision, r.value.replayed);
          }}
        >
          Enviar respuesta
        </Button>
      </div>
    </section>
  );
}

function ConditionalForm({ assignmentId, externalUrl, onSubmitted }: { assignmentId: string; externalUrl?: string; onSubmitted: (r: SubmissionRevision, replayed: boolean) => void }) {
  const { announce } = useApp();
  const [done, setDone] = useState(false);
  const [mode, setMode] = useState<'changed' | 'na' | ''>('');
  const [basis, setBasis] = useState('No hubo cambios en mi información.');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newId('idem'));
  return (
    <section className="stack" aria-labelledby="cond">
      <h2 id="cond" className="section-title">
        ¿Cambió tu información?
      </h2>
      <fieldset className="choices">
        <legend className="sr-only">Elige una opción</legend>
        <label className="checkbox-row">
          <input type="radio" name="cond" checked={mode === 'changed'} onChange={() => setMode('changed')} />
          Sí, cambió
        </label>
        <label className="checkbox-row">
          <input type="radio" name="cond" checked={mode === 'na'} onChange={() => setMode('na')} />
          No cambió
        </label>
      </fieldset>
      {mode === 'changed' && (
        <div className="stack">
          {externalUrl && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="btn btn-secondary"
              onClick={() => {
                announce('Abriste el formulario.');
              }}
            >
              Abrir formulario ↗
            </a>
          )}
          <label className="checkbox-row">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
            Ya lo envié
          </label>
        </div>
      )}
      {mode === 'na' && (
        <Field id="na-basis" label="Motivo">
          <input id="na-basis" className="input" value={basis} onChange={(e) => setBasis(e.target.value)} />
        </Field>
      )}
      {error && <Callout tone="error">{error}</Callout>}
      {mode && (
        <div>
          <Button
            kind="primary"
            loading={busy}
            onClick={async () => {
              setError('');
              setBusy(true);
              await simulateLatency(400);
              setBusy(false);
              if (mode === 'na') {
                const r = await api.memberTransition(assignmentId, 'mark_not_applicable', ME, basis);
                if (!r.ok) return setError(r.error);
                announce('Marcado como «No aplica».');
                return;
              }
              if (!done) return setError('Marca «Ya lo envié» cuando termines el formulario.');
              const r = await api.submit({ assignmentId, idempotencyKey: key.current, actor: ME, values: { confirmation: { value: 'done' } }, evidence: [] });
              if (!r.ok) return setError(r.error);
              onSubmitted(r.value.revision, r.value.replayed);
            }}
          >
            {mode === 'na' ? 'Confirmar que no aplica' : 'Confirmar'}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Starts a new on-demand submission (e.g. a book receipt) and opens it. */
export function StartOnDemand() {
  const { requestId = '' } = useParams();
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void api.startOnDemand(requestId, ME).then((r) => (r.ok ? setTarget(r.value.id) : setError(r.error)));
  }, [requestId]);
  if (target) return <Navigate to={`/gestiones/${target}`} replace />;
  return error ? <Callout tone="error">{error}</Callout> : null;
}
