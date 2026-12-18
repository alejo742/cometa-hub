import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { isAwaitingMember } from '../domain/requests';
import { formatInZone } from '../domain/time';
import type { Resource } from '../domain/types';
import { EmptyState, Field, PageHead, Pill } from '../ui/components';
import { CalendarPlus, ExternalLink } from 'lucide-react';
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
    <div className="stack">
      <PageHead title="Recursos" />
      <Field id="rq" label="Buscar">
        <input id="rq" className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Comprobante, vivienda, CV…" />
      </Field>
      <div className="field-grid filters">
        <Field id="audience" label="Audiencia">
          <select id="audience" className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
            {audiences.map((a) => (
              <option key={a} value={a}>
                {a === 'todas' ? 'Todas' : a}
              </option>
            ))}
          </select>
        </Field>
        <Field id="topic" label="Tema">
          <select id="topic" className="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">Todos</option>
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      {results.length === 0 ? (
        <EmptyState title="Sin resultados" />
      ) : (
        <ul className="rows" aria-live="polite">
          {results.map((r) => {
            const v = r.versions.at(-1)!;
            const linked = linkedTo(r).length > 0;
            return (
              <li key={r.id}>
                <Link to={`/recursos/${r.id}`} className="result-link">
                  <span className="row" style={{ gap: 'var(--s-2)' }}>
                    <Pill>{KIND_LABEL[r.kind]}</Pill>
                    {linked && <Pill tone="action">Para tu gestión</Pill>}
                  </span>
                  <strong>{v.title}</strong>
                  <span className="small muted">{v.summary}</span>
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
    <div className="stack">
      {fromAssignment && (
        <p className="small">
          <Link to={`/gestiones/${fromAssignment.id}`}>← {fromDef?.title}</Link>
        </p>
      )}
      <PageHead
        title={v.title}
        meta={
          <>
            <Pill>{KIND_LABEL[r.kind]}</Pill>
            <span>
              v{v.version} · {v.owner}
            </span>
            {overdue && <Pill tone="warn">Revisión pendiente</Pill>}
          </>
        }
      />
      <article className="prose">
        {v.body.split('\n\n').map((para, i) => (
          <p key={i} style={{ whiteSpace: 'pre-line' }}>
            {para}
          </p>
        ))}
      </article>
      {r.restricted && (
        <div>
          <Link className="btn btn-primary" to="/bienestar">
            <CalendarPlus size={18} aria-hidden="true" /> Agendar con tu terapeuta
          </Link>
        </div>
      )}
      {v.externalUrl && (
        <div>
          <a href={v.externalUrl} target="_blank" rel="noreferrer noopener" className="btn btn-secondary">
            Abrir enlace <ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>
      )}
      {myAssignments.length > 0 && (
        <p className="row" style={{ gap: 'var(--s-2)' }}>
          <span className="small muted">Para:</span>
          {myAssignments.map((a) => (
            <Link key={a.id} to={`/gestiones/${a.id}`} style={{ fontWeight: 700 }}>
              {s.requestDefinitions.find((d) => d.id === a.requestId)?.title}
            </Link>
          ))}
        </p>
      )}
      <details className="history">
        <summary>Detalles</summary>
        <dl className="kv">
          <dt>Responsable</dt>
          <dd>{v.owner}</dd>
          <dt>Para</dt>
          <dd>{v.audiences.join(', ')}</dd>
          <dt>Temas</dt>
          <dd>{v.topics.join(', ')}</dd>
          <dt>Publicado</dt>
          <dd>{formatInZone(v.publishedAt, me.timeZone, { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
          <dt>Revisar antes de</dt>
          <dd>{v.reviewBy}</dd>
          <dt>Cambios</dt>
          <dd>{v.changeNote}</dd>
          {r.versions.length > 1 && (
            <>
              <dt>Anteriores</dt>
              <dd>
                {r.versions
                  .slice(0, -1)
                  .reverse()
                  .map((pv) => `v${pv.version}: ${pv.changeNote}`)
                  .join(' · ')}
              </dd>
            </>
          )}
        </dl>
      </details>
    </div>
  );
}
