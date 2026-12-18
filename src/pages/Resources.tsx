import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { isAwaitingMember } from '../domain/requests';
import { formatInZone } from '../domain/time';
import type { Resource } from '../domain/types';
import { EmptyState, Field, PageHead, Pill } from '../ui/components';
import { todayIso } from '../data/clock';

const KIND_LABEL = { policy: 'Política', guide: 'Guía', booking: 'Citas', recording: 'Grabación' } as const;
const today = todayIso;

function normalize(t: string) {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function ResourcesList() {
  const s = useAppState();
  const [query, setQuery] = useState('');
  const [audience, setAudience] = useState('todas');
  const [topic, setTopic] = useState('');
  const published = s.resources.filter((r) => !r.archived && r.versions.length > 0);
  const audiences = useMemo(() => ['todas', ...new Set(published.flatMap((r) => r.versions.at(-1)!.audiences))], [published]);
  const topics = useMemo(() => [...new Set(published.flatMap((r) => r.versions.at(-1)!.topics))].sort(), [published]);

  // Resources linked to my open requests are "relevant to an active task".
  const myOpen = s.assignments.filter((a) => a.personId === ME && isAwaitingMember(a.state));
  const linkedTo = (r: Resource) =>
    myOpen
      .map((a) => s.requestDefinitions.find((d) => d.id === a.requestId)!)
      .filter((d) => d.resourceIds.includes(r.id))
      .map((d) => d.title);

  const q = normalize(query.trim());
  const results = published
    .filter((r) => {
      const v = r.versions.at(-1)!;
      const hay = normalize(`${v.title} ${v.summary} ${v.body} ${v.topics.join(' ')} ${v.owner}`);
      return (!q || q.split(/\s+/).every((w) => hay.includes(w))) && (audience === 'todas' || v.audiences.includes(audience)) && (!topic || v.topics.includes(topic));
    })
    .sort((a, b) => linkedTo(b).length - linkedTo(a).length);

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Recursos" title="Lo que necesitas saber" lede="Políticas, guías y puntos de contacto, con responsable y fecha de revisión." />
      <div className="stack">
        <Field id="rq" label="Buscar recursos">
          <input id="rq" className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej.: comprobante, vivienda, CV" />
        </Field>
        <div className="field-grid filters">
          <Field id="audience" label="Audiencia">
            <select id="audience" className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
              {audiences.map((a) => (
                <option key={a} value={a}>
                  {a === 'todas' ? 'Todas las audiencias' : a}
                </option>
              ))}
            </select>
          </Field>
          <Field id="topic" label="Tema">
            <select id="topic" className="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="">Todos los temas</option>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
        </div>
        <p className="small muted" aria-live="polite">
          {results.length} {results.length === 1 ? 'resultado' : 'resultados'}
        </p>
      </div>
      {results.length === 0 ? (
        <EmptyState title="Sin resultados">Prueba con menos palabras o quita un filtro.</EmptyState>
      ) : (
        <ul className="grid-3 list">
          {results.map((r) => {
            const v = r.versions.at(-1)!;
            const links = linkedTo(r);
            const overdue = v.reviewBy < today();
            return (
              <li key={r.id}>
                <Link to={`/recursos/${r.id}`} className="card card-link stack" style={{ height: '100%', alignContent: 'start' }}>
                  <div className="row">
                    <Pill>{KIND_LABEL[r.kind]}</Pill>
                    {r.restricted && <Pill tone="neutral">Reservado</Pill>}
                    {links.length > 0 && <Pill tone="action">Para tu gestión</Pill>}
                  </div>
                  <h2>{v.title}</h2>
                  <p className="small">{v.summary}</p>
                  {links.length > 0 && <p className="small">Relevante para: {links.join(', ')}</p>}
                  <p className="small muted">
                    {v.owner} · v{v.version} · revisión {overdue ? 'pendiente desde' : 'antes de'} {v.reviewBy}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ResourceDetail() {
  const { resourceId = '' } = useParams();
  const [params] = useSearchParams();
  const s = useAppState();
  const r = s.resources.find((x) => x.id === resourceId);
  if (!r || r.versions.length === 0)
    return (
      <EmptyState title="Recurso no encontrado">
        <Link to="/recursos">Volver a Recursos</Link>
      </EmptyState>
    );
  const v = r.versions.at(-1)!;
  const from = params.get('desde');
  const fromAssignment = from ? s.assignments.find((a) => a.id === from) : undefined;
  const fromDef = fromAssignment && s.requestDefinitions.find((d) => d.id === fromAssignment.requestId);
  const usedIn = s.requestDefinitions.filter((d) => d.resourceIds.includes(r.id));
  const myAssignments = s.assignments.filter((a) => a.personId === ME && usedIn.some((d) => d.id === a.requestId) && isAwaitingMember(a.state));
  const me = s.people.find((p) => p.id === ME)!;
  const overdue = v.reviewBy < today();

  return (
    <div className="stack-lg">
      <p className="small crumb">{fromAssignment ? <Link to={`/gestiones/${fromAssignment.id}`}>← Volver a «{fromDef?.title}»</Link> : <Link to="/recursos">← Recursos</Link>}</p>
      <PageHead eyebrow={KIND_LABEL[r.kind]} title={v.title} lede={v.summary} />
      <div className="split">
        <article className="card stack">
          {v.body.split('\n\n').map((para, i) => (
            <p key={i} style={{ whiteSpace: 'pre-line' }} className={i === 0 ? 'small muted' : undefined}>
              {para}
            </p>
          ))}
          {r.restricted && (
            <div className="callout stack">
              <p style={{ fontWeight: 700 }}>Punto de entrada reservado</p>
              <p className="small">
                En el piloto, este botón abriría el agendamiento del equipo de bienestar. Solo tú verías que lo usaste: no aparece en perfiles, calendarios compartidos ni historiales de gestiones. No guardamos motivos ni respuestas.
              </p>
              <div>
                <button className="btn btn-small" disabled>
                  Pedir una cita (no disponible en el prototipo)
                </button>
              </div>
            </div>
          )}
          {v.externalUrl && (
            <p>
              <a href={v.externalUrl} target="_blank" rel="noreferrer noopener" className="btn btn-secondary">
                Abrir enlace externo ↗
              </a>
              <span className="small muted" style={{ display: 'block', marginTop: 'var(--s-2)' }}>
                Abrir este enlace no completa ninguna gestión.
              </span>
            </p>
          )}
        </article>
        <aside className="stack">
          <dl className="kv card-flat">
            <dt>Responsable</dt>
            <dd>{v.owner}</dd>
            <dt>Para</dt>
            <dd>{v.audiences.join(', ')}</dd>
            <dt>Temas</dt>
            <dd>{v.topics.join(', ')}</dd>
            <dt>Versión</dt>
            <dd>
              {v.version} · publicada {formatInZone(v.publishedAt, me.timeZone, { day: 'numeric', month: 'short', year: 'numeric' })}
            </dd>
            <dt>Revisión</dt>
            <dd>
              {v.reviewBy} {overdue && <Pill tone="warn">Revisión pendiente</Pill>}
            </dd>
          </dl>
          {myAssignments.length > 0 && (
            <div className="card yellow stack">
              <p className="eyebrow">Te sirve para</p>
              {myAssignments.map((a) => (
                <Link key={a.id} to={`/gestiones/${a.id}`} style={{ fontWeight: 700 }}>
                  {s.requestDefinitions.find((d) => d.id === a.requestId)?.title}
                </Link>
              ))}
            </div>
          )}
          {r.versions.length > 1 && (
            <details className="card-flat">
              <summary style={{ cursor: 'pointer' }}>Versiones anteriores ({r.versions.length - 1})</summary>
              <ul className="small">
                {r.versions
                  .slice(0, -1)
                  .reverse()
                  .map((pv) => (
                    <li key={pv.version}>
                      v{pv.version} · {pv.changeNote}
                    </li>
                  ))}
              </ul>
            </details>
          )}
          <p className="small muted">Cambios de esta versión: {v.changeNote}</p>
        </aside>
      </div>
    </div>
  );
}
