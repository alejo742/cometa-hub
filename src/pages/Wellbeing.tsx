import { CalendarPlus } from 'lucide-react';
import { repo, useApp, useAppState } from '../app/AppContext';
import { ME } from '../data/fixtures';
import { EmptyState, PageHead } from '../ui/components';

/** Member: book with your assigned therapist on their own booking page. Only you see this. */
export function Wellbeing() {
  const s = useAppState();
  const a = s.therapistAssignments.find((x) => x.personId === ME);
  const th = a && s.therapists.find((t) => t.id === a.therapistId);
  if (!th) return <EmptyState title="Aún no tienes terapeuta asignado/a" level="h1" />;
  return (
    <div className="stack">
      <PageHead title="Bienestar" />
      <section className="card stack" aria-labelledby="th-name">
        <p className="small muted">Tu terapeuta</p>
        <h2 id="th-name" className="field-title" style={{ fontSize: '1.4rem' }}>
          {th.name}
        </h2>
        <div>
          <a className="btn btn-primary" href={th.bookingUrl} target="_blank" rel="noreferrer noopener">
            <CalendarPlus size={18} aria-hidden="true" /> Agendar una sesión
          </a>
        </div>
      </section>
    </div>
  );
}

/** Staff (wellbeing): who is assigned to which therapist. */
export function StaffWellbeing() {
  const s = useAppState();
  const { announce } = useApp();
  const members = s.people.filter((p) => p.lifecycle !== 'staff');
  return (
    <div className="stack">
      <PageHead title="Bienestar" />
      <ul className="rows">
        {members.map((p) => {
          const current = s.therapistAssignments.find((a) => a.personId === p.id)?.therapistId ?? '';
          return (
            <li key={p.id} className="row-item" style={{ alignItems: 'center' }}>
              <label htmlFor={`th-${p.id}`}>
                <strong>{p.preferredName}</strong>
              </label>
              <select
                id={`th-${p.id}`}
                className="select"
                value={current}
                onChange={(e) => {
                  const r = repo.assignTherapist(p.id, e.target.value || null);
                  announce(r.ok ? 'Asignación actualizada.' : r.error);
                }}
              >
                <option value="">Sin asignar</option>
                {s.therapists.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
