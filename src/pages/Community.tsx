import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { personName } from '../data/selectors';
import type { MentorOffer } from '../domain/types';
import { formatInZone, zoneLabel } from '../domain/time';
import { Avatar, Button, ButtonLink, Callout, EmptyState, Field, FilterTokens, PageHead, Pill } from '../ui/components';

const MR_LABEL = { requested: 'Enviada, esperando respuesta', accepted: 'Aceptada', declined: 'No pudo esta vez', expired: 'Venció', withdrawn: 'Retirada' } as const;
const MR_TONE = { requested: 'waiting', accepted: 'done', declined: 'neutral', expired: 'neutral', withdrawn: 'neutral' } as const;

function MentorCard({ offer, myTopics }: { offer: MentorOffer; myTopics: string[] }) {
  const s = useAppState();
  const { variant, announce } = useApp();
  const navigate = useNavigate();
  const person = s.people.find((p) => p.id === offer.personId)!;
  const membership = s.memberships.find((m) => m.personId === offer.personId);
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState(offer.topics[0]);
  const [goal, setGoal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const full = offer.activeMentees >= offer.capacity;
  const existing = s.mentorshipRequests.find((r) => r.offerId === offer.id && r.requesterId === ME && (r.state === 'requested' || r.state === 'accepted'));
  const overlap = offer.topics.filter((t) => myTopics.includes(t));
  const v = variant('mentorRequest');

  return (
    <li className="card mentor-card stack" data-open={open || undefined}>
      <div className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
        <Avatar person={person} orbit={open && v === 'a'} />
        <div className="stack" style={{ gap: 'var(--s-1)', minWidth: 0 }}>
          <strong style={{ fontSize: '1.1rem' }}>{person.preferredName}</strong>
          <span className="small muted">
            {membership?.cohort} · {person.currentCity}
            {!person.currentCity.includes(zoneLabel(person.timeZone)) && ` · hora de ${zoneLabel(person.timeZone)}`}
          </span>
        </div>
      </div>
      <p className="serif" style={{ fontSize: '1.1rem' }}>
        {offer.headline}
      </p>
      <div className="row">
        {offer.topics.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
      </div>
      <p className="small">
        <strong>Por qué aparece:</strong> {overlap.length ? `comparte tus temas (${overlap.join(', ')})` : 'coincide con tu búsqueda'}
        {offer.highlights.length ? ` · ${offer.highlights[0]}` : ''}. No usamos notas, financiamiento ni bienestar para sugerir personas.
      </p>
      <p className="small muted">
        {offer.format} · {offer.languages.join(', ')}
      </p>
      <div className="row mentor-actions">
        {full ? (
          <Pill tone="neutral">Sin cupo por ahora</Pill>
        ) : (
          <Pill tone="done">
            {offer.capacity - offer.activeMentees} {offer.capacity - offer.activeMentees === 1 ? 'cupo' : 'cupos'}
          </Pill>
        )}
        {existing ? (
          <Pill tone={MR_TONE[existing.state]}>{MR_LABEL[existing.state]}</Pill>
        ) : (
          <Button
            kind={open ? 'secondary' : 'primary'}
            size="small"
            disabled={full}
            aria-expanded={open}
            aria-controls={`panel-${offer.id}`}
            onClick={() => setOpen((o) => !o)}
            aria-describedby={full ? `full-${offer.id}` : undefined}
          >
            {open ? 'Cerrar' : 'Pedir ayuda'}
          </Button>
        )}
      </div>
      {full && (
        <p id={`full-${offer.id}`} className="small muted">
          {person.preferredName} tiene {offer.activeMentees} de {offer.capacity} mentorías activas. Prueba con otra persona o vuelve más tarde.
        </p>
      )}
      {open && !existing && (
        <form
          id={`panel-${offer.id}`}
          className="mentor-panel stack card-flat"
          data-variant={v === 'b' ? 'b' : undefined}
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            setBusy(true);
            await simulateLatency(400);
            const r = repo.requestMentorship(offer.id, ME, topic, goal);
            setBusy(false);
            if (!r.ok) return setError(r.error);
            announce(`Solicitud enviada a ${person.preferredName}. Ahora busquemos un momento para conversar.`);
            navigate(`/comunidad/reunion?solicitud=${r.value.id}`);
          }}
        >
          <Field id={`topic-${offer.id}`} label="Tema">
            <select id={`topic-${offer.id}`} className="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
              {offer.topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field id={`goal-${offer.id}`} label="¿Qué necesitas? (dos líneas bastan)" error={error && !goal.trim() ? error : undefined}>
            <textarea id={`goal-${offer.id}`} className="textarea" value={goal} onChange={(e) => setGoal(e.target.value)} aria-invalid={!!error && !goal.trim()} />
          </Field>
          {error && goal.trim() && <Callout tone="error">{error}</Callout>}
          <div className="row">
            <Button kind="primary" type="submit" loading={busy}>
              Enviar y buscar horario
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

export function Community() {
  const s = useAppState();
  const { announce } = useApp();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const topicParam = params.get('tema') ?? 'todos';
  const profile = s.profiles.find((p) => p.personId === ME)!;
  const myOffer = s.mentorOffers.find((o) => o.personId === ME);

  const offers = s.mentorOffers.filter((o) => o.personId !== ME);
  const allTopics = useMemo(() => [...new Set(offers.flatMap((o) => o.topics))].sort(), [offers]);
  const filtered = offers.filter((o) => {
    const person = s.people.find((p) => p.id === o.personId)!;
    const hay = `${person.preferredName} ${o.headline} ${o.topics.join(' ')} ${o.highlights.join(' ')}`.toLowerCase();
    return (topicParam === 'todos' || o.topics.includes(topicParam)) && (!query.trim() || hay.includes(query.trim().toLowerCase()));
  });
  const myRequests = s.mentorshipRequests.filter((r) => r.requesterId === ME);
  const featuredTopics = ['todos', 'Prácticas', 'Investigación', 'Postulación a becas', 'Empleo'];

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Comunidad" title="Busquemos a alguien" lede="Personas de la comunidad que ofrecieron ayuda. Solo ves lo que cada quien decidió mostrar." />

      <div className="stack">
        <Field id="q" label="Buscar por tema, experiencia o nombre">
          <input id="q" className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej.: entrevistas, laboratorio" />
        </Field>
        <FilterTokens
          label="Temas"
          value={featuredTopics.includes(topicParam) ? topicParam : 'todos'}
          onChange={(t) => setParams(t === 'todos' ? {} : { tema: t }, { replace: true })}
          options={featuredTopics.map((t) => ({ value: t, label: t === 'todos' ? 'Todos' : t }))}
        />
        {!featuredTopics.includes(topicParam) && <p className="small">Filtrando por «{topicParam}»</p>}
        <p className="small muted" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? 'persona' : 'personas'} · otros temas: {allTopics.filter((t) => !featuredTopics.includes(t)).join(', ')}
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Nadie con ese tema todavía">Prueba otro tema o escribe menos palabras.</EmptyState>
      ) : (
        <ul className="mentor-grid list">
          {filtered.map((o) => (
            <MentorCard key={o.id} offer={o} myTopics={profile.topics} />
          ))}
        </ul>
      )}

      <div className="grid-2">
        <section className="card stack" aria-labelledby="mine">
          <h2 id="mine" className="section-title">
            Mis solicitudes
          </h2>
          {myRequests.length === 0 ? (
            <p className="muted">Aún no pediste mentoría.</p>
          ) : (
            <ul className="list">
              {myRequests.map((r) => {
                const offer = s.mentorOffers.find((o) => o.id === r.offerId)!;
                const meeting = r.meetingRequestId ? s.meetingRequests.find((m) => m.id === r.meetingRequestId) : undefined;
                const me = s.people.find((p) => p.id === ME)!;
                return (
                  <li key={r.id} className="card-flat stack" style={{ gap: 'var(--s-2)' }}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <strong>
                        {personName(s, offer.personId)} · {r.topic}
                      </strong>
                      <Pill tone={MR_TONE[r.state]}>{MR_LABEL[r.state]}</Pill>
                    </div>
                    {meeting ? (
                      <p className="small">
                        Horario {meeting.state === 'confirmed' ? 'confirmado' : meeting.state === 'proposed' ? 'propuesto (no es una cita todavía)' : meeting.state === 'declined' ? 'no aceptado' : 'cancelado'}:{' '}
                        {formatInZone(meeting.proposedSlot.start, me.timeZone)} ({zoneLabel(me.timeZone)})
                      </p>
                    ) : (
                      r.state === 'requested' && (
                        <Link to={`/comunidad/reunion?solicitud=${r.id}`} className="small">
                          Proponer un horario
                        </Link>
                      )
                    )}
                    {r.state === 'declined' && <p className="small">Gracias por escribir. Puedes pedir ayuda a otra persona del mismo tema.</p>}
                    {r.state === 'requested' && (
                      <div>
                        <Button
                          size="small"
                          onClick={() => {
                            const res = repo.simulateMentorReply(r.id);
                            if (res.ok) announce(res.value.state === 'accepted' ? `${personName(s, offer.personId)} aceptó (simulado).` : `${personName(s, offer.personId)} no puede esta vez (simulado).`);
                          }}
                        >
                          Control de prototipo: simular respuesta de {personName(s, offer.personId)}
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {myOffer && (
          <section className="card green stack" aria-labelledby="offer">
            <h2 id="offer" className="section-title">
              También ayudas
            </h2>
            <p>
              Ofreces mentoría en <strong>{myOffer.topics.join(', ')}</strong>. Tienes {myOffer.activeMentees} de {myOffer.capacity} cupos ocupados.
            </p>
            <p className="small">Puedes recibir mentoría y darla al mismo tiempo.</p>
            <div>
              <ButtonLink to="/comunidad/reunion" size="small">
                Buscar horario con alguien
              </ButtonLink>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

