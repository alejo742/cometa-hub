import { useRef, useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { simulateLatency, useApp, useAppState } from '../../app/AppContext';
import { ME } from '../../data/fixtures';
import { newId } from '../../data/repository';
import { latestRevision } from '../../data/selectors';
import { isAwaitingMember, isOverdue } from '../../domain/requests';
import { formatInZone, zoneLabel } from '../../domain/time';
import type { SubmissionRevision } from '../../domain/types';
import { SubmissionConfirmation } from '../../ui/Celebration';
import { Button, ButtonLink, Callout, EmptyState, Field, PageHead, Pill, StatePill } from '../../ui/components';
import { EvidenceForm } from './EvidenceForm';
import { History } from './History';
import { api } from '../../data/api';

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

  return (
    <div className="stack-lg">
      <p className="small">
        <Link to="/gestiones">← Mis gestiones</Link>
      </p>
      <PageHead eyebrow={benefit ? `Beneficio: ${benefit.label}` : 'Gestión'} title={def.title} lede={def.description}>
        <div className="stack" style={{ justifyItems: 'end', gap: 6 }}>
          <StatePill state={a.state} />
          {isOverdue(a, Date.now()) && <Pill tone="warn">Venció</Pill>}
        </div>
      </PageHead>

      <div className="split">
        <div className="stack-lg">
          <dl className="kv card-flat">
            <dt>Vence</dt>
            <dd>
              {formatInZone(a.dueAt, a.timeZone, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} ({zoneLabel(a.timeZone)})
            </dd>
            <dt>Responsable</dt>
            <dd>{def.owner}</dd>
            <dt>Respuesta</dt>
            <dd>{def.responseRequired ? 'Obligatoria' : 'Opcional'}</dd>
            {def.kind === 'response' && (
              <>
                <dt>Asistencia</dt>
                <dd>{def.attendanceRequired ? 'Obligatoria' : 'Opcional'}</dd>
              </>
            )}
            <dt>Se completa</dt>
            <dd>{def.completionRule === 'staff_verified' ? 'Cuando el equipo lo verifica' : 'Con tu confirmación (autodeclarado)'}</dd>
            {a.basis && (
              <>
                <dt>Motivo</dt>
                <dd>{a.basis}</dd>
              </>
            )}
          </dl>

          {justSubmitted && (
            <div ref={confirmRef}>
              <SubmissionConfirmation title={justSubmitted.replayed ? 'Ya teníamos tu envío' : 'Recibimos tu envío'} reference={justSubmitted.rev.reference} play={!justSubmitted.replayed}>
                <p style={{ marginTop: 'var(--s-3)' }}>
                  Estado: <strong>{a.state === 'completed' ? 'Completado' : a.state === 'resubmitted' ? 'Reenviado, en espera de revisión' : 'Enviado, en espera de revisión'}</strong>.
                  {def.completionRule === 'staff_verified' ? ' Te avisaremos aquí si hace falta un cambio.' : ''}
                </p>
                <div className="row" style={{ marginTop: 'var(--s-3)' }}>
                  <ButtonLink to="/" kind="primary">
                    Volver a Mi espacio
                  </ButtonLink>
                  <a href="#hist" className="btn btn-ghost">
                    Ver historial
                  </a>
                </div>
              </SubmissionConfirmation>
            </div>
          )}

          {!justSubmitted && (canAct || formOpen) && def.kind === 'evidence' && <EvidenceForm assignment={a} def={def} benefit={benefit} onSubmitted={onSubmitted} />}
          {!justSubmitted && canAct && def.kind === 'response' && <ResponseForm assignmentId={a.id} capacity={def.capacity} onSubmitted={onSubmitted} />}
          {!justSubmitted && canAct && def.kind === 'conditional_document' && <ConditionalForm assignmentId={a.id} externalUrl={def.externalUrl} onSubmitted={onSubmitted} />}
          {canAct && def.kind === 'profile_update' && (
            <div className="card yellow stack">
              <p>Esta gestión se completa desde tu trayectoria: revisa los cambios y confirma una foto fechada.</p>
              <ButtonLink to="/trayectoria" kind="primary">
                Ir a Mi trayectoria
              </ButtonLink>
            </div>
          )}
          {!canAct && !justSubmitted && !(formOpen && def.kind === 'evidence') && (
            <Callout tone={a.state === 'completed' ? 'ok' : undefined} title={a.state === 'completed' ? 'Listo' : a.state === 'not_applicable' ? 'Marcaste que no aplica' : a.state === 'waived' ? 'Exonerado por el equipo' : 'En espera de revisión'}>
              {latest && <p>Referencia {latest.reference}</p>}
              {a.basis && <p>Motivo: {a.basis}</p>}
            </Callout>
          )}
        </div>

        <aside className="stack-lg" aria-label="Contexto">
          <section className="card" aria-labelledby="policy">
            <h2 id="policy" className="section-title">
              Lee antes
            </h2>
            {resources.length === 0 ? (
              <p className="muted">Esta gestión no tiene recursos vinculados.</p>
            ) : (
              <ul className="list">
                {resources.map((r) => {
                  const v = r!.versions.at(-1)!;
                  return (
                    <li key={r!.id}>
                      <Link to={`/recursos/${r!.id}?desde=${a.id}`} style={{ fontWeight: 700 }}>
                        {v.title}
                      </Link>
                      <p className="small">{v.summary}</p>
                      <p className="small muted">
                        Versión {v.version} · {v.owner}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <History assignment={a} submission={sub} tz={me.timeZone} />
        </aside>
      </div>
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
      <p>Tu respuesta es necesaria; asistir es opcional. Responder «no» también completa esta gestión.</p>
      {capacity && (
        <p className="small">
          Cupos: {capacity.seats - capacity.taken} de {capacity.seats} disponibles{full ? ' · lista de espera' : ''}.
        </p>
      )}
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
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
  const [opened, setOpened] = useState(false);
  const [done, setDone] = useState(false);
  const [mode, setMode] = useState<'changed' | 'na' | ''>('');
  const [basis, setBasis] = useState('No hubo cambios en mi información.');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newId('idem'));
  return (
    <section className="card stack" aria-labelledby="cond">
      <h2 id="cond" className="section-title">
        ¿Cambió tu información?
      </h2>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <legend className="sr-only">Elige una opción</legend>
        <label className="checkbox-row">
          <input type="radio" name="cond" checked={mode === 'changed'} onChange={() => setMode('changed')} />
          Sí, cambió: completaré el formulario externo
        </label>
        <label className="checkbox-row">
          <input type="radio" name="cond" checked={mode === 'na'} onChange={() => setMode('na')} />
          No cambió: no aplica para mí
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
                setOpened(true);
                announce('Abriste el enlace externo. Esto no completa la gestión.');
              }}
            >
              Abrir formulario externo ↗
            </a>
          )}
          {opened && <Callout>Abrir el enlace no completa la gestión. Cuando termines, confirma aquí.</Callout>}
          <label className="checkbox-row">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
            Ya completé y envié el formulario externo
          </label>
        </div>
      )}
      {mode === 'na' && (
        <Field id="na-basis" label="Motivo (lo verá el equipo)">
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
              if (!done) return setError('Marca la casilla cuando hayas completado el formulario externo.');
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
