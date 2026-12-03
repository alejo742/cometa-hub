import { useAppState } from '../../app/AppContext';
import { personName } from '../../data/selectors';
import { STATE_LABEL } from '../../domain/requests';
import { formatInZone } from '../../domain/time';
import type { RequestAssignment, Submission } from '../../domain/types';

const FIELD_LABEL: Record<string, string> = { merchant: 'Comercio', purchaseDate: 'Fecha', total: 'Total', currency: 'Moneda' };

/** Full history: state transitions plus every revision with its values, evidence and reviews. Nothing is overwritten. */
export function History({ assignment, submission, tz }: { assignment: RequestAssignment; submission?: Submission; tz: string }) {
  const s = useAppState();
  return (
    <section className="card" aria-labelledby="hist">
      <h2 id="hist" className="section-title">
        Historial
      </h2>
      {assignment.history.length === 0 ? (
        <p className="muted">Todavía no hay movimientos.</p>
      ) : (
        <ol className="timeline">
          {assignment.history.map((h, i) => (
            <li key={i} className={i === assignment.history.length - 1 ? 'marker-target' : undefined}>
              <strong>{STATE_LABEL[h.to]}</strong>{' '}
              <span className="small muted">
                {formatInZone(h.at, tz)} · {personName(s, h.actor)}
              </span>
              {h.note && <p className="small">{h.note}</p>}
            </li>
          ))}
        </ol>
      )}
      {submission && submission.revisions.length > 0 && (
        <div className="stack" style={{ marginTop: 'var(--s-4)' }}>
          <h3>Envíos ({submission.revisions.length})</h3>
          {[...submission.revisions].reverse().map((r) => (
            <details key={r.number} className="card-flat" open={r.number === submission.revisions.length}>
              <summary style={{ cursor: 'pointer', minHeight: 32 }}>
                <strong>Envío {r.number}</strong> · <span className="mono">{r.reference}</span> · <span className="small">{formatInZone(r.submittedAt, tz)}</span>
              </summary>
              <div className="stack" style={{ marginTop: 'var(--s-2)', gap: 'var(--s-2)' }}>
                {r.response && <p>Respuesta: {r.response === 'yes' ? 'Sí asistiré' : 'No asistiré'}</p>}
                {Object.entries(r.values)
                  .filter(([k]) => FIELD_LABEL[k])
                  .map(([k, v]) => (
                    <p key={k} className="small">
                      {FIELD_LABEL[k]}: <strong>{v.value || '—'}</strong>
                      {v.proposed !== undefined && v.proposed !== v.value && <span className="changed-note"> (la simulación propuso «{v.proposed || 'vacío'}»)</span>}
                    </p>
                  ))}
                {r.evidence.map((e) => (
                  <p key={e.id} className="small">
                    📎 {e.fileName} <span className="muted">· original conservado con este envío</span>
                  </p>
                ))}
                {r.policyVersions.map((pv) => (
                  <p key={pv.resourceId} className="small muted">
                    Política vista: {s.resources.find((x) => x.id === pv.resourceId)?.versions.find((v) => v.version === pv.version)?.title} (v{pv.version})
                  </p>
                ))}
                {r.reviews.map((rv) => (
                  <div key={rv.id} className="callout" data-tone={rv.decision === 'approved' ? 'ok' : 'warn'}>
                    <p>
                      <strong>{rv.decision === 'approved' ? 'Aprobado' : 'Pidieron un cambio'}</strong> · {personName(s, rv.reviewerId)} · {formatInZone(rv.at, tz)}
                    </p>
                    {rv.message && <p>{rv.message}</p>}
                    {Object.entries(rv.fieldNotes).map(([k, n]) => (
                      <p key={k} className="small">
                        {FIELD_LABEL[k] ?? k}: {n}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
