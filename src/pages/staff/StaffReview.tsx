import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { repo, simulateLatency, useApp, useAppState } from '../../app/AppContext';
import { STAFF_REVIEWER } from '../../data/fixtures';
import { assignmentsAwaitingStaff, latestRevision, moneyFromRevision, personName } from '../../data/selectors';
import { isAwaitingMember } from '../../domain/requests';
import { formatMoney } from '../../domain/money';
import { formatInZone } from '../../domain/time';
import { Button, Callout, EmptyState, Field, PageHead, Pill, StatePill } from '../../ui/components';
import { Preview } from '../requests/EvidenceForm';
import { History } from '../requests/History';
import { api } from '../../data/api';

const STAFF_TZ = 'America/Lima';
const FIELD_LABEL: Record<string, string> = { merchant: 'Comercio', purchaseDate: 'Fecha', total: 'Total', currency: 'Moneda' };

/** Por revisar: oldest first, one row per submission. */
export function StaffQueue() {
  const s = useAppState();
  const queue = assignmentsAwaitingStaff(s).sort((a, b) => (a.history.at(-1)?.at ?? 0) - (b.history.at(-1)?.at ?? 0));
  return (
    <div className="stack">
      <PageHead title="Por revisar" />
      {queue.length === 0 ? (
        <EmptyState title="Nada por revisar" />
      ) : (
        <ul className="rows">
          {queue.map((a) => {
            const def = s.requestDefinitions.find((d) => d.id === a.requestId)!;
            const rev = latestRevision(s.submissions.find((x) => x.assignmentId === a.id));
            const m = rev && moneyFromRevision(rev);
            const dup = rev?.evidence.some((e) => e.duplicateOf);
            return (
              <li key={a.id}>
                <Link to={`/staff/revision/${a.id}`} className="queue-link">
                  <span className="stack" style={{ gap: 2 }}>
                    <strong>
                      {personName(s, a.personId)} · {def.title}
                    </strong>
                    <span className="small muted">
                      {rev?.reference}
                      {m ? ` · ${formatMoney(m)}` : ''}
                      {rev && rev.number > 1 ? ` · envío ${rev.number}` : ''}
                    </span>
                  </span>
                  <span className="row" style={{ gap: 'var(--s-2)' }}>
                    {dup && <Pill tone="warn">Posible duplicado</Pill>}
                    <StatePill state={a.state} />
                    <ChevronRight size={18} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Esperando a miembros: remind (preview only) or exonerate with a reason. */
export function StaffAwaiting() {
  const s = useAppState();
  const { announce } = useApp();
  // On-demand submissions (e.g. book receipts) aren't owed, so they aren't "waiting".
  const open = s.assignments.filter((a) => isAwaitingMember(a.state) && !a.onDemand).sort((a, b) => a.dueAt - b.dueAt);
  const [reminder, setReminder] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [waiving, setWaiving] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className="stack">
      <PageHead title="Esperando a miembros" />
      <section aria-labelledby="open-assignments">
        <h2 id="open-assignments" className="sr-only">
          Asignaciones abiertas
        </h2>
        {open.length === 0 ? (
          <EmptyState title="Nadie tiene pendientes" />
        ) : (
          <ul className="rows">
            {open.map((a) => {
              const name = personName(s, a.personId);
              const title = s.requestDefinitions.find((d) => d.id === a.requestId)?.title ?? '';
              return (
                <li key={a.id} className="stack" style={{ gap: 'var(--s-2)' }}>
                  <div className="row-item" style={{ alignItems: 'center' }}>
                    <span className="stack" style={{ gap: 2 }}>
                      <strong>
                        {name} · {title}
                      </strong>
                      <span className="small muted">Vence {formatInZone(a.dueAt, STAFF_TZ, { day: 'numeric', month: 'short' })}</span>
                    </span>
                    <span className="row" style={{ gap: 'var(--s-2)' }}>
                      <StatePill state={a.state} />
                      <Button
                        size="small"
                        onClick={() => {
                          const r = repo.previewReminder(a.id);
                          setReminder({ id: a.id, text: r.ok ? r.value : r.error, ok: r.ok });
                          announce(r.ok ? 'Recordatorio listo.' : r.error);
                        }}
                      >
                        Recordar
                      </Button>
                      <Button
                        size="small"
                        kind="ghost"
                        onClick={() => {
                          setWaiving(a.id);
                          setReason('');
                          setError('');
                        }}
                        aria-label={`Exonerar a ${name} de «${title}»`}
                      >
                        Exonerar
                      </Button>
                    </span>
                  </div>
                  {reminder?.id === a.id && <Callout tone={reminder.ok ? undefined : 'warn'}>{reminder.text}</Callout>}
                  {waiving === a.id && (
                    <form
                      className="row"
                      style={{ alignItems: 'end' }}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (busy) return;
                        setBusy(true);
                        setError('');
                        const r = await api.staffTransition(a.id, 'waive', STAFF_REVIEWER, reason);
                        setBusy(false);
                        if (!r.ok) return setError(r.error);
                        setWaiving(null);
                        announce(`${name} quedó exonerada.`);
                      }}
                    >
                      <Field id={`waive-${a.id}`} label="Motivo" error={error || undefined}>
                        <input id={`waive-${a.id}`} className="input" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
                      </Field>
                      <Button size="small" kind="primary" type="submit" loading={busy}>
                        Confirmar exoneración
                      </Button>
                      <Button size="small" kind="ghost" type="button" onClick={() => setWaiving(null)}>
                        Volver
                      </Button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export function StaffReviewDetail() {
  const { assignmentId = '' } = useParams();
  const s = useAppState();
  const { announce } = useApp();
  const navigate = useNavigate();
  const a = s.assignments.find((x) => x.id === assignmentId);
  const def = a && s.requestDefinitions.find((d) => d.id === a.requestId);
  const sub = a && s.submissions.find((x) => x.assignmentId === a.id);
  const rev = latestRevision(sub);
  const [message, setMessage] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  if (!a || !def)
    return (
      <EmptyState title="No encontramos este envío" level="h1">
        <Link to="/staff">Volver</Link>
      </EmptyState>
    );
  const person = s.people.find((p) => p.id === a.personId)!;
  const benefit = def.benefitId ? s.benefitDefinitions.find((b) => b.id === def.benefitId) : undefined;
  const award = benefit && s.awards.find((aw) => aw.personId === a.personId && aw.benefitId === benefit.id);
  const reviewable = ['submitted', 'in_review', 'resubmitted'].includes(a.state);
  const m = rev && moneyFromRevision(rev);
  const currencyMismatch = m && award && m.currency !== award.amount.currency;

  async function decide(decision: 'approved' | 'changes_requested') {
    setError('');
    setBusy(decision);
    await simulateLatency(400);
    await api.beginReview(a!.id, STAFF_REVIEWER);
    const cleanNotes = Object.fromEntries(Object.entries(notes).filter(([, v]) => v.trim()));
    const r = await api.review(a!.id, decision, STAFF_REVIEWER, decision === 'approved' ? message || 'Aprobado.' : message, cleanNotes);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    announce(decision === 'approved' ? 'Envío aprobado.' : 'Pediste un cambio.');
    navigate('/staff');
  }

  return (
    <div className="stack">
      <PageHead
        title={`${person.preferredName} · ${def.title}`}
        meta={
          <>
            <StatePill state={a.state} />
            {rev && <span className="mono">{rev.reference}</span>}
            {award && (
              <span>
                {benefit!.label}: {formatMoney(award.amount)}
              </span>
            )}
          </>
        }
      />
      {!rev ? (
        <EmptyState title="Sin envío todavía" />
      ) : (
        <>
          <div className="evidence-strip">
            {rev.evidence.map((e) => (
              <figure key={e.id} className="stack" style={{ gap: 'var(--s-2)' }}>
                <Preview ev={e} />
                <figcaption className="small">
                  📎 {e.fileName}
                  {e.duplicateOf && (
                    <>
                      {' '}
                      <Pill tone="warn">Posible duplicado</Pill>
                    </>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>

          <div className="table-wrap" tabIndex={0} role="region" aria-label="Datos declarados">
            <table className="compact fit">
              <caption className="sr-only">Datos declarados</caption>
              <thead>
                <tr>
                  <th scope="col">Dato</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Nota para {person.preferredName}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(rev.values)
                  .filter(([k]) => FIELD_LABEL[k])
                  .map(([k, v]) => (
                    <tr key={k}>
                      <th scope="row">{FIELD_LABEL[k]}</th>
                      <td data-label="Valor">
                        <strong>{v.value || '—'}</strong>
                        {v.proposed !== undefined && v.proposed !== v.value && <span className="changed-note"> (antes: {v.proposed || 'vacío'})</span>}
                      </td>
                      <td data-label={`Nota para ${person.preferredName}`}>
                        <input
                          className="input"
                          style={{ minHeight: 36 }}
                          aria-label={`Nota sobre ${FIELD_LABEL[k]}`}
                          value={notes[k] ?? ''}
                          onChange={(e) => setNotes((n) => ({ ...n, [k]: e.target.value }))}
                          disabled={!reviewable}
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {currencyMismatch && <Callout tone="warn">Moneda distinta a la asignación ({award!.amount.currency}).</Callout>}

          {reviewable && (
            <section className="stack" aria-labelledby="decide">
              <h2 id="decide" className="field-title">
                Decisión
              </h2>
              <Field id="msg" label={`Mensaje para ${person.preferredName}`}>
                <textarea id="msg" className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
              </Field>
              <label className="checkbox-row">
                <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} />
                Ver cómo lo recibirá
              </label>
              {preview && (
                <div className="member-preview stack" aria-label="Vista del miembro">
                  <p className="eyebrow">Así lo verá {person.preferredName}</p>
                  <Callout tone="warn" title="Te pidieron un cambio">
                    <p>{message || '…'}</p>
                    {Object.entries(notes)
                      .filter(([, v]) => v.trim())
                      .map(([k, n]) => (
                        <p key={k} className="small">
                          {FIELD_LABEL[k]}: {n}
                        </p>
                      ))}
                  </Callout>
                </div>
              )}
              {error && <Callout tone="error">{error}</Callout>}
              <div className="row">
                <Button kind="primary" loading={busy === 'approved'} disabled={!!busy} onClick={() => decide('approved')}>
                  Aprobar
                </Button>
                <Button loading={busy === 'changes_requested'} disabled={!!busy} onClick={() => decide('changes_requested')}>
                  Pedir un cambio
                </Button>
              </div>
              <details className="history">
                <summary>Cancelar la solicitud</summary>
                <div className="row" style={{ alignItems: 'end' }}>
                  <Field id="cancel" label="Motivo">
                    <input id="cancel" className="input" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                  </Field>
                  <Button
                    size="small"
                    kind="danger"
                    onClick={async () => {
                      const r = await api.staffTransition(a.id, 'cancel', STAFF_REVIEWER, cancelReason);
                      if (!r.ok) setError(r.error);
                      else announce('Solicitud cancelada.');
                    }}
                  >
                    Cancelar solicitud
                  </Button>
                </div>
              </details>
            </section>
          )}
          <History assignment={a} submission={sub} tz={STAFF_TZ} />
        </>
      )}
    </div>
  );
}
