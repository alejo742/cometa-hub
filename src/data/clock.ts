import { getMode } from './mode';

/**
 * The synthetic fixtures describe the week of 3 December 2026 (deadlines, meetings, availability).
 * In demo mode the app's clock starts at that moment and then advances in real time, so the demo
 * reads the same whichever day it is opened. Connected mode uses the real clock.
 */
export const DEMO_START = Date.parse('2026-12-03T14:00:00Z');
const bootedAt = Date.now();

export function now(): number {
  return getMode() === 'demo' ? DEMO_START + (Date.now() - bootedAt) : Date.now();
}

/** Today's date (YYYY-MM-DD, UTC) on the app clock. */
export const todayIso = () => new Date(now()).toISOString().slice(0, 10);
