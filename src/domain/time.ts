// Time-zone helpers built on Intl. Instants are epoch milliseconds (UTC); zones are IANA names.

export type Instant = number;

const partsCache = new Map<string, Intl.DateTimeFormat>();

function wallFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    partsCache.set(timeZone, f);
  }
  return f;
}

export interface WallTime {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
}

export function wallTimeIn(instant: Instant, timeZone: string): WallTime {
  const parts = wallFormatter(timeZone).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24, minute: get('minute') };
}

/** Offset of the zone from UTC at an instant, in milliseconds. */
export function zoneOffsetMs(instant: Instant, timeZone: string): number {
  const w = wallTimeIn(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  const truncated = instant - (((instant % 60000) + 60000) % 60000);
  return asUtc - truncated;
}

/**
 * Converts a local wall time in an IANA zone to a UTC instant.
 * Nonexistent times (spring-forward gap) resolve forward; ambiguous times (fall-back) resolve to the earlier instant.
 */
export function zonedWallTimeToInstant(
  year: number,
  month: number,
  day: number,
  minuteOfDay: number,
  timeZone: string,
): Instant {
  const guess = Date.UTC(year, month - 1, day, 0, minuteOfDay);
  const offset1 = zoneOffsetMs(guess - 0, timeZone);
  let candidate = guess - offset1;
  const offset2 = zoneOffsetMs(candidate, timeZone);
  if (offset2 !== offset1) {
    const alt = guess - offset2;
    const altOffset = zoneOffsetMs(alt, timeZone);
    candidate = altOffset === offset2 ? Math.min(alt, candidate) : Math.max(alt, candidate);
  }
  return candidate;
}

export function localDateKey(instant: Instant, timeZone: string): string {
  const w = wallTimeIn(instant, timeZone);
  return `${w.year}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`;
}

/** Short city-ish label for an IANA zone, e.g. "America/New_York" → "Nueva York". */
const ZONE_LABELS: Record<string, string> = {
  'America/Lima': 'Lima',
  'America/New_York': 'Nueva York',
  'America/Los_Angeles': 'Los Ángeles',
  'America/Chicago': 'Chicago',
  'Europe/Madrid': 'Madrid',
  'Asia/Tokyo': 'Tokio',
  UTC: 'UTC',
};

export function zoneLabel(timeZone: string): string {
  return ZONE_LABELS[timeZone] ?? timeZone.split('/').pop()?.replace(/_/g, ' ') ?? timeZone;
}

export function formatInZone(
  instant: Instant,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
): string {
  return new Intl.DateTimeFormat('es-PE', { timeZone, hourCycle: 'h23', ...options }).format(new Date(instant));
}

export function formatTimeInZone(instant: Instant, timeZone: string): string {
  return formatInZone(instant, timeZone, { hour: '2-digit', minute: '2-digit' });
}

export function formatDateInZone(instant: Instant, timeZone: string): string {
  return formatInZone(instant, timeZone, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Short zone abbreviation as Intl reports it (e.g. "GMT-5"). */
export function zoneAbbrev(instant: Instant, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('es-PE', { timeZone, timeZoneName: 'short' }).formatToParts(new Date(instant));
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
}
