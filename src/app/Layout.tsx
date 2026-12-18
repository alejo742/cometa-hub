import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp, type Role } from './AppContext';
import { useSession } from './Session';
import { backendConfigured } from '../lib/supabase';
import { EmptyState } from '../ui/components';

const MEMBER_NAV = [
  { to: '/', label: 'Mi espacio', end: true },
  { to: '/gestiones', label: 'Mis gestiones' },
  { to: '/comunidad', label: 'Comunidad' },
  { to: '/recursos', label: 'Recursos' },
  { to: '/trayectoria', label: 'Mi trayectoria' },
];

const STAFF_NAV = [
  { to: '/staff', label: 'Revisión', end: true, also: ['/staff/revision/'] },
  { to: '/staff/solicitudes', label: 'Solicitudes' },
  { to: '/staff/beneficios', label: 'Beneficios' },
  { to: '/staff/recursos', label: 'Recursos' },
];

type NavItem = { to: string; label: string; end?: boolean; also?: string[] };

/** Active when on the item's route, a child route (unless `end`), or one of its `also` prefixes. */
export function isNavActive(item: NavItem, pathname: string): boolean {
  if (pathname === item.to) return true;
  if (item.also?.some((p) => pathname.startsWith(p))) return true;
  return !item.end && pathname.startsWith(item.to.endsWith('/') ? item.to : `${item.to}/`);
}

function Nav({ items }: { items: NavItem[] }) {
  const { variant } = useApp();
  const v = variant('navigation');
  const list = useRef<HTMLUListElement>(null);
  const location = useLocation();
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = list.current?.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
      setBox(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
      // On phones the tabs scroll sideways: bring the active one into view (horizontal only).
      const scroller = list.current?.parentElement;
      if (el && scroller && scroller.scrollWidth > scroller.clientWidth) {
        const left = el.offsetLeft - scroller.scrollLeft;
        if (left < 0 || left + el.offsetWidth > scroller.clientWidth - 40) scroller.scrollLeft = el.offsetLeft - 16;
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [location.pathname, items]);

  const indicator = v === 'a' || v === 'off';
  return (
    <nav className="main-nav" aria-label="Principal">
      <ul className="nav-list" ref={list}>
        {indicator && box && <li aria-hidden="true" className="nav-indicator" data-variant={v} style={{ width: box.w, transform: `translateX(${box.x}px)` }} />}
        {items.map((i) => (
          <li key={i.to}>
            <Link
              to={i.to}
              aria-current={isNavActive(i, location.pathname) ? 'page' : undefined}
              className={!indicator ? 'nav-static' : undefined}
            >
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Layout() {
  const { role, setRole, variant, announce } = useApp();
  const session = useSession();
  const connected = session.state.kind === 'ready';
  const canStaff = !connected || (session.state.kind === 'ready' && session.state.isStaff);
  const staffOnly = session.state.kind === 'ready' && session.state.staffOnly;
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  // Move focus to the new page title on navigation, for keyboard and screen-reader users.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const h = mainRef.current?.querySelector<HTMLElement>('[data-page-title]');
    h?.focus({ preventScroll: false });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const switchRole = (r: Role) => {
    setRole(r);
    announce(r === 'staff' ? 'Vista de staff (control de prototipo).' : 'Vista de miembro (control de prototipo).');
    navigate(r === 'staff' ? '/staff' : '/');
  };

  const isStaffPath = location.pathname.startsWith('/staff');
  const reveal = variant('navigation') === 'b' ? 'b' : undefined;

  return (
    <>
      <a href="#main" className="skip-link">
        Saltar al contenido
      </a>
      <div className="proto-banner" data-mode={connected ? 'connected' : 'demo'}>
        {connected && session.state.kind === 'ready' ? (
          <p>
            <strong>Piloto conectado</strong> · tus gestiones, trayectoria y recursos se guardan en el servidor. Comunidad y reuniones siguen simuladas.{' '}
            <span className="small">
              {session.state.email} ·{' '}
              <button type="button" className="link-button" onClick={() => void session.signOut()}>
                Cerrar sesión
              </button>
            </span>
          </p>
        ) : (
          <p>
            <strong>Demo</strong> · datos sintéticos · nada se envía, sube ni agenda de verdad.
            {backendConfigured && (
              <>
                {' '}
                <button type="button" className="link-button" onClick={session.leaveDemo}>
                  Iniciar sesión
                </button>
              </>
            )}
          </p>
        )}
        {canStaff && !staffOnly && (
        <div className="role-switch">
          <span className="small">{connected ? 'Tienes rol de equipo:' : 'Control de prototipo (no es seguridad):'}</span>
          <fieldset>
            <legend>Ver como</legend>
            {(['member', 'staff'] as Role[]).map((r) => (
              <label key={r}>
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => switchRole(r)} />
                {r === 'member' ? 'Miembro' : 'Staff'}
              </label>
            ))}
          </fieldset>
        </div>
        )}
      </div>
      <header className="site-header">
        <div className="header-row">
          <Link to={role === 'staff' ? '/staff' : '/'} className="wordmark">
            <span className="wordmark-text">
              cometa<span>·</span>hub
            </span>
            <span className="wordmark-tag">marca provisional</span>
            <span className="sr-only">, ir al inicio</span>
          </Link>
          <div className="header-tools">
            <Link to="/motion">
              <span className="long">Laboratorio de movimiento</span>
              <span className="short">Movimiento</span>
            </Link>
            <Link to="/ajustes">Ajustes</Link>
          </div>
        </div>
        <Nav items={role === 'staff' ? STAFF_NAV : MEMBER_NAV} />
      </header>
      {!connected && role === 'member' && isStaffPath && (
        <div className="page" style={{ paddingBottom: 0 }}>
          <div className="callout" data-tone="warn">
            Estás viendo una pantalla de staff con la vista de miembro. En producción, el servidor bloquearía este acceso.
          </div>
        </div>
      )}
      <main id="main" ref={mainRef}>
        <div key={location.pathname} className={isStaffPath ? 'staff' : undefined}>
          <div className="page" data-reveal={reveal}>
            {staffOnly && !isStaffPath && !['/motion', '/ajustes'].includes(location.pathname) ? (
              <Navigate to="/staff" replace />
            ) : connected && !canStaff && isStaffPath ? (
              <EmptyState title="Esta sección es solo para el equipo">
                <Link to="/">Ir a Mi espacio</Link>
              </EmptyState>
            ) : (
              <Outlet />
            )}
          </div>
        </div>
      </main>
      <footer className="site-footer">
        <div>
          Cometa Hub · prototipo local con datos ficticios. Colores y nombres de fuentes verificados del sitio público; tipografía de titulares y marca son provisionales.
        </div>
      </footer>
    </>
  );
}
