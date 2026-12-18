import { Link } from 'react-router-dom';
import { useAppState } from '../app/AppContext';
import { ME, communityItem } from '../data/fixtures';
import { latestRevision, memberActions, personName } from '../data/selectors';
import { formatInZone, zoneLabel } from '../domain/time';
import { ButtonLink, Pill, StatePill } from '../ui/components';
import { now as clockNow } from '../data/clock';

const NOW = clockNow;

function dueText(dueAt: number, tz: string) {
  return `${formatInZone(dueAt, tz, { weekday: 'long', day: 'numeric', month: 'long' })}, ${formatInZone(dueAt, tz, { hour: '2-digit', minute: '2-digit' })} (${zoneLabel(tz)})`;
}

export function Home() {
  const s = useAppState();
  const me = s.people.find((p) => p.id === ME)!;
  const actions = memberActions(s, ME, NOW());
  const next = actions[0];
  const rest = actions.slice(1);

  const meetings = s.meetingRequests
    .filter((m) => m.participantIds.includes(ME) && (m.state === 'confirmed' || m.state === 'proposed'))
    .sort((a, b) => a.proposedSlot.start - b.proposedSlot.start);

  const recent = s.assignments
    .filter((a) => a.personId === ME)
    .flatMap((a) => {
      const def = s.requestDefinitions.find((d) => d.id === a.requestId)!;
      const rev = latestRevision(s.submissions.find((x) => x.assignmentId === a.id));
      const last = a.history[a.history.length - 1];
      return last ? [{ a, def, rev, last }] : [];
    })
    .sort((x, y) => y.last.at - x.last.at)
    .slice(0, 3);

  const nextResource = next ? s.resources.find((r) => next.def.resourceIds.includes(r.id)) : undefined;
  const booking = s.restrictedBookings.find((b) => b.personId === ME);

  return (
    <div className="stack-lg">
      <section className="home-hero" aria-labelledby="greet">
        <div>
          <p className="eyebrow">Mi espacio</p>
          <h1 id="greet" className="greeting" tabIndex={-1} data-page-title>
            Hola,
            <br />
            <span className="accent">{me.preferredName}</span>
          </h1>
          <p className="greeting-sub">
            {actions.length === 0
              ? 'No tienes nada pendiente. Buen momento para conversar con alguien de la comunidad.'
              : actions.length === 1
                ? 'Esto tienes pendiente: una cosa.'
                : `Esto tienes pendiente: ${actions.length} cosas, en orden.`}
          </p>

          {next ? (
            <article className="card green shadow next-action" aria-labelledby="next-title">
              <span className="planet" aria-hidden="true" />
              <div className="row">
                <p className="eyebrow">Lo siguiente</p>
                <StatePill state={next.assignment.state} />
                {next.overdue && <Pill tone="warn">Venció</Pill>}
              </div>
              <h2 id="next-title">{next.def.title}</h2>
              {next.assignment.state === 'changes_requested' && <p style={{ fontWeight: 700 }}>Te pidieron un cambio. Tu envío anterior se conserva.</p>}
              <p>{next.def.description}</p>
              <p className="small" style={{ marginTop: 'var(--s-2)' }}>
                Vence el {dueText(next.assignment.dueAt, next.assignment.timeZone)}
              </p>
              <div className="row" style={{ marginTop: 'var(--s-4)' }}>
                <ButtonLink to={`/gestiones/${next.assignment.id}`} kind="primary">
                  {next.assignment.state === 'in_progress' ? 'Continuar' : next.assignment.state === 'changes_requested' ? 'Revisar el cambio' : 'Empezar'}
                </ButtonLink>
                {nextResource && (
                  <Link to={`/recursos/${nextResource.id}`} className="btn btn-ghost">
                    Leer: {nextResource.versions.at(-1)?.title}
                  </Link>
                )}
              </div>
            </article>
          ) : (
            <article className="card green shadow next-action">
              <h2>Todo al día</h2>
              <p>Cuando haya algo nuevo, aparecerá aquí con su fecha.</p>
            </article>
          )}
        </div>

        <div className="stack">
          {rest.length > 0 && (
            <section className="card" aria-labelledby="after">
              <h2 id="after" className="section-title">
                Después
              </h2>
              <ol className="action-list">
                {rest.map(({ assignment, def, overdue }) => (
                  <li key={assignment.id}>
                    <div>
                      <Link to={`/gestiones/${assignment.id}`}>{def.title}</Link>
                      <div className="row small" style={{ marginTop: 'var(--s-1)' }}>
                        <StatePill state={assignment.state} />
                        {overdue && <Pill tone="warn">Venció</Pill>}
                        {def.responseRequired && !def.attendanceRequired && def.kind === 'response' && <span className="muted">Respuesta obligatoria · asistencia opcional</span>}
                      </div>
                      <p className="small muted">Vence {formatInZone(assignment.dueAt, assignment.timeZone, { day: 'numeric', month: 'short' })}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="card" aria-labelledby="meet">
            <h2 id="meet" className="section-title">
              Próximas reuniones
            </h2>
            {meetings.length === 0 ? (
              <p className="muted">No tienes reuniones próximas.</p>
            ) : (
              <ul className="list">
                {meetings.map((m) => {
                  const other = m.participantIds.find((p) => p !== ME)!;
                  const otherTz = s.people.find((p) => p.id === other)!.timeZone;
                  return (
                    <li key={m.id} className="stack" style={{ gap: 'var(--s-1)' }}>
                      <div className="row">
                        <strong>{m.title}</strong>
                        <Pill tone={m.state === 'confirmed' ? 'done' : 'waiting'}>{m.state === 'confirmed' ? 'Confirmada' : 'Propuesta, sin confirmar'}</Pill>
                      </div>
                      <span className="small">
                        Con {personName(s, other)} · {formatInZone(m.proposedSlot.start, me.timeZone)} ({zoneLabel(me.timeZone)}) ·{' '}
                        {formatInZone(m.proposedSlot.start, otherTz, { hour: '2-digit', minute: '2-digit' })} para {personName(s, other)} ({zoneLabel(otherTz)})
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {booking && (
              <p className="small" style={{ marginTop: 'var(--s-3)' }}>
                <Link to={`/recursos/${booking.bookingResourceId}`}>{booking.label}</Link> <span className="muted">· solo tú lo ves</span>
              </p>
            )}
          </section>

          <Link to={communityItem.link} className="card pink card-link">
            <p className="eyebrow">De la comunidad</p>
            <h2 id="comm-title" style={{ margin: 'var(--s-2) 0' }}>
              {communityItem.title}
            </h2>
            <p>{communityItem.body}</p>
          </Link>

          <section className="card" aria-labelledby="recent">
            <h2 id="recent" className="section-title">
              Confirmaciones recientes
            </h2>
            {recent.length === 0 ? (
              <p className="muted">Aquí verás lo que enviaste y lo que te respondieron.</p>
            ) : (
              <ul className="list">
                {recent.map(({ a, def, rev, last }) => (
                  <li key={a.id} className="recent-item">
                    <Link to={`/gestiones/${a.id}`}>{def.title}</Link>
                    <span className="row small" style={{ gap: 'var(--s-2)' }}>
                      <StatePill state={a.state} />
                      {rev && <span className="mono">{rev.reference}</span>}
                      <span className="muted">{formatInZone(last.at, me.timeZone, { day: 'numeric', month: 'short' })}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
