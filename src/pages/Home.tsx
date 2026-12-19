import { Link } from 'react-router-dom';
import { Megaphone } from 'lucide-react';
import { useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { memberActions } from '../data/selectors';
import { hasDeadline } from '../domain/requests';
import { formatInZone } from '../domain/time';
import { ButtonLink, Pill, StatePill } from '../ui/components';
import { now as clockNow } from '../data/clock';
import { OpportunityCard, openOpportunities, opportunityStatus } from './Opportunities';

/** Two kinds of need: what's assigned to you, and help wanted that you can join. */
export function Home() {
  const s = useAppState();
  const me = s.people.find((p) => p.id === ME)!;
  const actions = memberActions(s, ME, clockNow());
  const [next, after] = actions;
  const call = s.mentorCalls.find((c) => c.state === 'open' && !s.mentorSignups.some((x) => x.callId === c.id && x.personId === ME));
  const opps = openOpportunities(s).filter((o) => !opportunityStatus(s, o, ME).joined && !opportunityStatus(s, o, ME).full);
  const shown = opps.slice(0, call ? 2 : 3);

  const verb = next?.assignment.state === 'changes_requested' ? 'Corregir' : next?.assignment.state === 'in_progress' ? 'Continuar' : 'Empezar';
  return (
    <>
      <p className="greeting">Hola, {me.preferredName}.</p>
      <section aria-labelledby="next-title">
        <h2 className="eyebrow home-label">Te necesitamos</h2>
        {next ? (
          <div className="card green shadow next-action">
            <span className="planet" aria-hidden="true" />
            <div className="row">
              <StatePill state={next.assignment.state} />
              {next.overdue && <Pill tone="warn">Venció</Pill>}
            </div>
            <h1 id="next-title" tabIndex={-1} data-page-title>
              {next.def.title}
            </h1>
            {hasDeadline(next.assignment) && (
              <p className="next-due">Vence el {formatInZone(next.assignment.dueAt, next.assignment.timeZone, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            )}
            <div className="row">
              <ButtonLink to={`/gestiones/${next.assignment.id}`} kind="primary">
                {verb}
              </ButtonLink>
            </div>
          </div>
        ) : (
          <div className="card green shadow next-action">
            <h1 id="next-title" tabIndex={-1} data-page-title>
              Estás al día
            </h1>
          </div>
        )}
        {after && (
          <p className="then">
            Después: <Link to={`/gestiones/${after.assignment.id}`}>{after.def.title}</Link>
            {actions.length > 2 && <span className="muted"> · y {actions.length - 2} más en Gestiones</span>}
          </p>
        )}
      </section>

      {(shown.length > 0 || call) && (
        <section className="home-section" aria-labelledby="opps">
          <div className="home-section-head">
            <h2 id="opps" className="eyebrow home-label">
              Oportunidades
            </h2>
            <Link to="/oportunidades" className="small">
              Ver todas
            </Link>
          </div>
          <ul className="opp-grid list">
            {call && (
              <li>
                <Link to="/comunidad/convocatoria" className="card card-link stack opp-card">
                  <span className="row" style={{ gap: 'var(--s-1)' }}>
                    <span className="tag">Mentoría</span>
                  </span>
                  <strong className="opp-title">{call.title}: sé mentor/a</strong>
                  <span className="opp-meta small">
                    <span>
                      <Megaphone size={14} aria-hidden="true" /> Hasta el {formatInZone(Date.parse(`${call.closesOn}T12:00:00Z`), 'UTC', { day: 'numeric', month: 'long' })}
                    </span>
                  </span>
                </Link>
              </li>
            )}
            {shown.map((o) => (
              <OpportunityCard key={o.id} o={o} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
