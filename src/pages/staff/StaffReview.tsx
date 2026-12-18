import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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

export function StaffQueue() {
  const s = useAppState();
  const { announce } = useApp();
  const queue = assignmentsAwaitingStaff(s).sort((a, b) => (a.history.at(-1)?.at ?? 0) - (b.history.at(-1)?.at ?? 0));
  const awaitingMembers = s.assignments.filter((a) => isAwaitingMember(a.state));
  const [reminder, setReminder] = useState<{ id: string; text: string; ok: boolean } | null>(null);

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Staff · revisión" title="Cola de revisión" lede="Envíos que esperan una decisión. Lo más antiguo primero." />
      {queue.length === 0 ? (
        <EmptyState title="Nada por revisar">Cuando alguien envíe algo, aparecerá aquí.</EmptyState>
      ) : (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabla (desplázate si no cabe)">
          <table className="compact">
            <caption className="sr-only">Envíos en espera de revisión</caption>
            <thead>
              <tr>
                <th scope="col">Persona</th>
                <th scope="col">Solicitud</th>
                <th scope="col">Estado</th>
                <th scope="col">Referencia</th>
                <th scope="col" className="num">Monto declarado</th>
                <th scope="col">Señales</th>
                <th scope="col">
                  <span className="sr-only">Acción</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {queue.map((a) => {
                const def = s.requestDefinitions.find((d) => d.id === a.requestId)!;
                const rev = latestRevision(s.submissions.find((x) => x.assignmentId === a.id));
                const m = rev && moneyFromRevision(rev);
                const flags = [
                  rev?.evidence.some((e) => e.duplicateOf) && 'Posible duplicado',
                  rev?.evidence.some((e) => e.extraction === 'manual_entry') && 'Ingreso manual',
                  rev && Object.values(rev.values).some((v) => v.proposed !== undefined && v.proposed !== v.value) && 'Valores editados',
                  rev && rev.number > 1 && `Envío ${rev.number}`,
                ].filter(Boolean) as string[];
                return (
                  <tr key={a.id}>
                    <td>{personName(s, a.personId)}</td>
                    <td>{def.title}</td>
                    <td>
                      <StatePill state={a.state} />
                    </td>
                    <td className="mono">{rev?.reference}</td>
                    <td className="num">{m ? formatMoney(m) : '—'}</td>
                    <td>
                      <div className="row" style={{ gap: 'var(--s-1)' }}>
                        {flags.map((f) => (
                          <Pill key={f} tone={f === 'Posible duplicado' ? 'warn' : 'neutral'}>
                            {f}
                          </Pill>
                        ))}
                      </div>
                    </td>
                    <td>
                      <Link className="btn btn-small btn-primary" to={`/staff/revision/${a.id}`}>
                        Revisar
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="stack" aria-labelledby="awaiting">
        <h2 id="awaiting" className="section-title">
          Esperando a miembros
        </h2>
        <p className="small muted">Antes de recordar, revisamos el estado actual. Los recordatorios son una vista previa: no se envía nada.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabla (desplázate si no cabe)">
          <table className="compact">
            <thead>
              <tr>
                <th scope="col">Persona</th>
                <th scope="col">Solicitud</th>
                <th scope="col">Estado</th>
                <th scope="col">Vence</th>
                <th scope="col">
                  <span className="sr-only">Acción</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {awaitingMembers.map((a) => (
                <tr key={a.id}>
                  <td>{personName(s, a.personId)}</td>
                  <td>{s.requestDefinitions.find((d) => d.id === a.requestId)?.title}</td>
                  <td>
                    <StatePill state={a.state} />
                  </td>
                  <td>{formatInZone(a.dueAt, STAFF_TZ, { day: 'numeric', month: 'short' })}</td>
                  <td>
                    <Button
                      size="small"
                      onClick={() => {
                        const r = repo.previewReminder(a.id);
                        setReminder({ id: a.id, text: r.ok ? r.value : r.error, ok: r.ok });
                        announce(r.ok ? 'Vista previa de recordatorio lista. No se envió nada.' : r.error);
                      }}
                    >
                      Vista previa de recordatorio
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {reminder && (
          <Callout tone={reminder.ok ? 'sim' : 'warn'} title={reminder.ok ? 'Vista previa (no se envía)' : 'Sin recordatorio'}>
            <p>{reminder.text}</p>
          </Callout>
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
  const [waiveReason, setWaiveReason] = useState('');

  if (!a || !def)
    return (
      <EmptyState title="No encontramos este envío">
        <Link to="/staff">Volver a la cola</Link>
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
    announce(decision === 'approved' ? 'Envío aprobado. No se registró ningún pago.' : 'Pediste un cambio. El envío original queda en el historial.');
    navigate('/staff');
  }

  return (
    <div className="stack-lg">
      <p className="small crumb">
        <Link to="/staff">← Cola de revisión</Link>
      </p>
      <PageHead eyebrow={`Revisión · ${person.fullName}`} title={def.title} meta={<StatePill state={a.state} />} />
      {!rev ? (
        <EmptyState title="Sin envío todavía" />
      ) : (
        <div className="staff-layout">
          <div className="stack">
            <h2 className="section-title">Evidencia · envío {rev.number}</h2>
            {rev.evidence.map((e) => (
              <div key={e.id} className="stack">
                <Preview ev={e} />
                <p className="small">
                  📎 {e.fileName} · {e.mimeType} · {(e.sizeBytes / 1024).toFixed(0)} KB · {e.extraction === 'manual_entry' ? 'datos ingresados a mano' : e.extraction === 'confirmed' ? 'datos confirmados por la persona' : e.extraction}
                </p>
                {e.duplicateOf && (
                  <Callout tone="warn" title="Posible duplicado">
                    <p className="small">Mismo contenido que {rev.evidence.some((x) => x.id === e.duplicateOf) ? 'otro archivo de este envío' : e.duplicateOf}. Es una señal para revisar, no una conclusión.</p>
                  </Callout>
                )}
              </div>
            ))}
            <History assignment={a} submission={sub} tz={STAFF_TZ} />
          </div>

          <div className="stack">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabla (desplázate si no cabe)">
              <table className="compact fit">
                <caption className="sr-only">Datos declarados</caption>
                <thead>
                  <tr>
                    <th scope="col">Dato</th>
                    <th scope="col">Confirmado</th>
                    <th scope="col">Propuesto (simulación)</th>
                    <th scope="col">Nota para la persona</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(rev.values)
                    .filter(([k]) => FIELD_LABEL[k])
                    .map(([k, v]) => (
                      <tr key={k}>
                        <th scope="row">{FIELD_LABEL[k]}</th>
                        <td data-label="Confirmado">
                          <strong>{v.value || '—'}</strong>
                        </td>
                        <td data-label="Propuesto (simulación)" className={v.proposed !== undefined && v.proposed !== v.value ? 'changed-note' : 'muted'}>{v.proposed === undefined ? 'sin propuesta' : v.proposed || 'no encontrado'}</td>
                        <td data-label="Nota para la persona">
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
            {award && (
              <dl className="kv card-flat">
                <dt>Asignación</dt>
                <dd>
                  {benefit!.label} · {formatMoney(award.amount)} · {award.periodLabel}
                </dd>
                <dt>Modo</dt>
                <dd>{benefit!.fundingMode === 'advance_with_evidence' ? 'Adelanto con evidencia' : benefit!.fundingMode === 'reimbursement' ? 'Reembolso' : 'Asignación sin evidencia'}</dd>
              </dl>
            )}
            {currencyMismatch && <Callout tone="warn">La moneda del comprobante ({m!.currency}) es distinta a la de la asignación ({award!.amount.currency}). No la convertimos automáticamente.</Callout>}
            {rev.policyVersions.length > 0 && (
              <p className="small muted">
                La persona envió viendo:{' '}
                {rev.policyVersions.map((pv) => `${s.resources.find((r) => r.id === pv.resourceId)?.versions.find((v) => v.version === pv.version)?.title} v${pv.version}`).join(', ')}
              </p>
            )}

            {reviewable ? (
              <section className="card stack" aria-labelledby="decide">
                <h2 id="decide" className="section-title">
                  Decisión
                </h2>
                <Field id="msg" label="Mensaje para la persona" hint="Obligatorio si pides un cambio. Sé específica/o y amable.">
                  <textarea id="msg" className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
                </Field>
                <label className="checkbox-row">
                  <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} />
                  Ver cómo lo recibirá la persona
                </label>
                {preview && (
                  <div className="member-preview stack" aria-label="Vista del miembro">
                    <p className="eyebrow">Así lo verá {person.preferredName}</p>
                    <Callout tone="warn" title="Te pidieron un cambio">
                      <p>{message || '(escribe un mensaje)'}</p>
                      {Object.entries(notes)
                        .filter(([, v]) => v.trim())
                        .map(([k, n]) => (
                          <p key={k} className="small">
                            {FIELD_LABEL[k]}: {n}
                          </p>
                        ))}
                      <p className="small">Tu envío anterior se conserva en el historial.</p>
                    </Callout>
                  </div>
                )}
                {error && <Callout tone="error">{error}</Callout>}
                <div className="row">
                  <Button kind="primary" loading={busy === 'approved'} disabled={!!busy} onClick={() => decide('approved')}>
                    Aprobar evidencia
                  </Button>
                  <Button loading={busy === 'changes_requested'} disabled={!!busy} onClick={() => decide('changes_requested')}>
                    Pedir un cambio
                  </Button>
                </div>
                <p className="small muted">Aprobar la evidencia no registra un pago. Los pagos se registran aparte en Beneficios.</p>
                <details>
                  <summary style={{ cursor: 'pointer' }}>Cancelar la solicitud (con motivo)</summary>
                  <div className="stack" style={{ marginTop: 'var(--s-2)' }}>
                    <Field id="waive" label="Motivo">
                      <input id="waive" className="input" value={waiveReason} onChange={(e) => setWaiveReason(e.target.value)} />
                    </Field>
                    <div className="row">
                      <Button
                        size="small"
                        onClick={async () => {
                          const r = await api.staffTransition(a.id, 'cancel', STAFF_REVIEWER, waiveReason);
                          if (!r.ok) setError(r.error);
                          else announce('Solicitud cancelada; el historial se conserva.');
                        }}
                      >
                        Cancelar solicitud
                      </Button>
                    </div>
                  </div>
                </details>
              </section>
            ) : (
              <Callout title="Sin acción pendiente">Esta gestión está en «{a.state}». No requiere decisión.</Callout>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
