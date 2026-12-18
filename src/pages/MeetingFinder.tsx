import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { repo, simulateLatency, useApp, useAppState } from '../app/AppContext';
import { ME, at } from '../data/fixtures';
import { personName } from '../data/selectors';
import { findCommonSlots, type ParticipantAvailability, type ParticipantReport, type Slot } from '../domain/meetings';
import { formatInZone, zoneAbbrev, zoneLabel } from '../domain/time';
import type { MeetingRequest } from '../domain/types';
import { Button, Callout, Field, PageHead } from '../ui/components';
import { CircleAlert, Send } from 'lucide-react';
import { now as clockNow } from '../data/clock';

const COVERAGE_TEXT: Record<ParticipantReport['coverage'], string> = {
  complete: 'disponibilidad conocida',
  partial: 'disponibilidad parcial',
  unknown: 'no sabemos si está libre',
  'no-consent': 'aún no comparte su disponibilidad',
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
        <PageHead title="Propuesta enviada" />
        <div className="card green shadow stack" tabIndex={-1}>
          <p className="eyebrow">{created.title}</p>
          {zones.map((z) => (
            <p key={z} style={{ fontSize: '1.2rem' }}>
              <strong>{formatInZone(created.proposedSlot.start, z)}</strong> – {formatInZone(created.proposedSlot.end, z, { hour: '2-digit', minute: '2-digit' })} · {zoneLabel(z)} ({zoneAbbrev(created.proposedSlot.start, z)})
            </p>
          ))}
          <p>Con {other.map((p) => personName(s, p)).join(', ')}</p>
          <div className="row">
            <Link className="btn btn-primary" to="/comunidad/solicitudes">
              Mis solicitudes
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

  const reports = outcome && 'participants' in outcome ? outcome.participants : [];
  return (
    <div className="stack">
      <PageHead title="Agendar reunión" meta={offer ? <span>Con {personName(s, offer.personId)} · {mentorship!.topic}</span> : undefined} />

      <fieldset>
        <legend className="field-title">Con quién</legend>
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

      {reports.filter((r) => r.personId !== ME && r.coverage !== 'complete').length > 0 && (
        <ul className="coverage-list">
          {reports
            .filter((r) => r.personId !== ME && r.coverage !== 'complete')
            .map((p) => (
              <li key={p.personId} className="row" style={{ gap: 'var(--s-2)' }}>
                <CircleAlert size={16} aria-hidden="true" />
                <span>
                  <strong>{p.displayName}</strong> · {COVERAGE_TEXT[p.coverage]}
                </span>
                {p.coverage === 'no-consent' && (
                  <Button size="small" kind="ghost" onClick={() => repo.setMeetingConsent(p.personId, true)}>
                    Simular que acepta
                  </Button>
                )}
              </li>
            ))}
        </ul>
      )}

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
        <Field id="buf" label="Margen">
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
        <Field id="to" label="Hasta" error={!rangeValid ? 'Debe ser igual o posterior a «Desde».' : undefined}>
          <input id="to" className="input" type="date" value={to} onChange={(e) => (setTo(e.target.value), setSelected(null))} aria-invalid={!rangeValid} />
        </Field>
      </div>

      <section className="stack" aria-labelledby="slots" aria-live="polite">
        <h2 id="slots" className="field-title">
          Horarios en común
        </h2>
        {participants.length === 0 && <p className="muted">Elige al menos una persona.</p>}
        {outcome?.kind === 'blocked' && outcome.reason === 'missing-consent' && <Callout tone="warn">Falta que acepten compartir su disponibilidad.</Callout>}
        {outcome?.kind === 'no-common-time' && (
          <div className="stack">
            <Callout title="No hay un horario común" />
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
                  announce('Propuesta enviada.');
                }}
              >
                <Send size={18} aria-hidden="true" /> Enviar propuesta
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
