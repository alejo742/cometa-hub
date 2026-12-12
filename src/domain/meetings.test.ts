import { describe, expect, it } from 'vitest';
import { findCommonSlots, intersect, normalize, subtract, union, workingIntervals, type ParticipantAvailability } from './meetings';
import { zonedWallTimeToInstant } from './time';

const H = 3_600_000;
const at = (iso: string) => Date.parse(iso);
const NOW = at('2026-12-03T14:00:00Z');
const weekdays = [1, 2, 3, 4, 5];

function person(over: Partial<ParticipantAvailability> & { personId: string }): ParticipantAvailability {
  return {
    displayName: over.personId,
    timeZone: 'America/New_York',
    consent: true,
    workingWindows: [{ weekdays, startMinute: 9 * 60, endMinute: 17 * 60 }],
    sources: [],
    manualFree: [],
    ...over,
  };
}

const fullCoverage = [{ start: at('2026-11-01T00:00:00Z'), end: at('2027-01-31T00:00:00Z') }];
const src = (id: string, busy: { start: number; end: number }[], extra: Partial<ParticipantAvailability['sources'][number]> = {}) => ({
  id,
  label: id,
  status: 'connected' as const,
  coverage: fullCoverage,
  busy,
  retrievedAt: NOW - 60_000,
  ...extra,
});

const MON = { start: at('2026-12-07T00:00:00Z'), end: at('2026-12-08T05:00:00Z') }; // covers Monday in NY
const opts = { range: MON, durationMinutes: 30, bufferMinutes: 0, now: NOW, maxStalenessMinutes: 24 * 60 };

describe('interval algebra', () => {
  it('normalizes and unions overlapping and touching intervals', () => {
    expect(union([{ start: 0, end: 10 }], [{ start: 5, end: 15 }, { start: 15, end: 20 }, { start: 30, end: 40 }])).toEqual([
      { start: 0, end: 20 },
      { start: 30, end: 40 },
    ]);
    expect(normalize([{ start: 5, end: 5 }])).toEqual([]);
  });
  it('intersects and subtracts', () => {
    expect(intersect([{ start: 0, end: 10 }, { start: 20, end: 30 }], [{ start: 5, end: 25 }])).toEqual([
      { start: 5, end: 10 },
      { start: 20, end: 25 },
    ]);
    expect(subtract([{ start: 0, end: 10 }], [{ start: 2, end: 3 }, { start: 8, end: 12 }])).toEqual([
      { start: 0, end: 2 },
      { start: 3, end: 8 },
    ]);
  });
});

describe('time zones', () => {
  it('handles the US spring-forward transition for working windows', () => {
    // Friday 2026-03-06 is EST (UTC-5); Monday 2026-03-09 is EDT (UTC-4).
    const range = { start: at('2026-03-06T00:00:00Z'), end: at('2026-03-10T00:00:00Z') };
    const w = workingIntervals([{ weekdays, startMinute: 540, endMinute: 1020 }], 'America/New_York', range);
    expect(w).toEqual([
      { start: at('2026-03-06T14:00:00Z'), end: at('2026-03-06T22:00:00Z') },
      { start: at('2026-03-09T13:00:00Z'), end: at('2026-03-09T21:00:00Z') },
    ]);
  });
  it('resolves nonexistent local times forward', () => {
    expect(zonedWallTimeToInstant(2026, 3, 8, 150, 'America/New_York')).toBe(at('2026-03-08T07:30:00Z'));
  });
  it('supports windows that cross midnight', () => {
    const range = { start: at('2026-12-07T00:00:00Z'), end: at('2026-12-09T00:00:00Z') };
    const w = workingIntervals([{ weekdays: [1], startMinute: 22 * 60, endMinute: 2 * 60 }], 'America/Lima', range);
    expect(w).toEqual([{ start: at('2026-12-08T03:00:00Z'), end: at('2026-12-08T07:00:00Z') }]);
  });
});

describe('findCommonSlots', () => {
  it('unions busy time across multiple accounts of one participant', () => {
    const a = person({
      personId: 'a',
      sources: [
        src('personal', [{ start: at('2026-12-07T14:00:00Z'), end: at('2026-12-07T18:00:00Z') }]), // 9–13 NY
        src('uni', [{ start: at('2026-12-07T17:30:00Z'), end: at('2026-12-07T21:00:00Z') }]), // 12:30–16 NY
      ],
    });
    const b = person({ personId: 'b', sources: [src('b', [])] });
    const r = findCommonSlots([a, b], opts);
    expect(r.kind).toBe('slots');
    if (r.kind !== 'slots') return;
    expect(r.commonWindows).toEqual([{ start: at('2026-12-07T21:00:00Z'), end: at('2026-12-07T22:00:00Z') }]);
    expect(r.slots.map((s) => s.start)).toEqual([at('2026-12-07T21:00:00Z'), at('2026-12-07T21:30:00Z')]);
  });

  it('applies buffers around busy time', () => {
    const a = person({ personId: 'a', sources: [src('x', [{ start: at('2026-12-07T14:00:00Z'), end: at('2026-12-07T21:00:00Z') }])] });
    const b = person({ personId: 'b', sources: [src('b', [])] });
    const r = findCommonSlots([a, b], { ...opts, bufferMinutes: 15 });
    expect(r.kind).toBe('slots');
    if (r.kind === 'slots') expect(r.commonWindows).toEqual([{ start: at('2026-12-07T21:15:00Z'), end: at('2026-12-07T22:00:00Z') }]);
  });

  it('intersects across different time zones', () => {
    const ny = person({ personId: 'ny', sources: [src('ny', [])] });
    const madrid = person({
      personId: 'mad',
      timeZone: 'Europe/Madrid',
      workingWindows: [{ weekdays, startMinute: 9 * 60, endMinute: 19 * 60 }],
      sources: [src('mad', [])],
    });
    const r = findCommonSlots([ny, madrid], { ...opts, durationMinutes: 60 });
    expect(r.kind).toBe('slots');
    // NY 9:00–13:00 == 14:00–18:00Z, Madrid 9:00–19:00 == 08:00–18:00Z.
    if (r.kind === 'slots') expect(r.commonWindows).toEqual([{ start: at('2026-12-07T14:00:00Z'), end: at('2026-12-07T18:00:00Z') }]);
  });

  it('treats people without calendars as unknown, not free', () => {
    const a = person({ personId: 'a', sources: [src('a', [])] });
    const b = person({ personId: 'b' });
    const r = findCommonSlots([a, b], opts);
    expect(r.kind).toBe('no-common-time');
    expect(r.participants.find((p) => p.personId === 'b')?.coverage).toBe('unknown');
  });

  it('uses explicit manual availability for people without calendars', () => {
    const a = person({ personId: 'a', sources: [src('a', [])] });
    const b = person({ personId: 'b', manualFree: [{ start: at('2026-12-07T19:00:00Z'), end: at('2026-12-07T20:00:00Z') }] });
    const r = findCommonSlots([a, b], opts);
    expect(r.kind).toBe('slots');
    if (r.kind === 'slots') expect(r.slots).toHaveLength(2);
  });

  it('treats disconnected and stale sources as unknown', () => {
    const a = person({ personId: 'a', sources: [src('a', [])] });
    const disconnected = person({ personId: 'd', sources: [src('d', [], { status: 'disconnected' })] });
    const stale = person({ personId: 's', sources: [src('s', [], { retrievedAt: NOW - 3 * 24 * H })] });
    const r1 = findCommonSlots([a, disconnected], opts);
    const r2 = findCommonSlots([a, stale], opts);
    expect(r1.kind).toBe('no-common-time');
    expect(r2.kind).toBe('no-common-time');
    expect(r2.participants[1].sources[0].reason).toBe('stale');
  });

  it('a disconnected second account makes otherwise-known time unknown', () => {
    const a = person({ personId: 'a', sources: [src('ok', []), src('gone', [], { status: 'disconnected' })] });
    const b = person({ personId: 'b', sources: [src('b', [])] });
    expect(findCommonSlots([a, b], opts).kind).toBe('no-common-time');
  });

  it('reports partial coverage and only uses covered time', () => {
    const a = person({ personId: 'a', sources: [src('a', [])] });
    const b = person({ personId: 'b', sources: [src('b', [], { coverage: [{ start: at('2026-12-07T14:00:00Z'), end: at('2026-12-07T16:00:00Z') }] })] });
    const r = findCommonSlots([a, b], opts);
    expect(r.kind).toBe('slots');
    if (r.kind !== 'slots') return;
    expect(r.participants[1].coverage).toBe('partial');
    expect(r.commonWindows).toEqual([{ start: at('2026-12-07T14:00:00Z'), end: at('2026-12-07T16:00:00Z') }]);
  });

  it('blocks when a participant has not consented', () => {
    const a = person({ personId: 'a', sources: [src('a', [])] });
    const b = person({ personId: 'b', consent: false, sources: [src('b', [])] });
    const r = findCommonSlots([a, b], opts);
    expect(r).toMatchObject({ kind: 'blocked', reason: 'missing-consent' });
  });

  it('returns no-common-time with suggestions when zones never overlap', () => {
    const ny = person({ personId: 'ny', sources: [src('ny', [])] });
    const tokyo = person({ personId: 'tyo', timeZone: 'Asia/Tokyo', sources: [src('t', [])] });
    const r = findCommonSlots([ny, tokyo], { ...opts, range: { start: at('2026-12-07T00:00:00Z'), end: at('2026-12-12T00:00:00Z') } });
    expect(r.kind).toBe('no-common-time');
    if (r.kind === 'no-common-time') expect(r.suggestions.length).toBeGreaterThan(0);
  });

  it('rejects slots shorter than the duration', () => {
    const a = person({ personId: 'a', sources: [src('a', [])], manualFree: [] });
    const b = person({ personId: 'b', manualFree: [{ start: at('2026-12-07T19:00:00Z'), end: at('2026-12-07T19:20:00Z') }] });
    expect(findCommonSlots([a, b], opts).kind).toBe('no-common-time');
  });

  it('keeps a common window that starts off the 30-minute grid', () => {
    // 19:15–19:50 UTC fits a 30-minute meeting only at 19:15; the grid alone would miss it.
    const a = person({ personId: 'a', sources: [src('a', [])] });
    const b = person({ personId: 'b', manualFree: [{ start: at('2026-12-07T19:15:00Z'), end: at('2026-12-07T19:50:00Z') }] });
    const r = findCommonSlots([a, b], opts);
    expect(r.kind).toBe('slots');
    if (r.kind === 'slots') expect(r.slots.map((x) => new Date(x.start).toISOString())).toEqual(['2026-12-07T19:15:00.000Z']);
  });

  it('offers the off-grid window start and then grid-aligned starts', () => {
    const a = person({ personId: 'a', sources: [src('a', [])] });
    const b = person({ personId: 'b', manualFree: [{ start: at('2026-12-07T19:15:00Z'), end: at('2026-12-07T20:30:00Z') }] });
    const r = findCommonSlots([a, b], opts);
    if (r.kind !== 'slots') throw new Error(r.kind);
    expect(r.slots.map((x) => new Date(x.start).toISOString().slice(11, 16))).toEqual(['19:15', '19:30', '20:00']);
  });
});
