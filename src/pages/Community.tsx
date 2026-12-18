import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { personName } from '../data/selectors';
import type { MentorOffer } from '../domain/types';
import { formatInZone, zoneLabel } from '../domain/time';
import { Avatar, Button, Callout, EmptyState, Field, PageHead, Pill } from '../ui/components';
import { CalendarClock, Sparkles } from 'lucide-react';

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
      {overlap.length > 0 && (
        <p className="small match">
          <Sparkles size={14} aria-hidden="true" /> En común: {overlap.join(', ')}
        </p>
      )}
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
          >
            {open ? 'Cerrar' : 'Pedir ayuda'}
          </Button>
        )}
      </div>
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
            announce(`Solicitud enviada a ${person.preferredName}. Elige un horario.`);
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
          <Field id={`goal-${offer.id}`} label="¿Qué necesitas?" error={error && !goal.trim() ? error : undefined}>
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
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const topicParam = params.get('tema') ?? 'todos';
  const profile = s.profiles.find((p) => p.personId === ME)!;
  const offers = s.mentorOffers.filter((o) => o.personId !== ME);
  const allTopics = useMemo(() => [...new Set(offers.flatMap((o) => o.topics))].sort(), [offers]);
  const filtered = offers.filter((o) => {
    const person = s.people.find((p) => p.id === o.personId)!;
    const hay = `${person.preferredName} ${o.headline} ${o.topics.join(' ')} ${o.highlights.join(' ')}`.toLowerCase();
    return (topicParam === 'todos' || o.topics.includes(topicParam)) && (!query.trim() || hay.includes(query.trim().toLowerCase()));
  });

  return (
    <div className="stack">
      <PageHead title="Mentorías" />
      <div className="field-grid filters">
        <Field id="q" label="Buscar">
          <input id="q" className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tema, experiencia o nombre" />
        </Field>
        <Field id="tema" label="Tema">
          <select id="tema" className="select" value={topicParam} onChange={(e) => setParams(e.target.value === 'todos' ? {} : { tema: e.target.value }, { replace: true })}>
            <option value="todos">Todos</option>
            {allTopics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      {filtered.length === 0 ? (
        <EmptyState title="Nadie con ese tema todavía" />
      ) : (
        <ul className="mentor-grid list" aria-live="polite">
          {filtered.map((o) => (
            <MentorCard key={o.id} offer={o} myTopics={profile.topics} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function MyMentorRequests() {
  const s = useAppState();
  const { announce } = useApp();
  const me = s.people.find((p) => p.id === ME)!;
  const myRequests = s.mentorshipRequests.filter((r) => r.requesterId === ME);
  const myOffer = s.mentorOffers.find((o) => o.personId === ME);
  return (
    <div className="stack">
      <PageHead title="Mis solicitudes" />
      {myRequests.length === 0 ? (
        <EmptyState title="Aún no pediste mentoría">
          <Link to="/comunidad">Ver mentorías</Link>
        </EmptyState>
      ) : (
        <ul className="rows">
          {myRequests.map((r) => {
            const offer = s.mentorOffers.find((o) => o.id === r.offerId)!;
            const meeting = r.meetingRequestId ? s.meetingRequests.find((m) => m.id === r.meetingRequestId) : undefined;
            const name = personName(s, offer.personId);
            return (
              <li key={r.id} className="stack" style={{ gap: 'var(--s-2)' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong>
                    {name} · {r.topic}
                  </strong>
                  <Pill tone={MR_TONE[r.state]}>{MR_LABEL[r.state]}</Pill>
                </div>
                {meeting ? (
                  <p className="small row" style={{ gap: 6 }}>
                    <CalendarClock size={16} aria-hidden="true" />
                    {formatInZone(meeting.proposedSlot.start, me.timeZone)} ({zoneLabel(me.timeZone)}) ·{' '}
                    {meeting.state === 'confirmed' ? 'confirmado' : meeting.state === 'proposed' ? 'propuesto' : meeting.state === 'declined' ? 'no aceptado' : 'cancelado'}
                  </p>
                ) : (
                  r.state === 'requested' && (
                    <Link to={`/comunidad/reunion?solicitud=${r.id}`} className="small">
                      Proponer un horario
                    </Link>
                  )
                )}
                {r.state === 'requested' && (
                  <div>
                    <Button
                      size="small"
                      kind="ghost"
                      onClick={() => {
                        const res = repo.simulateMentorReply(r.id);
                        if (res.ok) announce(res.value.state === 'accepted' ? `${name} aceptó.` : `${name} no puede esta vez.`);
                      }}
                    >
                      Simular respuesta de {name}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {myOffer && (
        <p className="small muted">
          Tú también ofreces mentoría en {myOffer.topics.join(', ')} · {myOffer.activeMentees} de {myOffer.capacity} cupos
        </p>
      )}
    </div>
  );
}
