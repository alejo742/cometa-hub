import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, Copy, Users } from 'lucide-react';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME, OPPORTUNITY_TAGS, STAFF_REVIEWER } from '../data/fixtures';
import { todayIso } from '../data/clock';
import { personName } from '../data/selectors';
import { formatInZone } from '../domain/time';
import type { Opportunity } from '../domain/types';
import type { AppState } from '../data/repository';
import { Button, Callout, EmptyState, Field, PageHead, Pill } from '../ui/components';

const day = (iso: string, withYear = false) => formatInZone(Date.parse(`${iso}T12:00:00Z`), 'UTC', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) });

export function opportunityStatus(s: AppState, o: Opportunity, personId: string) {
  const signups = s.opportunitySignups.filter((x) => x.opportunityId === o.id);
  const left = o.capacity === undefined ? undefined : Math.max(0, o.capacity - signups.length);
  const closed = o.state === 'closed' || (!!o.closesOn && o.closesOn < todayIso());
  return { signups, left, closed, full: left === 0, joined: signups.some((x) => x.personId === personId) };
}

/** Open opportunities a member can still join, newest first. */
export function openOpportunities(s: AppState) {
  return s.opportunities.filter((o) => !opportunityStatus(s, o, ME).closed);
}

export function OpportunityCard({ o }: { o: Opportunity }) {
  const s = useAppState();
  const st = opportunityStatus(s, o, ME);
  return (
    <li>
      <Link to={`/oportunidades/${o.id}`} className="card card-link stack opp-card">
        <span className="row" style={{ gap: 'var(--s-1)' }}>
          {o.tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </span>
        <strong className="opp-title">{o.title}</strong>
        <span className="opp-meta small">
          {o.happensOn && (
            <span>
              <CalendarDays size={14} aria-hidden="true" /> {day(o.happensOn)}
            </span>
          )}
          {st.left !== undefined && (
            <span>
              <Users size={14} aria-hidden="true" /> {st.full ? 'Sin cupos' : `${st.left} ${st.left === 1 ? 'cupo' : 'cupos'}`}
            </span>
          )}
          {o.closesOn && !st.closed && <span>Hasta el {day(o.closesOn)}</span>}
        </span>
        {st.joined && <Pill tone="done">Inscrita/o</Pill>}
        {st.closed && !st.joined && <Pill tone="neutral">Cerrada</Pill>}
      </Link>
    </li>
  );
}

export function OpportunitiesList() {
  const s = useAppState();
  const [params, setParams] = useSearchParams();
  const tag = params.get('etiqueta') ?? '';
  const tags = [...new Set(s.opportunities.flatMap((o) => o.tags))].sort();
  const list = s.opportunities.filter((o) => !tag || o.tags.includes(tag)).sort((a, b) => Number(opportunityStatus(s, a, ME).closed) - Number(opportunityStatus(s, b, ME).closed));
  return (
    <div className="stack">
      <PageHead title="Oportunidades" />
      <div className="field-grid filters">
        <Field id="op-tag" label="Etiqueta">
          <select id="op-tag" className="select" value={tag} onChange={(e) => setParams(e.target.value ? { etiqueta: e.target.value } : {}, { replace: true })}>
            <option value="">Todas</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      {list.length === 0 ? (
        <EmptyState title="No hay oportunidades con esa etiqueta" />
      ) : (
        <ul className="opp-grid list" aria-live="polite">
          {list.map((o) => (
            <OpportunityCard key={o.id} o={o} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function OpportunityDetail() {
  const { opportunityId = '' } = useParams();
  const s = useAppState();
  const { announce } = useApp();
  const o = s.opportunities.find((x) => x.id === opportunityId);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!o)
    return (
      <EmptyState title="Esta oportunidad no existe" level="h1">
        <Link to="/oportunidades">Ver oportunidades</Link>
      </EmptyState>
    );
  const st = opportunityStatus(s, o, ME);
  const mine = st.signups.find((x) => x.personId === ME);
  return (
    <div className="stack">
      <PageHead
        title={o.title}
        meta={
          <>
            {o.tags.map((t) => (
              <span key={t} className="tag">
                {t}
              </span>
            ))}
          </>
        }
      />
      <p className="lead">{o.description}</p>
      <dl className="kv">
        {o.happensOn && (
          <>
            <dt>Cuándo</dt>
            <dd>{day(o.happensOn, true)}</dd>
          </>
        )}
        {o.closesOn && (
          <>
            <dt>Inscripciones</dt>
            <dd>{st.closed ? 'Cerradas' : `Hasta el ${day(o.closesOn)}`}</dd>
          </>
        )}
        {st.left !== undefined && (
          <>
            <dt>Cupos</dt>
            <dd>{st.full ? 'Sin cupos' : `${st.left} de ${o.capacity}`}</dd>
          </>
        )}
      </dl>
      {mine ? (
        <div className="stack">
          <Callout tone="ok" title="Estás inscrita/o">
            {mine.answer && <p className="small">Tu respuesta: {mine.answer}</p>}
          </Callout>
          {!st.closed && (
            <div>
              <Button
                kind="ghost"
                onClick={() => {
                  repo.withdrawFromOpportunity(o.id, ME);
                  announce('Cancelaste tu inscripción.');
                }}
              >
                Cancelar inscripción
              </Button>
            </div>
          )}
        </div>
      ) : st.closed ? (
        <Callout>Las inscripciones cerraron.</Callout>
      ) : st.full ? (
        <Callout>Ya no quedan cupos.</Callout>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setError('');
            setBusy(true);
            await simulateLatency(300);
            const r = repo.signUpForOpportunity(o.id, ME, answer, todayIso());
            setBusy(false);
            if (!r.ok) return setError(r.error);
            announce(`Te inscribiste en «${o.title}».`);
          }}
        >
          {o.question && (
            <Field id="op-answer" label={o.question}>
              <textarea id="op-answer" className="textarea" value={answer} onChange={(e) => setAnswer(e.target.value)} />
            </Field>
          )}
          {error && <Callout tone="error">{error}</Callout>}
          <div>
            <Button kind="primary" type="submit" loading={busy}>
              <Check size={18} aria-hidden="true" /> Me apunto
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- staff

export function StaffOpportunity() {
  const { opportunityId = '' } = useParams();
  const s = useAppState();
  const { announce } = useApp();
  const [copied, setCopied] = useState(false);
  const o = s.opportunities.find((x) => x.id === opportunityId);
  if (!o)
    return (
      <EmptyState title="Oportunidad no encontrada" level="h1">
        <Link to="/staff">Volver</Link>
      </EmptyState>
    );
  const signups = s.opportunitySignups.filter((x) => x.opportunityId === o.id);
  const url = `${window.location.origin}/oportunidades/${o.id}`;
  return (
    <div className="stack">
      <PageHead
        title={o.title}
        meta={
          <>
            <Pill tone={o.state === 'open' ? 'action' : 'neutral'}>{o.state === 'open' ? 'Abierta' : 'Cerrada'}</Pill>
            {o.tags.map((t) => (
              <span key={t} className="tag">
                {t}
              </span>
            ))}
          </>
        }
      >
        <div className="row">
          <Button
            size="small"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
              } catch {
                /* clipboard unavailable: the link is shown below */
              }
              setCopied(true);
              announce('Enlace copiado.');
            }}
          >
            <Copy size={16} aria-hidden="true" /> {copied ? 'Copiado' : 'Copiar enlace'}
          </Button>
          <Button
            size="small"
            kind="ghost"
            onClick={() => {
              repo.setOpportunityState(o.id, o.state === 'open' ? 'closed' : 'open');
              announce(o.state === 'open' ? 'Oportunidad cerrada.' : 'Oportunidad reabierta.');
            }}
          >
            {o.state === 'open' ? 'Cerrar' : 'Reabrir'}
          </Button>
        </div>
      </PageHead>
      <p className="small mono share-link">{url}</p>
      <section className="stack" aria-labelledby="signups">
        <h2 id="signups" className="field-title">
          Inscritos ({signups.length}
          {o.capacity !== undefined ? ` de ${o.capacity}` : ''})
        </h2>
        {signups.length === 0 ? (
          <p className="muted">Nadie todavía.</p>
        ) : (
          <ul className="rows">
            {signups.map((x) => (
              <li key={x.id} className="row-item" style={{ alignItems: 'center' }}>
                <span className="stack" style={{ gap: 2 }}>
                  <strong>{personName(s, x.personId)}</strong>
                  {x.answer && <span className="small">{x.answer}</span>}
                </span>
                <span className="small muted">{formatInZone(x.createdAt, 'America/Lima', { day: 'numeric', month: 'short' })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function StaffNewOpportunity() {
  const { announce } = useApp();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [happensOn, setHappensOn] = useState('');
  const [closesOn, setClosesOn] = useState('');
  const [capacity, setCapacity] = useState('');
  const [question, setQuestion] = useState('');
  const [error, setError] = useState('');
  const toggle = (t: string, on: boolean) => setTags((xs) => (on ? [...xs, t] : xs.filter((x) => x !== t)));
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const allTags = [...tags, ...custom.split(',').map((t) => t.trim()).filter(Boolean)];
        const r = repo.createOpportunity({
          title,
          description,
          tags: [...new Set(allTags)],
          happensOn: happensOn || undefined,
          closesOn: closesOn || undefined,
          capacity: capacity ? Number(capacity) : undefined,
          question: question.trim() || undefined,
          createdBy: STAFF_REVIEWER,
        });
        if (!r.ok) return setError(r.error);
        announce('Oportunidad publicada.');
        navigate(`/staff/oportunidades/${r.value.id}`);
      }}
    >
      <PageHead title="Nueva oportunidad" />
      <Field id="op-title" label="Título">
        <input id="op-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field id="op-desc" label="Descripción">
        <textarea id="op-desc" className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <fieldset>
        <legend className="field-title">Etiquetas</legend>
        <div className="choice-grid">
          {OPPORTUNITY_TAGS.map((t) => (
            <label key={t} className="checkbox-row">
              <input type="checkbox" checked={tags.includes(t)} onChange={(e) => toggle(t, e.target.checked)} />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="op-custom" label="Otras etiquetas (separadas por comas)">
        <input id="op-custom" className="input" value={custom} onChange={(e) => setCustom(e.target.value)} />
      </Field>
      <div className="field-grid">
        <Field id="op-when" label="Fecha del evento (opcional)">
          <input id="op-when" className="input" type="date" value={happensOn} onChange={(e) => setHappensOn(e.target.value)} />
        </Field>
        <Field id="op-close" label="Inscripciones hasta (opcional)">
          <input id="op-close" className="input" type="date" value={closesOn} onChange={(e) => setClosesOn(e.target.value)} />
        </Field>
        <Field id="op-cap" label="Cupos (opcional)">
          <input id="op-cap" className="input" inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </Field>
      </div>
      <Field id="op-q" label="Pregunta para quien se inscribe (opcional)">
        <input id="op-q" className="input" value={question} onChange={(e) => setQuestion(e.target.value)} />
      </Field>
      {error && <Callout tone="error">{error}</Callout>}
      <div>
        <Button kind="primary" type="submit">
          Publicar
        </Button>
      </div>
    </form>
  );
}
