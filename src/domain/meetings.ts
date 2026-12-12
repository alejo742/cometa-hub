// Pure meeting-finder logic. Inputs are synthetic free/busy data; outputs are proposals, never bookings.
// Missing or untrustworthy availability is treated as UNKNOWN, never as free.

import { type Instant, wallTimeIn, zonedWallTimeToInstant } from './time';

export interface Interval {
  start: Instant;
  end: Instant;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export interface WorkingWindow {
  /** 0 = Sunday … 6 = Saturday, in the participant's own zone. */
  weekdays: number[];
  /** Minutes after local midnight. If endMinute <= startMinute the window crosses midnight. */
  startMinute: number;
  endMinute: number;
}

export type SourceStatus = 'connected' | 'disconnected' | 'error';

/** One selected calendar account's busy data (synthetic in this prototype). No titles or attendees are stored. */
export interface BusySource {
  id: string;
  label: string;
  status: SourceStatus;
  /** Intervals this source actually reports on. Outside coverage, the source tells us nothing. */
  coverage: Interval[];
  busy: Interval[];
  retrievedAt: Instant;
}

export interface ParticipantAvailability {
  personId: string;
  displayName: string;
  timeZone: string;
  /** Explicit consent to use availability for THIS meeting request. */
  consent: boolean;
  workingWindows: WorkingWindow[];
  sources: BusySource[];
  /** Explicit manual free time for people without connected calendars. Known-free by declaration. */
  manualFree: Interval[];
}

export interface SearchOptions {
  range: Interval;
  durationMinutes: number;
  bufferMinutes: number;
  now: Instant;
  /** Busy data older than this is stale and therefore unknown. */
  maxStalenessMinutes: number;
  slotStepMinutes?: number;
  maxSlots?: number;
}

export type CoverageLevel = 'complete' | 'partial' | 'unknown' | 'no-consent';

export interface SourceReport {
  id: string;
  label: string;
  usable: boolean;
  reason: 'ok' | 'disconnected' | 'error' | 'stale' | 'partial';
}

export interface ParticipantReport {
  personId: string;
  displayName: string;
  timeZone: string;
  coverage: CoverageLevel;
  /** Fraction (0–1) of working time in range whose availability is known. */
  knownFraction: number;
  sources: SourceReport[];
  usesManualAvailability: boolean;
}

export interface Slot extends Interval {
  /** All participants' availability is known for this slot. Always true for returned slots. */
  confidence: 'known';
}

export type SearchOutcome =
  | { kind: 'slots'; slots: Slot[]; commonWindows: Interval[]; participants: ParticipantReport[] }
  | { kind: 'no-common-time'; participants: ParticipantReport[]; suggestions: string[] }
  | { kind: 'blocked'; participants: ParticipantReport[]; reason: 'missing-consent' | 'no-participants' | 'invalid-options' };

// ---------------------------------------------------------------- interval algebra

export function normalize(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start || a.end - b.end);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ start: i.start, end: i.end });
  }
  return out;
}

export const union = (...sets: readonly Interval[][]): Interval[] => normalize(sets.flat());

export function intersect(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const A = normalize(a);
  const B = normalize(b);
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < A.length && j < B.length) {
    const start = Math.max(A[i].start, B[j].start);
    const end = Math.min(A[i].end, B[j].end);
    if (end > start) out.push({ start, end });
    if (A[i].end < B[j].end) i++;
    else j++;
  }
  return out;
}

export function subtract(from: readonly Interval[], remove: readonly Interval[]): Interval[] {
  const R = normalize(remove);
  const out: Interval[] = [];
  for (const f of normalize(from)) {
    let cursor = f.start;
    for (const r of R) {
      if (r.end <= cursor) continue;
      if (r.start >= f.end) break;
      if (r.start > cursor) out.push({ start: cursor, end: r.start });
      cursor = Math.max(cursor, r.end);
      if (cursor >= f.end) break;
    }
    if (cursor < f.end) out.push({ start: cursor, end: f.end });
  }
  return out;
}

export const totalLength = (xs: readonly Interval[]) => normalize(xs).reduce((s, i) => s + (i.end - i.start), 0);

// ---------------------------------------------------------------- per-participant

/** Expands working windows (local wall-clock rules) into UTC intervals overlapping the range. */
export function workingIntervals(windows: readonly WorkingWindow[], timeZone: string, range: Interval): Interval[] {
  const out: Interval[] = [];
  // Walk local calendar days from one day before to one day after the range to catch cross-midnight windows.
  const startLocal = wallTimeIn(range.start - DAY, timeZone);
  const days = Math.ceil((range.end - range.start) / DAY) + 3;
  for (let d = 0; d < days; d++) {
    const date = new Date(Date.UTC(startLocal.year, startLocal.month - 1, startLocal.day + d));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    const weekday = date.getUTCDay();
    for (const w of windows) {
      if (!w.weekdays.includes(weekday)) continue;
      const start = zonedWallTimeToInstant(y, m, day, w.startMinute, timeZone);
      const end =
        w.endMinute > w.startMinute
          ? zonedWallTimeToInstant(y, m, day, w.endMinute, timeZone)
          : zonedWallTimeToInstant(y, m, day + 1, w.endMinute, timeZone);
      out.push({ start, end });
    }
  }
  return intersect(out, [range]);
}

interface ParticipantFree {
  report: ParticipantReport;
  free: Interval[];
}

export function participantFree(p: ParticipantAvailability, opts: SearchOptions): ParticipantFree {
  const working = workingIntervals(p.workingWindows, p.timeZone, opts.range);
  const workingTotal = totalLength(working);

  const sourceReports: SourceReport[] = p.sources.map((s) => {
    if (s.status === 'disconnected') return { id: s.id, label: s.label, usable: false, reason: 'disconnected' };
    if (s.status === 'error') return { id: s.id, label: s.label, usable: false, reason: 'error' };
    if (opts.now - s.retrievedAt > opts.maxStalenessMinutes * MINUTE)
      return { id: s.id, label: s.label, usable: false, reason: 'stale' };
    const covered = intersect(s.coverage, working);
    const partial = totalLength(covered) < workingTotal;
    return { id: s.id, label: s.label, usable: true, reason: partial ? 'partial' : 'ok' };
  });

  if (!p.consent) {
    return {
      free: [],
      report: {
        personId: p.personId,
        displayName: p.displayName,
        timeZone: p.timeZone,
        coverage: 'no-consent',
        knownFraction: 0,
        sources: sourceReports,
        usesManualAvailability: false,
      },
    };
  }

  // Calendar-derived knowledge requires every selected source to cover the time:
  // a busy event could hide in any source we cannot see.
  let calendarFree: Interval[] = [];
  if (p.sources.length > 0) {
    let known: Interval[] = working;
    p.sources.forEach((s, idx) => {
      known = sourceReports[idx].usable ? intersect(known, s.coverage) : [];
    });
    const buffer = opts.bufferMinutes * MINUTE;
    const busy = union(...p.sources.map((s) => s.busy)).map((b) => ({ start: b.start - buffer, end: b.end + buffer }));
    calendarFree = subtract(known, busy);
    // Known coverage includes busy time; track it separately for the knownFraction.
    known = normalize(known);
    const manualKnown = intersect(p.manualFree, working);
    const knownAll = union(known, manualKnown);
    const fraction = workingTotal === 0 ? 0 : totalLength(knownAll) / workingTotal;
    const free = union(calendarFree, manualKnown);
    return {
      free,
      report: {
        personId: p.personId,
        displayName: p.displayName,
        timeZone: p.timeZone,
        coverage: fraction >= 0.999 ? 'complete' : fraction > 0 ? 'partial' : 'unknown',
        knownFraction: fraction,
        sources: sourceReports,
        usesManualAvailability: manualKnown.length > 0,
      },
    };
  }

  // No calendars: only explicit manual availability counts. Everything else is unknown.
  const manualKnown = intersect(p.manualFree, working);
  const fraction = workingTotal === 0 ? 0 : totalLength(manualKnown) / workingTotal;
  return {
    free: manualKnown,
    report: {
      personId: p.personId,
      displayName: p.displayName,
      timeZone: p.timeZone,
      // Manual availability declares free windows; the remaining time is unknown, so coverage is partial.
      coverage: manualKnown.length > 0 ? 'partial' : 'unknown',
      knownFraction: fraction,
      sources: sourceReports,
      usesManualAvailability: manualKnown.length > 0,
    },
  };
}

// ---------------------------------------------------------------- search

export function findCommonSlots(participants: readonly ParticipantAvailability[], opts: SearchOptions): SearchOutcome {
  if (participants.length < 2) return { kind: 'blocked', participants: [], reason: 'no-participants' };
  if (opts.durationMinutes <= 0 || opts.range.end <= opts.range.start || opts.bufferMinutes < 0)
    return { kind: 'blocked', participants: [], reason: 'invalid-options' };

  const results = participants.map((p) => participantFree(p, opts));
  const reports = results.map((r) => r.report);

  if (reports.some((r) => r.coverage === 'no-consent'))
    return { kind: 'blocked', participants: reports, reason: 'missing-consent' };

  let common: Interval[] = [opts.range];
  for (const r of results) common = intersect(common, r.free);
  const duration = opts.durationMinutes * MINUTE;
  const windows = common.filter((w) => w.end - w.start >= duration);

  if (windows.length === 0) {
    const suggestions = ['Amplía el rango de fechas.', 'Prueba una duración más corta.'];
    if (reports.some((r) => r.coverage !== 'complete'))
      suggestions.push('Pide disponibilidad manual a quien tiene horarios desconocidos.');
    suggestions.push('Propón un horario manualmente y pide confirmación.');
    return { kind: 'no-common-time', participants: reports, suggestions };
  }

  const step = (opts.slotStepMinutes ?? 30) * MINUTE;
  const maxSlots = opts.maxSlots ?? 12;
  const slots: Slot[] = [];
  for (const w of windows) {
    // The window's own start is always a candidate, so a window opening at :15 (or
    // shortened by a buffer) is never missed. Later candidates follow the UTC step grid
    // so slots look tidy across zones.
    if (w.start % step !== 0 && w.start + duration <= w.end) {
      slots.push({ start: w.start, end: w.start + duration, confidence: 'known' });
      if (slots.length >= maxSlots) break;
    }
    let start = Math.ceil(w.start / step) * step;
    while (start + duration <= w.end && slots.length < maxSlots) {
      slots.push({ start, end: start + duration, confidence: 'known' });
      start += step;
    }
    if (slots.length >= maxSlots) break;
  }
  if (slots.length === 0) {
    return {
      kind: 'no-common-time',
      participants: reports,
      suggestions: ['Las ventanas comunes son más cortas que la duración elegida; prueba una duración menor.'],
    };
  }
  return { kind: 'slots', slots, commonWindows: windows, participants: reports };
}
