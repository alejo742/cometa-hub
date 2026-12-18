import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME, graduationYears } from '../data/fixtures';
import { newId } from '../data/repository';
import type { Experience, ExperienceKind, ProposedProfileChange } from '../domain/types';
import { formatInZone } from '../domain/time';
import { Button, Callout, CheckIcon, Field, PageHead, Pill, SimBadge } from '../ui/components';
import { api } from '../data/api';

const KIND_LABEL: Record<ExperienceKind, string> = { work: 'Trabajo', research: 'Investigación', project: 'Proyecto', volunteering: 'Voluntariado' };
const BASIS_LABEL = { cometa_funded: 'Becaria/o Cometa', university_aid: 'Ayuda financiera universitaria', alumni: 'Alumni' } as const;

function monthLabel(m?: string) {
  if (!m) return 'actualidad';
  const [y, mm] = m.split('-').map(Number);
  return new Intl.DateTimeFormat('es-PE', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, mm - 1, 1));
}

function ExperienceForm({ initial, onDone }: { initial?: Experience; onDone: () => void }) {
  const { announce } = useApp();
  const [exp, setExp] = useState<Experience>(
    initial ?? { id: newId('exp'), kind: 'research', title: '', organization: '', startMonth: '', description: '', source: 'manual' },
  );
  const [error, setError] = useState('');
  const set = (patch: Partial<Experience>) => setExp((e) => ({ ...e, ...patch }));
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api.upsertExperience(ME, { ...exp, endMonth: exp.endMonth || undefined });
        if (!r.ok) return setError(r.error);
        announce('Experiencia guardada en tu trayectoria.');
        onDone();
      }}
    >
      <h3>{initial ? 'Editar experiencia' : 'Agregar experiencia'}</h3>
      <div className="field-grid">
        <Field id="exp-kind" label="Tipo">
          <select id="exp-kind" className="select" value={exp.kind} onChange={(e) => set({ kind: e.target.value as ExperienceKind })}>
            {Object.entries(KIND_LABEL).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field id="exp-title" label="Título o rol">
          <input id="exp-title" className="input" value={exp.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field id="exp-org" label="Organización">
          <input id="exp-org" className="input" value={exp.organization} onChange={(e) => set({ organization: e.target.value })} />
        </Field>
        <Field id="exp-start" label="Inicio" hint="Mes y año">
          <input id="exp-start" className="input" type="month" value={exp.startMonth} onChange={(e) => set({ startMonth: e.target.value })} />
        </Field>
        <Field id="exp-end" label="Fin" hint="Déjalo vacío si sigue en curso">
          <input id="exp-end" className="input" type="month" value={exp.endMonth ?? ''} onChange={(e) => set({ endMonth: e.target.value })} />
        </Field>
      </div>
      <Field id="exp-desc" label="Qué hiciste">
        <textarea id="exp-desc" className="textarea" value={exp.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      {error && <Callout tone="error">{error}</Callout>}
      <div className="row">
        <Button kind="primary" type="submit">
          Guardar experiencia
        </Button>
        <Button onClick={onDone}>Cancelar</Button>
      </div>
    </form>
  );
}

function ProposedChangeCard({ change }: { change: ProposedProfileChange }) {
  const s = useAppState();
  const { announce, variant } = useApp();
  const [error, setError] = useState('');
  const isAdd = change.kind === 'add-experience';
  const proposedExp = isAdd ? (change.proposed as Experience) : undefined;
  const [startMonth, setStartMonth] = useState(proposedExp?.startMonth ?? '');
  const target = change.targetExperienceId ? s.profiles.find((p) => p.personId === ME)?.experiences.find((e) => e.id === change.targetExperienceId) : undefined;
  const animate = variant('taskSettle') !== 'off';

  const decide = async (d: 'accepted' | 'rejected') => {
    const r = await api.decideCvChange(ME, change.id, d, proposedExp ? { ...proposedExp, startMonth } : undefined);
    if (!r.ok) return setError(r.error);
    announce(d === 'accepted' ? 'Cambio aceptado.' : 'Cambio rechazado. Se conserva el valor original.');
  };

  const label = isAdd ? `Nueva experiencia: ${proposedExp!.title}` : change.kind === 'update-bio' ? 'Bio' : `${target?.title ?? 'Experiencia'} · título`;

  return (
    <li className={`card stack ${change.state !== 'pending' && animate ? 'settle' : ''}`} aria-label={label}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>{label}</strong>
        <div className="row">
          <SimBadge />
          <Pill tone={change.confidence === 'alta' ? 'done' : change.confidence === 'media' ? 'waiting' : 'warn'}>Confianza {change.confidence}</Pill>
          {change.state !== 'pending' && <Pill tone={change.state === 'accepted' ? 'done' : 'neutral'}>{change.state === 'accepted' ? 'Aceptado' : 'Rechazado'}</Pill>}
        </div>
      </div>
      <div className="diff diff-enter">
        <div className="before">
          <p className="eyebrow">Ahora</p>
          <p>{isAdd ? '— (no existe)' : change.original}</p>
        </div>
        <div className="after">
          <p className="eyebrow">Propuesto</p>
          {isAdd ? (
            <div className="small stack" style={{ gap: 2 }}>
              <span>
                <strong>{proposedExp!.title}</strong> · {proposedExp!.organization}
              </span>
              <span>
                {KIND_LABEL[proposedExp!.kind]} · {proposedExp!.startMonth ? `${monthLabel(proposedExp!.startMonth)} – ${monthLabel(proposedExp!.endMonth)}` : 'Fecha no encontrada'}
              </span>
              <span>{proposedExp!.description}</span>
            </div>
          ) : (
            <p>{change.proposed as string}</p>
          )}
        </div>
      </div>
      <p className="provenance">{change.provenance}</p>
      {change.state === 'pending' && isAdd && !proposedExp!.startMonth && (
        <Field id={`start-${change.id}`} label="Completa el mes de inicio para aceptar" hint="La simulación no encontró la fecha y no la inventa.">
          <input id={`start-${change.id}`} className="input" type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
        </Field>
      )}
      {error && <Callout tone="error">{error}</Callout>}
      {change.state === 'pending' && (
        <div className="row">
          <Button kind="primary" size="small" onClick={() => decide('accepted')}>
            Aceptar
          </Button>
          <Button size="small" onClick={() => decide('rejected')}>
            Rechazar y conservar lo actual
          </Button>
        </div>
      )}
    </li>
  );
}

export function Trajectory() {
  const s = useAppState();
  const { announce, variant } = useApp();
  const profile = s.profiles.find((p) => p.personId === ME)!;
  const me = s.people.find((p) => p.id === ME)!;
  const membership = s.memberships.find((m) => m.personId === ME)!;
  const assignment = s.assignments.find((a) => a.personId === ME && a.requestId === 'req-tray')!;
  const snapshots = s.profileSnapshots.filter((x) => x.personId === ME);
  const thisSnap = snapshots.find((x) => x.assignmentId === assignment.id);
  const [editing, setEditing] = useState<Experience | 'new' | null>(null);
  const [bio, setBio] = useState(profile.bio);
  // Keep the editor in sync when an accepted CV change updates the stored bio.
  useEffect(() => setBio(profile.bio), [profile.bio]);
  const [extracting, setExtracting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newId('idem'));
  const pending = s.cvProposals.filter((c) => c.state === 'pending').length;

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Mi trayectoria" title="Tu historia, al día" lede="Mantén tu educación y experiencia en un solo lugar. En cada periodo de reporte solo revisas cambios y confirmas una foto fechada." />

      <div className="split">
        <div className="stack-lg">
          <section className="card stack" aria-labelledby="about">
            <h2 id="about" className="section-title">
              Sobre ti
            </h2>
            <dl className="kv">
              <dt>Comunidad</dt>
              <dd>
                {membership.program} · {BASIS_LABEL[membership.basis]}
              </dd>
              <dt>Cohorte del programa</dt>
              <dd>{membership.cohort}</dd>
              <dt>Graduación universitaria</dt>
              <dd>{graduationYears[ME]} (distinto de la cohorte)</dd>
              <dt>Ciudad y zona</dt>
              <dd>
                {me.currentCity} · {me.timeZone}
              </dd>
            </dl>
            <Field id="bio" label="Bio" hint={profile.peerVisible.bio ? 'Visible para la comunidad' : 'Solo tú y el equipo asignado'}>
              <textarea id="bio" className="textarea" value={bio} onChange={(e) => setBio(e.target.value)} />
            </Field>
            <div className="row">
              <Button
                size="small"
                disabled={bio === profile.bio}
                onClick={async () => {
                  const r = await api.updateProfile(ME, { bio });
                  announce(r.ok ? 'Bio guardada.' : r.error);
                }}
              >
                Guardar bio
              </Button>
              <label className="checkbox-row small">
                <input type="checkbox" checked={profile.peerVisible.experiences} onChange={(e) => void api.updateProfile(ME, { peerVisible: { ...profile.peerVisible, experiences: e.target.checked } })} />
                Mostrar mi experiencia a la comunidad
              </label>
            </div>
          </section>

          <section className="card stack" aria-labelledby="edu">
            <h2 id="edu" className="section-title">
              Educación
            </h2>
            <ul className="list">
              {profile.education.map((e) => (
                <li key={e.id}>
                  <strong>{e.institution}</strong> · {e.program}, {e.major}
                  <p className="small muted">
                    Calendario por {e.calendar} · {e.endedOn ? `terminó ${e.endedOn.slice(0, 4)}` : `graduación prevista ${e.expectedGraduationYear}`}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <section className="card stack" aria-labelledby="exp">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 id="exp" className="section-title" style={{ margin: 0 }}>
                Experiencia
              </h2>
              {!editing && (
                <Button size="small" kind="primary" onClick={() => setEditing('new')}>
                  Agregar experiencia
                </Button>
              )}
            </div>
            {editing && <ExperienceForm initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
            <ul className="list">
              {profile.experiences.map((e) => (
                <li key={e.id} className="card-flat">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <div>
                      <strong>{e.title}</strong> · {e.organization}
                      <p className="small muted">
                        {KIND_LABEL[e.kind]} · {monthLabel(e.startMonth)} – {monthLabel(e.endMonth)}
                        {e.source === 'cv-simulated' ? ' · aceptado desde CV (simulación)' : ''}
                      </p>
                    </div>
                    <Button size="small" kind="ghost" onClick={() => setEditing(e)} aria-label={`Editar ${e.title}`}>
                      Editar
                    </Button>
                  </div>
                  <p className="small">{e.description}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="card stack" aria-labelledby="cv">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 id="cv" className="section-title" style={{ margin: 0 }}>
                Cambios desde tu CV
              </h2>
              <SimBadge />
            </div>
            {!s.cvReviewStarted ? (
              <>
                <p>Simulamos leer un CV de ejemplo y proponer cambios. Nada se aplica hasta que lo aceptes.</p>
                <Callout tone="sim">Este prototipo no lee archivos. Las propuestas son fijas y sirven para probar la revisión.</Callout>
                <div>
                  <Button
                    kind="primary"
                    loading={extracting}
                    onClick={async () => {
                      setExtracting(true);
                      await simulateLatency(800);
                      repo.startCvReview();
                      setExtracting(false);
                      announce(`Simulación lista: ${s.cvProposals.length} cambios propuestos para revisar.`);
                    }}
                  >
                    Simular extracción de CV de ejemplo
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="small" aria-live="polite">
                  {pending > 0 ? `Quedan ${pending} cambios por decidir.` : 'Decidiste todos los cambios propuestos.'}
                </p>
                <ul className="list">
                  {s.cvProposals.map((c) => (
                    <ProposedChangeCard key={c.id} change={c} />
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <aside className="stack-lg" aria-label="Periodo de reporte">
          <section className="card yellow shadow stack" aria-labelledby="report">
            <p className="eyebrow">Reporte 2026-2</p>
            <h2 id="report" className="section-title" style={{ margin: 0 }}>
              Confirma tu foto del periodo
            </h2>
            {thisSnap ? (
              <div className={`stack ${variant('taskSettle') !== 'off' ? 'settle' : ''}`}>
                <p className="row" style={{ fontWeight: 700 }}>
                  <CheckIcon animate={variant('taskSettle') === 'b'} /> Confirmada el {formatInZone(thisSnap.confirmedAt, me.timeZone, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                </p>
                <p className="small">Esta foto no cambia aunque luego edites tu trayectoria. Gestión: {assignment.state === 'completed' ? 'completada (autodeclarada)' : assignment.state}.</p>
              </div>
            ) : (
              <>
                <p>Guardamos una copia fechada de tu educación, experiencia y bio actuales. Después puedes seguir editando sin cambiar esta foto.</p>
                {s.cvReviewStarted && pending > 0 && <p className="small">Primero decide los {pending} cambios propuestos.</p>}
                {error && <Callout tone="error">{error}</Callout>}
                <Button
                  kind="primary"
                  loading={confirming}
                  onClick={async () => {
                    setError('');
                    setConfirming(true);
                    await simulateLatency(500);
                    const r = await api.confirmSnapshot(ME, assignment.id, 'Reporte 2026-2', key.current);
                    setConfirming(false);
                    if (!r.ok) return setError(r.error);
                    announce('Confirmaste tu foto del periodo 2026-2.');
                  }}
                >
                  Confirmar foto 2026-2
                </Button>
              </>
            )}
            <Link to={`/gestiones/${assignment.id}`} className="small">
              Ver la gestión
            </Link>
          </section>

          <section className="card stack" aria-labelledby="snaps">
            <h2 id="snaps" className="section-title">
              Fotos anteriores
            </h2>
            <ul className="list">
              {snapshots.map((sn) => (
                <li key={sn.id}>
                  <details>
                    <summary style={{ cursor: 'pointer' }}>
                      <strong>{sn.periodLabel}</strong> · {formatInZone(sn.confirmedAt, me.timeZone, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </summary>
                    <div className="small stack" style={{ gap: 'var(--s-1)', marginTop: 'var(--s-2)' }}>
                      <p>Bio: {sn.content.bio}</p>
                      <p>Experiencias: {sn.content.experiences.length === 0 ? 'ninguna registrada' : sn.content.experiences.map((e) => e.title).join(', ')}</p>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
