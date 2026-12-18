import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { repo, useApp, useAppState } from '../../app/AppContext';
import { STAFF_REVIEWER } from '../../data/fixtures';
import { personName } from '../../data/selectors';
import type { MentorSignup } from '../../domain/types';
import { formatInZone } from '../../domain/time';
import { Button, Callout, EmptyState, Field, PageHead, Pill } from '../../ui/components';

function MentorRow({ signup }: { signup: MentorSignup }) {
  const s = useAppState();
  const { announce } = useApp();
  const pairs = s.mentorPairs.filter((p) => p.callId === signup.callId && p.mentorId === signup.personId);
  const full = pairs.length >= signup.maxMentees;
  const candidates = s.people.filter((p) => p.lifecycle !== 'staff' && p.id !== signup.personId && !pairs.some((x) => x.menteeId === p.id));
  const [mentee, setMentee] = useState('');
  const [topic, setTopic] = useState(signup.topics[0]);
  const [error, setError] = useState('');
  const name = personName(s, signup.personId);
  return (
    <li className="stack" style={{ gap: 'var(--s-2)' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="stack" style={{ gap: 2 }}>
          <strong>{name}</strong>
          <span className="small muted">{signup.topics.join(', ')}</span>
        </span>
        <Pill tone={full ? 'neutral' : 'action'}>
          {pairs.length} de {signup.maxMentees}
        </Pill>
      </div>
      {signup.note && <p className="small">{signup.note}</p>}
      {pairs.length > 0 && (
        <ul className="chips">
          {pairs.map((p) => (
            <li key={p.id}>
              {personName(s, p.menteeId)} · {p.topic}
              <button type="button" className="chip-x" aria-label={`Quitar a ${personName(s, p.menteeId)} de ${name}`} onClick={() => repo.unassignPair(p.id)}>
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="row"
        style={{ alignItems: 'end' }}
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          if (!mentee) return setError('Elige a quién asignar.');
          const r = repo.assignMentee(signup.callId, signup.personId, mentee, topic, STAFF_REVIEWER);
          if (!r.ok) return setError(r.error);
          setMentee('');
          announce(`${personName(s, mentee)} asignada/o a ${name}.`);
        }}
      >
        <Field id={`mentee-${signup.id}`} label="Mentee">
          <select id={`mentee-${signup.id}`} className="select" value={mentee} onChange={(e) => setMentee(e.target.value)}>
            <option value="">Elige…</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.preferredName}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`topic-${signup.id}`} label="Tema">
          <select id={`topic-${signup.id}`} className="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {signup.topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Button type="submit" aria-label={`Asignar a ${name}`}>
          Asignar
        </Button>
      </form>
      {error && <Callout tone="error">{error}</Callout>}
    </li>
  );
}

export function StaffMentorCall() {
  const { callId = '' } = useParams();
  const s = useAppState();
  const { announce } = useApp();
  const call = s.mentorCalls.find((c) => c.id === callId);
  if (!call)
    return (
      <EmptyState title="Convocatoria no encontrada" level="h1">
        <Link to="/staff">Volver</Link>
      </EmptyState>
    );
  const signups = s.mentorSignups.filter((x) => x.callId === call.id);
  return (
    <div className="stack">
      <PageHead
        title={call.title}
        meta={
          <>
            <Pill tone={call.state === 'open' ? 'action' : 'neutral'}>{call.state === 'open' ? 'Abierta' : 'Cerrada'}</Pill>
            <span>Cierra el {formatInZone(Date.parse(`${call.closesOn}T12:00:00Z`), 'UTC', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </>
        }
      >
        <Button
          size="small"
          onClick={() => {
            repo.setMentorCallState(call.id, call.state === 'open' ? 'closed' : 'open');
            announce(call.state === 'open' ? 'Convocatoria cerrada.' : 'Convocatoria reabierta.');
          }}
        >
          {call.state === 'open' ? 'Cerrar convocatoria' : 'Reabrir'}
        </Button>
      </PageHead>
      {signups.length === 0 ? (
        <EmptyState title="Nadie se inscribió todavía" />
      ) : (
        <ul className="rows" aria-label="Mentores inscritos">
          {signups.map((su) => (
            <MentorRow key={su.id} signup={su} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function StaffNewMentorCall() {
  const { announce } = useApp();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [topics, setTopics] = useState('');
  const [closesOn, setClosesOn] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const r = repo.createMentorCall(title, topics.split(',').map((t) => t.trim()).filter(Boolean), closesOn, STAFF_REVIEWER);
        if (!r.ok) return setError(r.error);
        announce('Convocatoria abierta.');
        navigate(`/staff/mentorias/${r.value.id}`);
      }}
    >
      <PageHead title="Nueva convocatoria" />
      <Field id="mc-title" label="Nombre">
        <input id="mc-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mentorías 2027-2" />
      </Field>
      <div className="field-grid">
        <Field id="mc-topics" label="Temas (separados por comas)">
          <input id="mc-topics" className="input" value={topics} onChange={(e) => setTopics(e.target.value)} />
        </Field>
        <Field id="mc-close" label="Cierra">
          <input id="mc-close" className="input" type="date" value={closesOn} onChange={(e) => setClosesOn(e.target.value)} />
        </Field>
      </div>
      {error && <Callout tone="error">{error}</Callout>}
      <div>
        <Button kind="primary" type="submit">
          Abrir convocatoria
        </Button>
      </div>
    </form>
  );
}
