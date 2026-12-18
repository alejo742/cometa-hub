import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME, graduationYears } from '../data/fixtures';
import { newId } from '../data/repository';
import type { AcademicEnrollment, Experience, ExperienceKind, ProposedProfileChange } from '../domain/types';
import { now as clockNow } from '../data/clock';
import { formatInZone } from '../domain/time';
import { Button, Callout, CheckIcon, Field, PageHead, Pill, StatePill } from '../ui/components';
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
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api.upsertExperience(ME, { ...exp, endMonth: exp.endMonth || undefined });
        if (!r.ok) return setError(r.error);
        announce('Experiencia guardada en tu trayectoria.');
        onDone();
      }}
    >
      <PageHead title={initial ? 'Editar experiencia' : 'Nueva experiencia'} />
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
        <Field id="exp-start" label="Inicio">
          <input id="exp-start" className="input" type="month" value={exp.startMonth} onChange={(e) => set({ startMonth: e.target.value })} />
        </Field>
        <Field id="exp-end" label="Fin (vacío si sigue)">
          <input id="exp-end" className="input" type="month" value={exp.endMonth ?? ''} onChange={(e) => set({ endMonth: e.target.value })} />
        </Field>
      </div>
      <Field id="exp-desc" label="Qué hiciste">
        <textarea id="exp-desc" className="textarea" value={exp.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      {error && <Callout tone="error">{error}</Callout>}
      <div className="row">
        <Button kind="primary" type="submit">
          Guardar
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
        {change.state !== 'pending' && <Pill tone={change.state === 'accepted' ? 'done' : 'neutral'}>{change.state === 'accepted' ? 'Aceptado' : 'Rechazado'}</Pill>}
      </div>
      <div className="diff diff-enter">
        <div className="before">
          <p className="eyebrow">Ahora</p>
          <p>{isAdd ? '—' : change.original}</p>
        </div>
        <div className="after">
          <p className="eyebrow">Propuesto</p>
          {isAdd ? (
            <div className="small stack" style={{ gap: 2 }}>
              <span>
                <strong>{proposedExp!.title}</strong> · {proposedExp!.organization}
              </span>
              <span>
                {KIND_LABEL[proposedExp!.kind]}
                {proposedExp!.startMonth ? ` · ${monthLabel(proposedExp!.startMonth)} – ${monthLabel(proposedExp!.endMonth)}` : ''}
              </span>
              <span>{proposedExp!.description}</span>
            </div>
          ) : (
            <p>{change.proposed as string}</p>
          )}
        </div>
      </div>
      {change.state === 'pending' && isAdd && !proposedExp!.startMonth && (
        <Field id={`start-${change.id}`} label="Mes de inicio">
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
            Rechazar
          </Button>
        </div>
      )}
    </li>
  );
}

const SECTION_TITLE = { 'sobre-ti': 'Sobre ti', educacion: 'Educación', experiencia: 'Experiencia', cv: 'Cambios del CV', reporte: 'Reporte 2026-2' } as const;
type Section = keyof typeof SECTION_TITLE;

/** One section per screen; the sidebar lists them. */
export function Trajectory() {
  const { section = 'sobre-ti' } = useParams();
  const key = (section in SECTION_TITLE ? section : 'sobre-ti') as Section;
  return (
    <div className="stack">
      {key === 'sobre-ti' && <About />}
      {key === 'educacion' && <Education />}
      {key === 'experiencia' && <Experiences />}
      {key === 'cv' && <CvChanges />}
      {key === 'reporte' && <Report />}
    </div>
  );
}

function About() {
  const s = useAppState();
  const { announce } = useApp();
  const profile = s.profiles.find((p) => p.personId === ME)!;
  const me = s.people.find((p) => p.id === ME)!;
  const membership = s.memberships.find((m) => m.personId === ME)!;
  const [bio, setBio] = useState(profile.bio);
  // Keep the editor in sync when an accepted CV change updates the stored bio.
  useEffect(() => setBio(profile.bio), [profile.bio]);
  return (
    <>
      <PageHead title="Sobre ti" />
      <dl className="kv">
        <dt>Comunidad</dt>
        <dd>
          {membership.program} · {BASIS_LABEL[membership.basis]}
        </dd>
        <dt>Cohorte</dt>
        <dd>{membership.cohort}</dd>
        <dt>Graduación</dt>
        <dd>{graduationYears[ME]}</dd>
        <dt>Ciudad</dt>
        <dd>{me.currentCity}</dd>
      </dl>
      <Field id="bio" label="Bio">
        <textarea id="bio" className="textarea" value={bio} onChange={(e) => setBio(e.target.value)} />
      </Field>
      <label className="checkbox-row">
        <input type="checkbox" checked={profile.peerVisible.experiences} onChange={(e) => void api.updateProfile(ME, { peerVisible: { ...profile.peerVisible, experiences: e.target.checked } })} />
        Mostrar mi experiencia a la comunidad
      </label>
      <div>
        <Button
          kind="primary"
          disabled={bio === profile.bio}
          onClick={async () => {
            const r = await api.updateProfile(ME, { bio });
            announce(r.ok ? 'Bio guardada.' : r.error);
          }}
        >
          Guardar
        </Button>
      </div>
    </>
  );
}

function Education() {
  const s = useAppState();
  const { announce } = useApp();
  const profile = s.profiles.find((p) => p.personId === ME)!;
  const [editing, setEditing] = useState<AcademicEnrollment | 'new' | null>(null);
  const [error, setError] = useState('');
  if (editing) {
    const e: AcademicEnrollment =
      editing === 'new' ? { id: newId('edu'), institution: '', program: '', major: '', expectedGraduationYear: new Date(clockNow()).getUTCFullYear() + 2, calendar: 'semestres', startedOn: '' } : editing;
    return (
      <form
        className="stack"
        onSubmit={async (ev) => {
          ev.preventDefault();
          const f = new FormData(ev.currentTarget);
          const next: AcademicEnrollment = {
            ...e,
            institution: String(f.get('institution') ?? ''),
            program: String(f.get('program') ?? ''),
            major: String(f.get('major') ?? ''),
            expectedGraduationYear: Number(f.get('grad')),
            calendar: f.get('calendar') === 'trimestres' ? 'trimestres' : 'semestres',
            startedOn: String(f.get('started') ?? ''),
            endedOn: String(f.get('ended') ?? '') || undefined,
          };
          const r = await api.upsertEducation(ME, next);
          if (!r.ok) return setError(r.error);
          announce('Educación guardada.');
          setError('');
          setEditing(null);
        }}
      >
        <PageHead title={editing === 'new' ? 'Nueva institución' : 'Editar educación'} />
        <div className="field-grid">
          <Field id="edu-inst" label="Institución">
            <input id="edu-inst" name="institution" className="input" defaultValue={e.institution} />
          </Field>
          <Field id="edu-prog" label="Programa">
            <input id="edu-prog" name="program" className="input" defaultValue={e.program} placeholder="Pregrado" />
          </Field>
          <Field id="edu-major" label="Carrera">
            <input id="edu-major" name="major" className="input" defaultValue={e.major} />
          </Field>
          <Field id="edu-grad" label="Año de graduación">
            <input id="edu-grad" name="grad" className="input" inputMode="numeric" defaultValue={e.expectedGraduationYear} />
          </Field>
          <Field id="edu-cal" label="Calendario">
            <select id="edu-cal" name="calendar" className="select" defaultValue={e.calendar}>
              <option value="semestres">Semestres</option>
              <option value="trimestres">Trimestres</option>
            </select>
          </Field>
          <Field id="edu-start" label="Inicio">
            <input id="edu-start" name="started" className="input" type="date" defaultValue={e.startedOn} />
          </Field>
          <Field id="edu-end" label="Fin (vacío si sigue)">
            <input id="edu-end" name="ended" className="input" type="date" defaultValue={e.endedOn ?? ''} />
          </Field>
        </div>
        {error && <Callout tone="error">{error}</Callout>}
        <div className="row">
          <Button kind="primary" type="submit">
            Guardar
          </Button>
          <Button onClick={() => setEditing(null)}>Cancelar</Button>
        </div>
      </form>
    );
  }
  return (
    <>
      <PageHead title="Educación">
        <Button kind="primary" onClick={() => setEditing('new')}>
          Agregar
        </Button>
      </PageHead>
      <ul className="rows">
        {profile.education.map((e) => (
          <li key={e.id} className="row-item">
            <div>
              <strong>{e.institution}</strong>
              <p className="small">
                {e.program}
                {e.major ? `, ${e.major}` : ''}
              </p>
              <p className="small muted">{e.endedOn ? `Terminó en ${e.endedOn.slice(0, 4)}` : `Graduación ${e.expectedGraduationYear}`}</p>
            </div>
            <Button size="small" kind="ghost" onClick={() => setEditing(e)} aria-label={`Editar ${e.institution}`}>
              Editar
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Experiences() {
  const s = useAppState();
  const profile = s.profiles.find((p) => p.personId === ME)!;
  const [editing, setEditing] = useState<Experience | 'new' | null>(null);
  if (editing) return <ExperienceForm initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />;
  return (
    <>
      <PageHead title="Experiencia">
        <Button kind="primary" onClick={() => setEditing('new')}>
          Agregar
        </Button>
      </PageHead>
      <ul className="rows">
        {profile.experiences.map((e) => (
          <li key={e.id} className="row-item">
            <div>
              <strong>{e.title}</strong> · {e.organization}
              <p className="small muted">
                {KIND_LABEL[e.kind]} · {monthLabel(e.startMonth)} – {monthLabel(e.endMonth)}
              </p>
              <p className="small">{e.description}</p>
            </div>
            <Button size="small" kind="ghost" onClick={() => setEditing(e)} aria-label={`Editar ${e.title}`}>
              Editar
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}

function CvChanges() {
  const s = useAppState();
  const { announce } = useApp();
  const [extracting, setExtracting] = useState(false);
  const pending = s.cvProposals.filter((c) => c.state === 'pending').length;
  return (
    <>
      <PageHead title="Cambios del CV" meta={s.cvReviewStarted ? <span aria-live="polite">{pending > 0 ? `${pending} por decidir` : 'Todo decidido'}</span> : undefined} />
      {!s.cvReviewStarted ? (
        <div>
          <Button
            kind="primary"
            loading={extracting}
            onClick={async () => {
              setExtracting(true);
              await simulateLatency(800);
              repo.startCvReview();
              setExtracting(false);
              announce(`${s.cvProposals.length} cambios para revisar.`);
            }}
          >
            Leer mi CV
          </Button>
        </div>
      ) : (
        <ul className="list">
          {s.cvProposals.map((c) => (
            <ProposedChangeCard key={c.id} change={c} />
          ))}
        </ul>
      )}
    </>
  );
}

function Report() {
  const s = useAppState();
  const { announce, variant } = useApp();
  const me = s.people.find((p) => p.id === ME)!;
  const assignment = s.assignments.find((a) => a.personId === ME && a.requestId === 'req-tray')!;
  const snapshots = s.profileSnapshots.filter((x) => x.personId === ME);
  const thisSnap = snapshots.find((x) => x.assignmentId === assignment.id);
  const previous = snapshots.filter((x) => x !== thisSnap);
  const pending = s.cvReviewStarted ? s.cvProposals.filter((c) => c.state === 'pending').length : 0;
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newId('idem'));
  return (
    <>
      <PageHead title="Reporte 2026-2" meta={<StatePill state={assignment.state} />} />
      {thisSnap ? (
        <p className={`row ${variant('taskSettle') !== 'off' ? 'settle' : ''}`} style={{ fontWeight: 700 }}>
          <CheckIcon animate={variant('taskSettle') === 'b'} /> Confirmado el {formatInZone(thisSnap.confirmedAt, me.timeZone, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
        </p>
      ) : (
        <div className="stack">
          {pending > 0 && (
            <p>
              Antes, decide <Link to="/trayectoria/cv">{pending === 1 ? '1 cambio del CV' : `${pending} cambios del CV`}</Link>.
            </p>
          )}
          {error && <Callout tone="error">{error}</Callout>}
          <div>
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
                announce('Confirmaste tu reporte 2026-2.');
              }}
            >
              Confirmar mi trayectoria
            </Button>
          </div>
        </div>
      )}
      {previous.length > 0 && (
        <details className="history">
          <summary>Reportes anteriores</summary>
          <ul className="list">
            {previous.map((sn) => (
              <li key={sn.id} className="small">
                <strong>{sn.periodLabel}</strong> · {formatInZone(sn.confirmedAt, me.timeZone, { day: 'numeric', month: 'short', year: 'numeric' })}
                <p>Bio: {sn.content.bio}</p>
                <p>Experiencias: {sn.content.experiences.length === 0 ? '—' : sn.content.experiences.map((e) => e.title).join(', ')}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
