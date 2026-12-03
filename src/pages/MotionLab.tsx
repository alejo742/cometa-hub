import { useState, type ReactNode } from 'react';
import { useApp } from '../app/AppContext';
import { EXPERIMENTS, type Experiment, type MotionIntensity, type ReviewState, type VariantKey } from '../motion/experiments';
import { SubmissionConfirmation } from '../ui/Celebration';
import { Avatar, Button, CheckIcon, FilterTokens, PageHead, Pill } from '../ui/components';

const REVIEW_LABEL: Record<ReviewState, string> = { unreviewed: 'Sin revisar', keep: 'Mantener', change: 'Cambiar', remove: 'Quitar' };
const DEMO_PERSON = { id: 'demo', preferredName: 'Lucía', fullName: '', timeZone: 'Europe/Madrid', locale: 'es-PE' as const, lifecycle: 'student' as const, currentCity: '', avatarColor: 'pink' as const };

/** Each demo re-mounts with a key so the one-shot animation can be replayed on demand. */
function Demo({ id, replay }: { id: Experiment['id']; replay: number }) {
  const { variant } = useApp();
  const v = variant(id);
  const [pressed, setPressed] = useState<number | null>(null);
  const [tok, setTok] = useState('a');
  const [drop, setDrop] = useState(false);
  const [open, setOpen] = useState(false);
  switch (id) {
    case 'primaryButton':
      return (
        <div className="stack" style={{ placeItems: 'center' }}>
          <Button kind="primary">Enviar comprobante</Button>
          <p className="small muted">Pasa el puntero, enfoca con Tab o toca.</p>
        </div>
      );
    case 'mentorRequest':
      return (
        <div className="card mentor-card stack" data-open={open || undefined} style={{ width: '100%', maxWidth: 320 }} key={replay}>
          <div className="row">
            <Avatar person={DEMO_PERSON} orbit={open && v === 'a'} />
            <strong>Lucía · Prácticas</strong>
          </div>
          <Button size="small" kind={open ? 'secondary' : 'primary'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? 'Cerrar' : 'Pedir ayuda'}
          </Button>
          {open && (
            <div className="mentor-panel card-flat small" data-variant={v === 'b' ? 'b' : undefined}>
              Aquí aparece el formulario de solicitud.
            </div>
          )}
        </div>
      );
    case 'submissionSuccess':
      return (
        <div style={{ width: '100%' }} key={replay}>
          <SubmissionConfirmation title="Recibimos tu comprobante" reference="CMT-2026-0000">
            <p className="small">Ejemplo de confirmación.</p>
          </SubmissionConfirmation>
        </div>
      );
    case 'fileDrop':
      return (
        <div
          className="dropzone"
          data-active={drop}
          data-variant={v}
          style={{ width: '100%' }}
          tabIndex={0}
          role="button"
          aria-pressed={drop}
          onMouseEnter={() => setDrop(true)}
          onMouseLeave={() => setDrop(false)}
          onFocus={() => setDrop(true)}
          onBlur={() => setDrop(false)}
          onTouchStart={() => setDrop((d) => !d)}
        >
          <strong>Arrastra un archivo aquí</strong>
          <span className="small muted">(demostración: pasa el puntero, enfoca o toca)</span>
        </div>
      );
    case 'filters':
      return (
        <FilterTokens
          label="Filtro de ejemplo"
          value={tok}
          onChange={setTok}
          options={[
            { value: 'a', label: 'Todos' },
            { value: 'b', label: 'Prácticas' },
            { value: 'c', label: 'Investigación' },
          ]}
        />
      );
    case 'calendarSlot':
      return (
        <ul className="slot-list" style={{ width: '100%' }}>
          {[0, 1].map((i) => (
            <li key={i}>
              <button type="button" className="slot" aria-pressed={pressed === i} data-variant={v} onClick={() => setPressed(i)}>
                <span>
                  <span className="zone">Nueva York</span>
                  <span className="time">lun 7 dic · {i ? '12:30' : '10:00'}</span>
                </span>
                <span>
                  <span className="zone">Madrid</span>
                  <span className="time">lun 7 dic · {i ? '18:30' : '16:00'}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      );
    case 'navigation':
      return <p className="small">Cambia de sección en la navegación superior para verlo. Variante actual: {v === 'off' ? 'sin animación' : v.toUpperCase()}.</p>;
    case 'taskSettle':
      return (
        <div key={replay} className={`card stack ${v !== 'off' ? 'settle' : ''}`} style={{ width: '100%', maxWidth: 320 }}>
          <p className="row" style={{ fontWeight: 700 }}>
            {v === 'b' ? <CheckIcon animate /> : <CheckIcon />} Comprobantes de libros
          </p>
          <Pill tone="done">Completado</Pill>
        </div>
      );
  }
}

function ExperimentCard({ exp }: { exp: Experiment }) {
  const { motion, setMotion, announce, resolvedIntensity } = useApp();
  const pref = motion.experiments[exp.id];
  const [replay, setReplay] = useState(0);
  const update = (p: Partial<typeof pref>) => setMotion({ ...motion, experiments: { ...motion.experiments, [exp.id]: { ...pref, ...p } } });

  return (
    <article className="card lab-card" aria-labelledby={`exp-${exp.id}`}>
      <div className="stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 id={`exp-${exp.id}`} style={{ fontSize: '1.3rem' }}>
            {exp.name}
          </h2>
          <Pill tone={pref.review === 'keep' ? 'done' : pref.review === 'remove' ? 'neutral' : pref.review === 'change' ? 'warn' : undefined}>{REVIEW_LABEL[pref.review]}</Pill>
        </div>
        <dl className="kv small">
          <dt>Disparador</dt>
          <dd>{exp.trigger}</dd>
          <dt>Propósito</dt>
          <dd>{exp.purpose}</dd>
          <dt>Tiempo</dt>
          <dd>
            {exp.duration} · {exp.easing}
          </dd>
          <dt>Reducido</dt>
          <dd>{exp.reduced}</dd>
          <dt>Nombre estable</dt>
          <dd className="mono">{exp.id}</dd>
        </dl>
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 700 }}>Variante</legend>
          {(['a', 'b'] as VariantKey[]).map((k) => (
            <label key={k} className="checkbox-row" style={{ alignItems: 'start' }}>
              <input type="radio" name={`v-${exp.id}`} checked={pref.variant === k} onChange={() => (update({ variant: k }), setReplay((r) => r + 1))} style={{ marginTop: 3 }} />
              <span>
                <strong>
                  {k.toUpperCase()} · {exp.variants[k].name}
                </strong>
                <br />
                <span className="small">{exp.variants[k].description}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="stack">
        <div className="lab-stage" aria-label={`Demostración: ${exp.name}`}>
          <Demo id={exp.id} replay={replay} />
        </div>
        <div className="row">
          <Button size="small" onClick={() => setReplay((r) => r + 1)}>
            Repetir
          </Button>
          {resolvedIntensity === 'reduced' && <span className="small muted">Movimiento reducido activo: ves la alternativa estática.</span>}
          {pref.review === 'remove' && <span className="small muted">Marcado para quitar: se muestra sin animación.</span>}
        </div>
        <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 700 }}>Tu decisión</legend>
          <div className="review-buttons">
            {(['keep', 'change', 'remove'] as ReviewState[]).map((r) => (
              <Button
                key={r}
                size="small"
                kind={pref.review === r ? 'primary' : 'secondary'}
                aria-pressed={pref.review === r}
                onClick={() => {
                  update({ review: pref.review === r ? 'unreviewed' : r });
                  announce(`${exp.name}: ${REVIEW_LABEL[pref.review === r ? 'unreviewed' : r]}.`);
                }}
              >
                {REVIEW_LABEL[r]}
              </Button>
            ))}
          </div>
          <label className="field">
            <span className="label">Nota</span>
            <textarea className="textarea" style={{ minHeight: 60 }} value={pref.note} onChange={(e) => update({ note: e.target.value })} placeholder="¿Qué cambiarías?" />
          </label>
        </fieldset>
      </div>
    </article>
  );
}

export function MotionLab() {
  const { motion, setMotion, resolvedIntensity, resetDemo } = useApp();
  const counts = EXPERIMENTS.reduce<Record<ReviewState, number>>((acc, e) => ((acc[motion.experiments[e.id].review] += 1), acc), { unreviewed: 0, keep: 0, change: 0, remove: 0 });
  const manifest = JSON.stringify(
    EXPERIMENTS.map((e) => ({ id: e.id, variant: motion.experiments[e.id].variant, review: motion.experiments[e.id].review, note: motion.experiments[e.id].note })),
    null,
    2,
  );
  return (
    <div className="stack-lg">
      <PageHead
        eyebrow="Laboratorio de movimiento"
        title="Compara y decide"
        lede="Componentes reales con variantes. Tus decisiones se guardan solo en este navegador y definen las variantes por defecto del prototipo."
      />
      <section className="card stack" aria-labelledby="global">
        <h2 id="global" className="section-title">
          Intensidad global
        </h2>
        <Intensity value={motion.intensity} onChange={(i) => setMotion({ ...motion, intensity: i })} />
        <p className="small">
          Ahora: <strong>{resolvedIntensity === 'calm' ? 'calma' : resolvedIntensity === 'expressive' ? 'expresiva' : 'reducida'}</strong>
          {motion.intensity === 'system' ? ' (según tu sistema)' : ''}.
        </p>
        <label className="checkbox-row">
          <input type="checkbox" checked={motion.slowMotion} onChange={(e) => setMotion({ ...motion, slowMotion: e.target.checked })} />
          Cámara lenta (×5) para inspeccionar
        </label>
        <p className="small muted">
          Mantener {counts.keep} · Cambiar {counts.change} · Quitar {counts.remove} · Sin revisar {counts.unreviewed}
        </p>
      </section>
      <div className="lab-grid">
        {EXPERIMENTS.map((e) => (
          <ExperimentCard key={e.id} exp={e} />
        ))}
      </div>
      <details className="card">
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Manifiesto de decisiones (para copiar)</summary>
        <pre style={{ overflowX: 'auto', fontSize: '0.8rem' }}>{manifest}</pre>
      </details>
      <div>
        <Button kind="danger" onClick={resetDemo}>
          Reiniciar preferencias y demo
        </Button>
      </div>
    </div>
  );
}

export function Intensity({ value, onChange }: { value: MotionIntensity; onChange: (v: MotionIntensity) => void }): ReactNode {
  return (
    <FilterTokens
      label="Intensidad del movimiento"
      value={value}
      onChange={onChange}
      options={[
        { value: 'system', label: 'Según el sistema' },
        { value: 'calm', label: 'Calma' },
        { value: 'expressive', label: 'Expresiva' },
        { value: 'reduced', label: 'Reducida' },
      ]}
    />
  );
}
