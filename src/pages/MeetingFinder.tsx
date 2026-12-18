import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME, at } from '../data/fixtures';
import { personName } from '../data/selectors';
import { findCommonSlots, type ParticipantAvailability, type ParticipantReport, type Slot } from '../domain/meetings';
import { formatInZone, zoneAbbrev, zoneLabel } from '../domain/time';
import type { MeetingRequest } from '../domain/types';
import { Avatar, Button, Callout, Field, PageHead, Pill, SimBadge } from '../ui/components';
import { now as clockNow } from '../data/clock';

const COVERAGE_TEXT: Record<ParticipantReport['coverage'], string> = {
  complete: 'Disponibilidad conocida',
  partial: 'Disponibilidad parcial',
  unknown: 'Por ahora no sabemos si está libre',
  'no-consent': 'Aún no aceptó compartir disponibilidad para esta reunión',
};
const SOURCE_REASON: Record<string, string> = {
  ok: 'al día',
  partial: 'cubre solo parte del rango',
  stale: 'desactualizado: lo tratamos como desconocido',
  disconnected: 'desconectado: lo tratamos como desconocido',
  error: 'con error: lo tratamos como desconocido',
};

export function MeetingFinder() {
  const s = useAppState();
  const { announce, variant } = useApp();
  const [params] = useSearchParams();
  const requestId = params.get('solicitud');
  const mentorship = requestId ? s.mentorshipRequests.find((r) => r.id === requestId) : undefined;
  const offer = mentorship && s.mentorOffers.find((o) => o.id === mentorship.offerId);
  const me = s.people.find((p) => p.id === ME)!;

  const candidates = s.availability.filter((a) => a.personId !== ME).map((a) => a.personId);
  const [participants, setParticipants] = useState<string[]>(() => (offer ? [offer.personId] : ['p-lucia']));
  const [duration, setDuration] = useState(30);
  const [buffer, setBuffer] = useState(10);
  const [from, setFrom] = useState('2026-12-07');
  const [to, setTo] = useState('2026-12-11');
  const [selected, setSelected] = useState<Slot | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<MeetingRequest | null>(null);
  const [error, setError] = useState('');

  const rangeValid = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to;
  const range = useMemo(() => (rangeValid ? { start: at(from, '00:00', me.timeZone), end: at(to, '23:59', me.timeZone) } : null), [from, to, rangeValid, me.timeZone]);

  const inputs: ParticipantAvailability[] = [ME, ...participants].map((pid) => {
    const p = s.people.find((x) => x.id === pid)!;
    const av = s.availability.find((x) => x.personId === pid);
    return {
      personId: pid,
      displayName: p.preferredName,
      timeZone: p.timeZone,
      consent: pid === ME ? true : !!av?.sharesForMeetings,
      workingWindows: av?.workingWindows ?? [],
      sources: av?.sources ?? [],
      manualFree: av?.manualFree ?? [],
    };
  });

  const outcome = useMemo(
    () => (range ? findCommonSlots(inputs, { range, durationMinutes: duration, bufferMinutes: buffer, now: clockNow(), maxStalenessMinutes: 24 * 60, maxSlots: 10 }) : null),
    [JSON.stringify(inputs), range, duration, buffer],
  );

  const zones = [...new Set([ME, ...participants].map((pid) => s.people.find((p) => p.id === pid)!.timeZone))];
  const slotVariant = variant('calendarSlot');

  const widen = () => {
    const d = new Date(`${to}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 7);
    setTo(d.toISOString().slice(0, 10));
    announce('Ampliamos el rango una semana.');
  };

  if (created) {
    const other = created.participantIds.filter((p) => p !== ME);
    return (
      <div className="stack-lg">
        <PageHead eyebrow="Reunión" title="Propuesta creada" lede="Es una propuesta, no una cita. Se confirma cuando todas las personas aceptan." />
        <div className="card green shadow stack" tabIndex={-1}>
          <p className="eyebrow">{created.title}</p>
          {zones.map((z) => (
            <p key={z} style={{ fontSize: '1.2rem' }}>
              <strong>{formatInZone(created.proposedSlot.start, z)}</strong> – {formatInZone(created.proposedSlot.end, z, { hour: '2-digit', minute: '2-digit' })} · {zoneLabel(z)} ({zoneAbbrev(created.proposedSlot.start, z)})
            </p>
          ))}
          <p>Con {other.map((p) => personName(s, p)).join(', ')}. No creamos eventos en ningún calendario ni enviamos invitaciones.</p>
          <div className="row">
            <Link className="btn btn-primary" to="/comunidad">
              Ver mis solicitudes
            </Link>
            <Button
              onClick={() => {
                repo.cancelMeeting(created.id);
                setCreated(null);
                announce('Propuesta retirada.');
              }}
            >
              Retirar propuesta
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <PageHead
        eyebrow="Buscador de horarios"
        title="Busquemos un momento para conversar"
        lede={offer ? `Con ${personName(s, offer.personId)} sobre «${mentorship!.topic}».` : 'Elige con quién, cuánto dura y en qué fechas.'}
      >
        <SimBadge>Disponibilidad sintética</SimBadge>
      </PageHead>

      <div className="split">
        <div className="stack-lg">
          <section className="card stack" aria-labelledby="who">
            <h2 id="who" className="section-title">
              Quiénes
            </h2>
            <fieldset>
              <legend className="sr-only">Participantes además de ti</legend>
              <div className="choice-grid">
                {candidates.map((pid) => {
                  const p = s.people.find((x) => x.id === pid)!;
                  return (
                    <label key={pid} className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={participants.includes(pid)}
                        onChange={(e) => {
                          setSelected(null);
                          setParticipants((prev) => (e.target.checked ? [...prev, pid] : prev.filter((x) => x !== pid)));
                        }}
                      />
                      {p.preferredName} <span className="small muted">· {zoneLabel(p.timeZone)}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="field-grid">
              <Field id="dur" label="Duración">
                <select id="dur" className="select" value={duration} onChange={(e) => (setDuration(Number(e.target.value)), setSelected(null))}>
                  {[30, 45, 60, 90].map((d) => (
                    <option key={d} value={d}>
                      {d} minutos
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="buf" label="Margen antes y después de otros compromisos">
                <select id="buf" className="select" value={buffer} onChange={(e) => (setBuffer(Number(e.target.value)), setSelected(null))}>
                  {[0, 10, 15, 30].map((d) => (
                    <option key={d} value={d}>
                      {d} minutos
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="from" label="Desde">
                <input id="from" className="input" type="date" value={from} onChange={(e) => (setFrom(e.target.value), setSelected(null))} aria-invalid={!rangeValid} />
              </Field>
              <Field id="to" label="Hasta" error={!rangeValid ? 'La fecha final debe ser igual o posterior a la inicial.' : undefined}>
                <input id="to" className="input" type="date" value={to} onChange={(e) => (setTo(e.target.value), setSelected(null))} aria-invalid={!rangeValid} />
              </Field>
            </div>
            <p className="small muted">Las fechas están en tu zona ({zoneLabel(me.timeZone)}).</p>
          </section>

          <section className="card stack" aria-labelledby="slots" aria-live="polite">
            <h2 id="slots" className="section-title">
              Horarios en común
            </h2>
            {participants.length === 0 && <p className="muted">Elige al menos una persona.</p>}
            {outcome?.kind === 'blocked' && outcome.reason === 'missing-consent' && (
              <Callout tone="warn" title="Falta consentimiento">
                <p>Necesitamos que cada persona acepte compartir su disponibilidad para esta reunión. No miramos calendarios de nadie sin eso.</p>
              </Callout>
            )}
            {outcome?.kind === 'no-common-time' && (
              <div className="stack">
                <Callout title="No encontramos un horario común">
                  <ul style={{ margin: 'var(--s-2) 0 0', paddingLeft: '1.2em' }}>
                    {outcome.suggestions.map((sg) => (
                      <li key={sg}>{sg}</li>
                    ))}
                  </ul>
                </Callout>
                <div className="row">
                  <Button size="small" onClick={widen}>
                    Ampliar una semana
                  </Button>
                  {duration > 30 && (
                    <Button size="small" onClick={() => setDuration(30)}>
                      Probar 30 minutos
                    </Button>
                  )}
                </div>
              </div>
            )}
            {outcome?.kind === 'slots' && (
              <>
                <p className="small muted">
                  {outcome.slots.length} opciones. Cada fila muestra la misma hora en {zones.length === 1 ? 'su zona' : 'cada zona'}. Solo usamos horarios donde conocemos la disponibilidad de todas las personas.
                </p>
                <ul className="slot-list" role="list">
                  {outcome.slots.map((sl) => {
                    const sel = selected?.start === sl.start;
                    return (
                      <li key={sl.start}>
                        <button
                          type="button"
                          className="slot"
                          style={{ gridTemplateColumns: `repeat(${zones.length}, 1fr)` }}
                          aria-pressed={sel}
                          data-variant={slotVariant}
                          onClick={() => {
                            setSelected(sl);
                            announce(`Elegiste ${formatInZone(sl.start, me.timeZone)} en ${zoneLabel(me.timeZone)}.`);
                          }}
                        >
                          {zones.map((z) => (
                            <span key={z}>
                              <span className="zone">
                                {zoneLabel(z)} · {zoneAbbrev(sl.start, z)}
                              </span>
                              <span className="date">{formatInZone(sl.start, z, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                              <span className="time">
                                {formatInZone(sl.start, z, { hour: '2-digit', minute: '2-digit' })}–{formatInZone(sl.end, z, { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </span>
                          ))}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {error && <Callout tone="error">{error}</Callout>}
                <div className="row">
                  <Button
                    kind="primary"
                    disabled={!selected}
                    loading={busy}
                    onClick={async () => {
                      if (!selected || !range) return;
                      setBusy(true);
                      await simulateLatency(500);
                      const r = repo.createMeetingRequest({
                        organizerId: ME,
                        participantIds: [ME, ...participants],
                        title: mentorship ? `Mentoría: ${mentorship.topic}` : 'Conversación',
                        durationMinutes: duration,
                        bufferMinutes: buffer,
                        range,
                        slot: { start: selected.start, end: selected.end },
                        mentorshipRequestId: mentorship?.id,
                      });
                      setBusy(false);
                      if (!r.ok) return setError(r.error);
                      setCreated(r.value);
                      announce('Propuesta de reunión creada. No es una cita hasta que se confirme.');
                    }}
                  >
                    Enviar propuesta (simulada)
                  </Button>
                  {!selected && <span className="small muted">Elige un horario primero.</span>}
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="stack-lg" aria-label="Disponibilidad de cada persona">
          <section className="card stack" aria-labelledby="cov">
            <h2 id="cov" className="section-title">
              Qué sabemos
            </h2>
            {outcome && 'participants' in outcome && outcome.participants.length > 0 ? (
              <ul className="list">
                {outcome.participants.map((p) => {
                  const person = s.people.find((x) => x.id === p.personId)!;
                  return (
                    <li key={p.personId} className="coverage card-flat">
                      <div className="row" style={{ flexWrap: 'nowrap' }}>
                        <Avatar person={person} />
                        <div>
                          <strong>{p.personId === ME ? 'Tú' : p.displayName}</strong>
                          <p className="small muted">
                            {p.timeZone} · {zoneAbbrev(clockNow(), p.timeZone)}
                          </p>
                        </div>
                      </div>
                      <Pill tone={p.coverage === 'complete' ? 'done' : p.coverage === 'partial' ? 'waiting' : 'warn'}>{COVERAGE_TEXT[p.coverage]}</Pill>
                      {p.coverage !== 'no-consent' && (
                        <div className="coverage-bar" role="img" aria-label={`${Math.round(p.knownFraction * 100)}% del horario laboral conocido`}>
                          <span style={{ width: `${Math.round(p.knownFraction * 100)}%` }} />
                        </div>
                      )}
                      <ul className="small" style={{ margin: 0, paddingLeft: '1.1em' }}>
                        {p.sources.map((src) => (
                          <li key={src.id}>
                            {src.label}: {SOURCE_REASON[src.reason]}
                          </li>
                        ))}
                        {p.sources.length === 0 && <li>Sin calendario conectado</li>}
                        {p.usesManualAvailability && <li>Usa disponibilidad manual declarada</li>}
                      </ul>
                      {p.coverage === 'no-consent' && (
                        <Button size="small" onClick={() => repo.setMeetingConsent(p.personId, true)}>
                          Control de prototipo: simular que {p.displayName} acepta compartir
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted">Elige participantes para ver su disponibilidad.</p>
            )}
            <p className="small muted">Nunca mostramos títulos, lugares ni asistentes de otros eventos: solo libre, ocupado o desconocido.</p>
          </section>
          <section className="connect-disabled stack" aria-labelledby="conn">
            <h2 id="conn" style={{ fontSize: '1rem' }}>
              Conectar calendarios
            </h2>
            <p className="small">No disponible en este prototipo. Google y Microsoft se evaluarán más adelante, con consentimiento por cuenta y por reunión.</p>
            <div className="row">
              <button className="btn btn-small" disabled>
                Conectar Google (no disponible)
              </button>
              <button className="btn btn-small" disabled>
                Conectar Microsoft (no disponible)
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
