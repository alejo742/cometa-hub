import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useApp, useAppState } from '../app/AppContext';
import { api } from '../data/api';
import type { Therapist } from '../domain/types';
import { ME } from '../data/fixtures';
import { Button, Callout, EmptyState, Field, PageHead, Pill } from '../ui/components';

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
      <PageHead title="Asignaciones de bienestar" />
      {s.therapists.length === 0 ? (
        <EmptyState title="Aún no hay terapeutas">
          <Link to="/staff/bienestar/terapeutas">Agregar terapeutas</Link>
        </EmptyState>
      ) : (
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
                  onChange={async (e) => {
                    const r = await api.assignTherapist(p.id, e.target.value || null);
                    announce(r.ok ? 'Asignación actualizada.' : r.error);
                  }}
                >
                  <option value="">Sin asignar</option>
                  {s.therapists
                    .filter((t) => t.active || t.id === current)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TherapistForm({ initial, onDone }: { initial?: Therapist; onDone: () => void }) {
  const { announce } = useApp();
  const [name, setName] = useState(initial?.name ?? '');
  const [url, setUrl] = useState(initial?.bookingUrl ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const id = initial?.id ?? 'new';
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setError('');
        setBusy(true);
        const r = initial ? await api.updateTherapist(initial.id, { name, bookingUrl: url }) : await api.addTherapist(name, url);
        setBusy(false);
        if (!r.ok) return setError(r.error);
        announce(initial ? 'Cambios guardados.' : `${r.value.name} agregada/o.`);
        if (!initial) {
          setName('');
          setUrl('');
        }
        onDone();
      }}
    >
      <div className="field-grid">
        <Field id={`th-name-${id}`} label="Nombre">
          <input id={`th-name-${id}`} className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id={`th-url-${id}`} label="Enlace de su página de citas">
          <input id={`th-url-${id}`} className="input" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.app.google/…" />
        </Field>
      </div>
      {error && <Callout tone="error">{error}</Callout>}
      <div className="row">
        <Button kind="primary" type="submit" loading={busy}>
          {initial ? 'Guardar' : (
            <>
              <Plus size={18} aria-hidden="true" /> Agregar terapeuta
            </>
          )}
        </Button>
        {initial && <Button onClick={onDone}>Cancelar</Button>}
      </div>
    </form>
  );
}

/** Staff (wellbeing): the therapist list grows with the program. */
export function StaffTherapists() {
  const s = useAppState();
  const { announce } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  return (
    <div className="stack">
      <PageHead title="Terapeutas" />
      {s.therapists.length > 0 && (
        <ul className="rows">
          {s.therapists.map((t) => {
            const count = s.therapistAssignments.filter((a) => a.therapistId === t.id).length;
            return (
              <li key={t.id} className="stack" style={{ gap: 'var(--s-2)' }}>
                {editing === t.id ? (
                  <TherapistForm initial={t} onDone={() => setEditing(null)} />
                ) : (
                  <div className="row-item" style={{ alignItems: 'center' }}>
                    <span className="stack" style={{ gap: 2 }}>
                      <strong>
                        {t.name} {!t.active && <Pill tone="neutral">Inactiva/o</Pill>}
                      </strong>
                      <a className="small share-link ext-link" href={t.bookingUrl} target="_blank" rel="noreferrer noopener">
                        <span>{t.bookingUrl}</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                      <span className="small muted">
                        {count} {count === 1 ? 'persona asignada' : 'personas asignadas'}
                      </span>
                    </span>
                    <span className="row" style={{ gap: 'var(--s-2)' }}>
                      <Button size="small" onClick={() => setEditing(t.id)} aria-label={`Editar a ${t.name}`}>
                        Editar
                      </Button>
                      <Button
                        size="small"
                        kind="ghost"
                        onClick={async () => {
                          const r = await api.updateTherapist(t.id, { active: !t.active });
                          announce(r.ok ? (t.active ? 'Desactivada/o.' : 'Activada/o.') : r.error);
                        }}
                      >
                        {t.active ? 'Desactivar' : 'Activar'}
                      </Button>
                      {count === 0 && (
                        <Button
                          size="small"
                          kind="ghost"
                          aria-label={`Eliminar a ${t.name}`}
                          onClick={async () => {
                            const r = await api.removeTherapist(t.id);
                            if (!r.ok) return setError(r.error);
                            announce('Eliminada/o.');
                          }}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </Button>
                      )}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && <Callout tone="error">{error}</Callout>}
      <section className="stack add-section" aria-labelledby="add-th">
        <h2 id="add-th" className="field-title">
          Agregar terapeuta
        </h2>
        <TherapistForm onDone={() => undefined} />
      </section>
    </div>
  );
}
