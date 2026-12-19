import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { withLocalSeed } from '../data/localSeed';
import { initialState, Repository, type AppState } from '../data/repository';
import { getMode } from '../data/mode';
import { DEFAULT_MOTION, effectiveVariant, type ExperimentId, type MotionPreferences } from '../motion/experiments';

const STATE_KEY = 'cometa-hub-prototype:synthetic-state:v1';
const MOTION_KEY = 'cometa-hub-prototype:motion:v1';
const PREFS_KEY = 'cometa-hub-prototype:prefs:v1';

/**
 * Only synthetic state is ever persisted, and only when the person opts in.
 * Local file selections are stripped to a placeholder so no real file name is stored.
 */
function sanitizeForStorage(s: AppState): AppState {
  const copy = structuredClone(s);
  const scrub = (ev: { origin: string; fileName: string; checksum: string }) => {
    if (ev.origin === 'local-selection') {
      ev.fileName = 'archivo local (nombre no guardado)';
      ev.checksum = 'local-no-guardado';
    }
  };
  for (const sub of copy.submissions) {
    sub.draft?.evidence.forEach(scrub);
    sub.revisions.forEach((r) => r.evidence.forEach(scrub));
  }
  return copy;
}

function loadStoredState(): AppState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppState;
    return parsed.schema === 3 ? parsed : null;
  } catch {
    return null;
  }
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

interface Prefs {
  persistSynthetic: boolean;
  simulateNetworkFailure: boolean;
}

const storedPrefs = loadJSON<Prefs>(PREFS_KEY, { persistSynthetic: false, simulateNetworkFailure: false });
export const repo = new Repository((storedPrefs.persistSynthetic && loadStoredState()) || withLocalSeed(initialState()));

export function useAppState(): AppState {
  return useSyncExternalStore(repo.subscribe, repo.getState);
}

export type Role = 'member' | 'staff';

interface Ctx {
  role: Role;
  setRole: (r: Role) => void;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  motion: MotionPreferences;
  setMotion: (m: MotionPreferences) => void;
  resolvedIntensity: 'calm' | 'expressive' | 'reduced';
  variant: (id: ExperimentId) => 'a' | 'b' | 'off';
  announce: (msg: string) => void;
  resetDemo: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppProvider missing');
  return c;
}

function useSystemReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>('member');
  const [prefs, setPrefsState] = useState<Prefs>(storedPrefs);
  const [motion, setMotionState] = useState<MotionPreferences>(() => {
    const m = loadJSON<MotionPreferences>(MOTION_KEY, DEFAULT_MOTION);
    return { ...m, experiments: { ...DEFAULT_MOTION.experiments, ...m.experiments } };
  });
  const systemReduced = useSystemReducedMotion();
  const resolvedIntensity = motion.intensity === 'system' ? (systemReduced ? 'reduced' : 'expressive') : motion.intensity;

  // Live region text. Toggling a counter makes repeated identical messages re-announce.
  const [message, setMessage] = useState({ text: '', n: 0 });
  const announce = useCallback((text: string) => setMessage((m) => ({ text, n: m.n + 1 })), []);

  useEffect(() => {
    document.documentElement.dataset.motion = resolvedIntensity;
    document.documentElement.dataset.slowmo = String(motion.slowMotion);
  }, [resolvedIntensity, motion.slowMotion]);

  useEffect(() => localStorage.setItem(MOTION_KEY, JSON.stringify(motion)), [motion]);
  useEffect(() => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)), [prefs]);

  const persistRef = useRef(prefs.persistSynthetic);
  persistRef.current = prefs.persistSynthetic;
  useEffect(() => {
    const save = () => {
      // Connected-mode data is never written to browser storage.
      if (persistRef.current && getMode() === 'demo') localStorage.setItem(STATE_KEY, JSON.stringify(sanitizeForStorage(repo.getState())));
    };
    save();
    const unsub = repo.subscribe(save);
    return () => {
      unsub();
    };
  }, [prefs.persistSynthetic]);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...p };
      if (p.persistSynthetic === false) localStorage.removeItem(STATE_KEY);
      return next;
    });
  }, []);

  const resetDemo = useCallback(() => {
    localStorage.removeItem(STATE_KEY);
    localStorage.removeItem(MOTION_KEY);
    localStorage.removeItem(PREFS_KEY);
    if (getMode() === 'demo') repo.replace(withLocalSeed(initialState()));
    setMotionState(DEFAULT_MOTION);
    setPrefsState({ persistSynthetic: false, simulateNetworkFailure: false });
    announce('Demo reiniciada con los datos sintéticos originales.');
  }, [announce]);

  const value = useMemo<Ctx>(
    () => ({
      role,
      setRole,
      prefs,
      setPrefs,
      motion,
      setMotion: setMotionState,
      resolvedIntensity,
      variant: (id) => (resolvedIntensity === 'reduced' ? 'off' : effectiveVariant(motion, id)),
      announce,
      resetDemo,
    }),
    [role, prefs, setPrefs, motion, resolvedIntensity, announce, resetDemo],
  );

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {message.n % 2 === 0 ? message.text : ''}
      </div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {message.n % 2 === 1 ? message.text : ''}
      </div>
    </AppCtx.Provider>
  );
}

/** Simulated latency for repository calls so loading states are visible. Not tied to animation. */
export function simulateLatency(ms = 450): Promise<void> {
  if (getMode() === 'remote') return Promise.resolve(); // real network latency instead
  return new Promise((r) => setTimeout(r, ms));
}
