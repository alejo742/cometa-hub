import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Session as AuthSession } from '@supabase/supabase-js';
import { backendConfigured, supabase } from '../lib/supabase';
import { DEMO_ME, DEMO_REVIEWER, setIdentity } from '../data/fixtures';
import { getMode, setMode } from '../data/mode';
import { refresh } from '../data/api';
import { whoAmI } from '../data/remote';
import { withLocalSeed } from '../data/localSeed';
import { initialState } from '../data/repository';
import { repo, useApp } from './AppContext';
import { Button, Callout, Field } from '../ui/components';

/** A UI preference only (no personal data): whether this browser chose the demo instead of signing in. */
const DEMO_CHOICE_KEY = 'cometa-hub:demo-choice:v1';

export type SessionState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'demo' }
  | { kind: 'unlinked'; email: string }
  | { kind: 'ready'; email: string; personId: string; isStaff: boolean; staffOnly: boolean }
  | { kind: 'error'; message: string };

interface SessionCtx {
  state: SessionState;
  enterDemo: () => void;
  leaveDemo: () => void;
  signOut: () => Promise<void>;
  recheck: () => Promise<void>;
}

const Ctx = createContext<SessionCtx | null>(null);

export function useSession(): SessionCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('SessionProvider missing');
  return c;
}

function switchToDemoIdentity() {
  setMode('demo');
  setIdentity(DEMO_ME, DEMO_REVIEWER);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { setRole } = useApp();
  const [state, setState] = useState<SessionState>(() =>
    !backendConfigured || localStorage.getItem(DEMO_CHOICE_KEY) === 'demo' ? { kind: 'demo' } : { kind: 'loading' },
  );
  const loadedFor = useRef<string | null>(null);

  const load = useCallback(
    async (session: AuthSession | null) => {
      if (localStorage.getItem(DEMO_CHOICE_KEY) === 'demo' || !backendConfigured) return;
      if (!session) {
        loadedFor.current = null;
        if (getMode() === 'remote') {
          switchToDemoIdentity();
          repo.replace(withLocalSeed(initialState()));
        }
        setState({ kind: 'signed-out' });
        return;
      }
      if (loadedFor.current === session.user.id) return;
      setState({ kind: 'loading' });
      try {
        const me = await whoAmI();
        const email = session.user.email ?? '';
        if (!me.personId) {
          setState({ kind: 'unlinked', email });
          return;
        }
        setMode('remote');
        // In connected mode the signed-in person is both the member and (if staff) the reviewer.
        setIdentity(me.personId, me.personId);
        repo.replace(withLocalSeed(initialState())); // synthetic community/meeting fixtures; server data is merged over them
        await refresh();
        loadedFor.current = session.user.id;
        // Team accounts without a membership have no member space; they work in the staff view only.
        const staffOnly = me.isStaff && !repo.getState().memberships.some((m) => m.personId === me.personId);
        setRole(staffOnly ? 'staff' : 'member');
        setState({ kind: 'ready', email, personId: me.personId, isStaff: me.isStaff, staffOnly });
      } catch {
        switchToDemoIdentity();
        setState({ kind: 'error', message: 'No pudimos cargar tus datos. Revisa tu conexión e inténtalo otra vez.' });
      }
    },
    [setRole],
  );

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase advises not to await other client calls inside this callback.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') setTimeout(() => void load(session), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const enterDemo = useCallback(() => {
    localStorage.setItem(DEMO_CHOICE_KEY, 'demo');
    switchToDemoIdentity();
    if (getMode() === 'demo') repo.replace(withLocalSeed(initialState()));
    setState({ kind: 'demo' });
  }, []);

  const leaveDemo = useCallback(() => {
    localStorage.removeItem(DEMO_CHOICE_KEY);
    setRole('member');
    setState({ kind: 'loading' });
    void supabase?.auth.getSession().then(({ data }) => load(data.session));
  }, [load, setRole]);

  const signOut = useCallback(async () => {
    loadedFor.current = null;
    await supabase?.auth.signOut();
    switchToDemoIdentity();
    repo.replace(withLocalSeed(initialState()));
    setRole('member');
    setState({ kind: 'signed-out' });
  }, [setRole]);

  const recheck = useCallback(async () => {
    loadedFor.current = null;
    const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
    await load(data.session);
  }, [load]);

  return <Ctx.Provider value={{ state, enterDemo, leaveDemo, signOut, recheck }}>{children}</Ctx.Provider>;
}

// ---------------------------------------------------------------- screens

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="main" className="auth-shell">
      <div className="auth-card card stack">
        <p className="wordmark-text auth-wordmark" aria-hidden="true">
          cometa<span>·</span>hub
        </p>
        <h1 className="screen-title" tabIndex={-1} data-page-title>
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}

const AUTH_ERRORS: [RegExp, string][] = [
  [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
  [/email not confirmed/i, 'Primero confirma tu correo con el enlace que te enviamos.'],
  [/already registered|already exists/i, 'Ya existe una cuenta con ese correo. Inicia sesión.'],
  [/password should be at least|weak/i, 'La contraseña es muy corta: usa al menos 8 caracteres.'],
  [/rate limit|too many/i, 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'],
  [/signups not allowed|signup is disabled/i, 'El registro está cerrado. Pide una invitación al equipo.'],
];
const authMessage = (m: string) => AUTH_ERRORS.find(([re]) => re.test(m))?.[1] ?? 'No pudimos completar el acceso. Inténtalo otra vez.';

function SignIn() {
  const { enterDemo } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<null | 'signin' | 'signup' | 'link'>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  async function run(kind: 'signin' | 'signup' | 'link', e?: FormEvent) {
    e?.preventDefault();
    if (!supabase) return;
    setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setMsg({ tone: 'error', text: 'Escribe un correo válido.' });
    if (kind !== 'link' && password.length < 8) return setMsg({ tone: 'error', text: 'La contraseña necesita al menos 8 caracteres.' });
    setBusy(kind);
    // Return to the page that was opened (e.g. an opportunity link shared by email).
    const redirect = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    const res =
      kind === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : kind === 'signup'
          ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
          : await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
    setBusy(null);
    if (res.error) return setMsg({ tone: 'error', text: authMessage(res.error.message) });
    if (kind === 'link') return setMsg({ tone: 'ok', text: `Te enviamos un enlace de acceso a ${email}. Ábrelo en este navegador.` });
    if (kind === 'signup' && !res.data.session) return setMsg({ tone: 'ok', text: `Revisa ${email} y confirma tu cuenta para entrar.` });
  }

  return (
    <Shell title="Entra a tu espacio">
      <p>Usa el correo con el que el equipo te invitó. Si aún no tienes acceso, puedes explorar la demo con datos ficticios.</p>
      <form className="stack" onSubmit={(e) => void run('signin', e)} noValidate>
        <Field id="auth-email" label="Correo">
          <input id="auth-email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field id="auth-password" label="Contraseña" hint="Al menos 8 caracteres. No la necesitas para el enlace por correo.">
          <input
            id="auth-password"
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {msg && (
          <div role={msg.tone === 'ok' ? 'status' : undefined}>
            <Callout tone={msg.tone}>{msg.text}</Callout>
          </div>
        )}
        <div className="row">
          <Button kind="primary" type="submit" loading={busy === 'signin'} disabled={!!busy}>
            Entrar
          </Button>
          <Button onClick={() => void run('signup')} loading={busy === 'signup'} disabled={!!busy}>
            Crear cuenta
          </Button>
          <Button kind="ghost" onClick={() => void run('link')} loading={busy === 'link'} disabled={!!busy}>
            Enviarme un enlace
          </Button>
        </div>
      </form>
      <hr className="auth-rule" />
      <div className="stack">
        <p className="small muted">La demo usa datos ficticios, funciona sin cuenta y no guarda nada en el servidor.</p>
        <div>
          <Button kind="ghost" onClick={enterDemo}>
            Explorar la demo
          </Button>
        </div>
      </div>
    </Shell>
  );
}

function Unlinked({ email }: { email: string }) {
  const { signOut, recheck, enterDemo } = useSession();
  const [busy, setBusy] = useState(false);
  return (
    <Shell title="Tu cuenta aún no está vinculada">
      <p>
        Entraste como <strong>{email}</strong>, pero todavía no está conectada a un perfil de la comunidad. Por seguridad no mostramos ningún dato hasta
        que el equipo la vincule.
      </p>
      <p className="small muted">Cuando te confirmen, vuelve a comprobar. No necesitas crear otra cuenta.</p>
      <div className="row">
        <Button
          kind="primary"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            await recheck();
            setBusy(false);
          }}
        >
          Volver a comprobar
        </Button>
        <Button onClick={() => void signOut()}>Cerrar sesión</Button>
        <Button kind="ghost" onClick={enterDemo}>
          Explorar la demo
        </Button>
      </div>
    </Shell>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { state, recheck, enterDemo } = useSession();

  if (state.kind === 'demo' || state.kind === 'ready') return <>{children}</>;
  if (state.kind === 'loading')
    return (
      <Shell title="Cargando tu espacio…">
        <p className="muted" role="status">
          Un momento.
        </p>
      </Shell>
    );
  if (state.kind === 'unlinked') return <Unlinked email={state.email} />;
  if (state.kind === 'error')
    return (
      <Shell title="No pudimos cargar tus datos">
        <Callout tone="error">{state.message}</Callout>
        <div className="row">
          <Button kind="primary" onClick={() => void recheck()}>
            Reintentar
          </Button>
          <Button kind="ghost" onClick={enterDemo}>
            Explorar la demo
          </Button>
        </div>
      </Shell>
    );
  return <SignIn />;
}
