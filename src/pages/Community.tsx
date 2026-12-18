import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CalendarPlus } from 'lucide-react';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { personName } from '../data/selectors';
import { formatInZone, zoneLabel } from '../domain/time';
import type { MeetingRequest, MentorPair } from '../domain/types';
import { Avatar, Button, ButtonLink, Callout, EmptyState, Field, PageHead, Pill } from '../ui/components';

const MEETING_LABEL: Record<MeetingRequest['state'], string> = { proposed: 'Propuesta enviada', confirmed: 'Confirmada', declined: 'No pudo', cancelled: 'Retirada' };
const MEETING_TONE = { proposed: 'waiting', confirmed: 'done', declined: 'neutral', cancelled: 'neutral' } as const;

function PairRow({ pair, other }: { pair: MentorPair; other: string }) {
  const s = useAppState();
  const person = s.people.find((p) => p.id === other)!;
  return (
    <li className="row-item" style={{ alignItems: 'center' }}>
      <span className="row" style={{ gap: 'var(--s-3)', flexWrap: 'nowrap' }}>
        <Avatar person={person} />
        <span className="stack" style={{ gap: 2 }}>
          <strong>{person.preferredName}</strong>
          <span className="small muted">
            {pair.topic} · {person.currentCity}
          </span>
        </span>
      </span>
      <ButtonLink to={`/comunidad/reunion?con=${other}&par=${pair.id}`} size="small">
        <CalendarPlus size={16} aria-hidden="true" /> Agendar
      </ButtonLink>
    </li>
  );
}

/** Mis mentorías: who accompanies me, whom I accompany, and our meetings. */
export function Community() {
  const s = useAppState();
  const { announce } = useApp();
  const me = s.people.find((p) => p.id === ME)!;
  const mentors = s.mentorPairs.filter((p) => p.menteeId === ME);
  const mentees = s.mentorPairs.filter((p) => p.mentorId === ME);
  const meetings = s.meetingRequests.filter((m) => m.participantIds.includes(ME)).sort((a, b) => a.proposedSlot.start - b.proposedSlot.start);
  const openCall = s.mentorCalls.find((c) => c.state === 'open');
  const signedUp = openCall && s.mentorSignups.some((x) => x.callId === openCall.id && x.personId === ME);

  return (
    <div className="stack">
      <PageHead title="Mis mentorías" />
      {mentors.length === 0 && mentees.length === 0 && <EmptyState title="Aún no tienes mentorías asignadas" />}
      {mentors.length > 0 && (
        <section className="stack" aria-labelledby="my-mentors">
          <h2 id="my-mentors" className="field-title">
            Te acompañan
          </h2>
          <ul className="rows">
            {mentors.map((p) => (
              <PairRow key={p.id} pair={p} other={p.mentorId} />
            ))}
          </ul>
        </section>
      )}
      {mentees.length > 0 && (
        <section className="stack" aria-labelledby="my-mentees">
          <h2 id="my-mentees" className="field-title">
            Acompañas
          </h2>
          <ul className="rows">
            {mentees.map((p) => (
              <PairRow key={p.id} pair={p} other={p.menteeId} />
            ))}
          </ul>
        </section>
      )}
      {openCall && !signedUp && (
        <Callout title={`${openCall.title}: convocatoria abierta`}>
          <Link to="/comunidad/convocatoria">Inscribirme como mentor/a</Link>
        </Callout>
      )}
      {meetings.length > 0 && (
        <section className="stack" aria-labelledby="meetings">
          <h2 id="meetings" className="field-title">
            Reuniones
          </h2>
          <ul className="rows">
            {meetings.map((m) => {
              const others = m.participantIds.filter((p) => p !== ME).map((p) => personName(s, p));
              return (
                <li key={m.id} className="stack" style={{ gap: 'var(--s-2)' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong>
                      {others.join(', ')} · {m.title}
                    </strong>
                    <Pill tone={MEETING_TONE[m.state]}>{MEETING_LABEL[m.state]}</Pill>
                  </div>
                  <p className="small row" style={{ gap: 6 }}>
                    <CalendarClock size={16} aria-hidden="true" />
                    {formatInZone(m.proposedSlot.start, me.timeZone)} ({zoneLabel(me.timeZone)})
                  </p>
                  {m.state === 'proposed' && (
                    <div className="row">
                      <Button
                        size="small"
                        kind="ghost"
                        onClick={() => {
                          const r = repo.simulateMeetingReply(m.id);
                          if (r.ok) announce(r.value.state === 'confirmed' ? `${others[0]} aceptó.` : `${others[0]} no puede en ese horario.`);
                        }}
                      >
                        Simular respuesta de {others[0]}
                      </Button>
                      <Button size="small" kind="ghost" onClick={() => repo.cancelMeeting(m.id)}>
                        Retirar
                      </Button>
                    </div>
                  )}
                  {m.state === 'declined' && (
                    <div>
                      <ButtonLink to={`/comunidad/reunion?con=${m.participantIds.find((p) => p !== ME)}${m.pairId ? `&par=${m.pairId}` : ''}`} size="small">
                        Proponer otro horario
                      </ButtonLink>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Convocatoria: sign up as a mentor for the open call (1 or 2 mentees). */
export function MentorCallPage() {
  const s = useAppState();
  const { announce } = useApp();
  const call = s.mentorCalls.find((c) => c.state === 'open');
  const mine = call && s.mentorSignups.find((x) => x.callId === call.id && x.personId === ME);
  const [topics, setTopics] = useState<string[]>(mine?.topics ?? []);
  const [max, setMax] = useState<1 | 2>(mine?.maxMentees ?? 1);
  const [note, setNote] = useState(mine?.note ?? '');
  const [editing, setEditing] = useState(!mine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!call) return <EmptyState title="No hay convocatorias abiertas" level="h1" />;
  const assigned = s.mentorPairs.filter((p) => p.callId === call.id && p.mentorId === ME);

  return (
    <div className="stack">
      <PageHead title={call.title} meta={<span>Cierra el {formatInZone(Date.parse(`${call.closesOn}T12:00:00Z`), 'UTC', { day: 'numeric', month: 'long' })}</span>} />
      {mine && !editing ? (
        <div className="stack">
          <Callout tone="ok" title="Estás inscrita/o">
            <p>
              {mine.topics.join(', ')} · hasta {mine.maxMentees} {mine.maxMentees === 1 ? 'mentee' : 'mentees'}
            </p>
            {assigned.length > 0 && <p>Te asignaron: {assigned.map((p) => personName(s, p.menteeId)).join(', ')}</p>}
          </Callout>
          <div className="row">
            <Button onClick={() => setEditing(true)}>Editar</Button>
            {assigned.length === 0 && (
              <Button
                kind="ghost"
                onClick={() => {
                  const r = repo.withdrawMentorSignup(mine.id);
                  if (!r.ok) return setError(r.error);
                  setTopics([]);
                  setNote('');
                  setEditing(true);
                  announce('Retiraste tu inscripción.');
                }}
              >
                Retirar inscripción
              </Button>
            )}
          </div>
          {error && <Callout tone="error">{error}</Callout>}
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            setBusy(true);
            await simulateLatency(300);
            const r = repo.signUpAsMentor(call.id, ME, topics, max, note);
            setBusy(false);
            if (!r.ok) return setError(r.error);
            setEditing(false);
            announce('Inscripción guardada.');
          }}
        >
          <fieldset>
            <legend className="field-title">Temas en los que puedes ayudar</legend>
            <div className="choice-grid">
              {call.topics.map((t) => (
                <label key={t} className="checkbox-row">
                  <input type="checkbox" checked={topics.includes(t)} onChange={(e) => setTopics(e.target.checked ? [...topics, t] : topics.filter((x) => x !== t))} />
                  {t}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="choices">
            <legend className="field-title">¿A cuántas personas puedes acompañar?</legend>
            {([1, 2] as const).map((n) => (
              <label key={n} className="checkbox-row">
                <input type="radio" name="max" checked={max === n} onChange={() => setMax(n)} />
                {n === 1 ? '1 persona' : '2 personas'}
              </label>
            ))}
          </fieldset>
          <Field id="note" label="Algo que el equipo deba saber (opcional)">
            <textarea id="note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <Callout tone="error">{error}</Callout>}
          <div className="row">
            <Button kind="primary" type="submit" loading={busy}>
              {mine ? 'Guardar cambios' : 'Inscribirme'}
            </Button>
            {mine && <Button onClick={() => setEditing(false)}>Cancelar</Button>}
          </div>
        </form>
      )}
    </div>
  );
}
