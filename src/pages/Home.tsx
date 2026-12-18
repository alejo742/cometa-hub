import { Link } from 'react-router-dom';
import { useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { memberActions } from '../data/selectors';
import { hasDeadline } from '../domain/requests';
import { formatInZone } from '../domain/time';
import { ButtonLink, Pill, StatePill } from '../ui/components';
import { now as clockNow } from '../data/clock';

/** One thing: the next action. Everything else lives in the sidebar. */
export function Home() {
  const s = useAppState();
  const me = s.people.find((p) => p.id === ME)!;
  const actions = memberActions(s, ME, clockNow());
  const [next, after] = actions;

  if (!next)
    return (
      <section className="card green shadow next-action stack" aria-labelledby="next-title">
        <p className="greeting">Hola, {me.preferredName}</p>
        <h1 id="next-title" tabIndex={-1} data-page-title>
          Estás al día
        </h1>
        <div className="row">
          <ButtonLink to="/comunidad" kind="primary">
            Buscar una mentoría
          </ButtonLink>
        </div>
      </section>
    );

  const verb = next.assignment.state === 'changes_requested' ? 'Corregir' : next.assignment.state === 'in_progress' ? 'Continuar' : 'Empezar';
  return (
    <>
      <p className="greeting">Hola, {me.preferredName}. Esto es lo siguiente:</p>
      <section className="card green shadow next-action" aria-labelledby="next-title">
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
      </section>
      {after && (
        <p className="then">
          Después: <Link to={`/gestiones/${after.assignment.id}`}>{after.def.title}</Link>
          {actions.length > 2 && <span className="muted"> · y {actions.length - 2} más en Gestiones</span>}
        </p>
      )}
    </>
  );
}
