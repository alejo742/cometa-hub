import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useAppState } from '../../app/AppContext';
import { ME } from '../../data/fixtures';
import { latestRevision } from '../../data/selectors';
import { isAwaitingMember, isAwaitingStaff, isOverdue } from '../../domain/requests';
import { formatInZone, zoneLabel } from '../../domain/time';
import { EmptyState, FilterTokens, PageHead, Pill, StatePill } from '../../ui/components';
import { now as clockNow } from '../../data/clock';

type Tab = 'todo' | 'waiting' | 'done';

export function RequestsList() {
  const s = useAppState();
  const [tab, setTab] = useState<Tab>('todo');
  const mine = s.assignments.filter((a) => a.personId === ME);
  const groups: Record<Tab, typeof mine> = {
    todo: mine.filter((a) => isAwaitingMember(a.state)).sort((a, b) => a.dueAt - b.dueAt),
    waiting: mine.filter((a) => isAwaitingStaff(a.state)),
    done: mine.filter((a) => !isAwaitingMember(a.state) && !isAwaitingStaff(a.state)),
  };
  const list = groups[tab];
  return (
    <>
      <PageHead eyebrow="Mis gestiones" title="Lo que pediste y lo que te piden" lede="Cada solicitud guarda tus borradores, tus envíos y lo que te respondieron." />
      <div className="stack">
        <FilterTokens
          label="Filtrar gestiones"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'todo', label: `Por hacer (${groups.todo.length})` },
            { value: 'waiting', label: `En revisión (${groups.waiting.length})` },
            { value: 'done', label: `Resueltas (${groups.done.length})` },
          ]}
        />
        {list.length === 0 ? (
          <EmptyState title={tab === 'todo' ? 'Nada por hacer' : tab === 'waiting' ? 'Nada en revisión' : 'Aún nada resuelto'}>
            {tab === 'todo' ? 'Estás al día. Lo nuevo aparecerá aquí.' : 'Cuando envíes algo, lo verás aquí con su referencia.'}
          </EmptyState>
        ) : (
          <ul className="list">
            {list.map((a) => {
              const def = s.requestDefinitions.find((d) => d.id === a.requestId)!;
              const rev = latestRevision(s.submissions.find((x) => x.assignmentId === a.id));
              const draft = s.submissions.find((x) => x.assignmentId === a.id)?.draft;
              return (
                <li key={a.id}>
                  <Link to={`/gestiones/${a.id}`} className="card card-link request-row">
                    <div className="stack" style={{ gap: 'var(--s-1)' }}>
                      <strong style={{ fontSize: '1.1rem' }}>{def.title}</strong>
                      <span className="small muted">
                        {isAwaitingMember(a.state)
                          ? `Vence ${formatInZone(a.dueAt, a.timeZone, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} (${zoneLabel(a.timeZone)})`
                          : a.basis
                            ? `Motivo: ${a.basis}`
                            : rev
                              ? `Referencia ${rev.reference}`
                              : ''}
                      </span>
                      {draft && <span className="small">Borrador guardado</span>}
                    </div>
                    <div className="row">
                      {isOverdue(a, clockNow()) && <Pill tone="warn">Venció</Pill>}
                      <StatePill state={a.state} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
