import type { AppState } from './repository';
import type { Therapist, TherapistAssignment } from '../domain/types';

/**
 * Optional real data for local demos, read from env/seed.local.json (git-ignored, never committed;
 * this repository is public). Only the demo state uses it. In production this data is entered by
 * wellbeing staff in the app and lives in the database.
 */
interface LocalSeed {
  therapists?: Therapist[];
  therapistAssignments?: Omit<TherapistAssignment, 'assignedAt'>[];
}

const files = import.meta.glob<LocalSeed>('../../env/seed.local.json', { eager: true, import: 'default' });
const seed: LocalSeed | undefined = Object.values(files)[0];

export const hasLocalSeed = !!seed;

export function withLocalSeed(state: AppState): AppState {
  if (!seed) return state;
  const therapists = [...state.therapists.filter((t) => !seed.therapists?.some((x) => x.id === t.id)), ...(seed.therapists ?? [])];
  const assigned = new Set((seed.therapistAssignments ?? []).map((a) => a.personId));
  const therapistAssignments = [
    ...state.therapistAssignments.filter((a) => !assigned.has(a.personId)),
    ...(seed.therapistAssignments ?? []).map((a) => ({ ...a, assignedAt: Date.now() })),
  ];
  return { ...state, therapists, therapistAssignments };
}
