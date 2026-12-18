import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp, type Role } from './AppContext';
import { useSession } from './Session';
import { backendConfigured } from '../lib/supabase';
import { EmptyState } from '../ui/components';
import { Sidebar } from './Sidebar';
import { LogIn, LogOut, Menu, Settings, Sparkles, X } from 'lucide-react';

function Wordmark({ to }: { to: string }) {
  return (
    <Link to={to} className="wordmark">
      cometa<span>·</span>hub
    </Link>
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  // On navigation: close the phone menu and move focus to the new screen's title.
  useEffect(() => {
    setMenuOpen(false);
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.querySelector<HTMLElement>('[data-page-title]')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const switchRole = (r: Role) => {
    setRole(r);
    announce(r === 'staff' ? 'Vista de staff.' : 'Vista de miembro.');
    navigate(r === 'staff' ? '/staff' : '/');
  };

  const isStaffPath = location.pathname.startsWith('/staff');
  const home = role === 'staff' ? '/staff' : '/';

  const footer = (
    <>
      <div className="side-footer-links">
        <Link to="/ajustes" aria-current={location.pathname === '/ajustes' ? 'page' : undefined}>
          <Settings size={16} aria-hidden="true" /> Ajustes
        </Link>
        <Link to="/motion" aria-current={location.pathname === '/motion' ? 'page' : undefined}>
          <Sparkles size={16} aria-hidden="true" /> Movimiento
        </Link>
        {connected ? (
          <button type="button" className="link-button" onClick={() => void session.signOut()}>
            <LogOut size={16} aria-hidden="true" /> Salir
          </button>
        ) : (
          backendConfigured && (
            <button type="button" className="link-button" onClick={session.leaveDemo}>
              <LogIn size={16} aria-hidden="true" /> Entrar
            </button>
          )
        )}
      </div>
      {canStaff && !staffOnly && (
        <fieldset className="view-switch">
          <legend className="sr-only">Ver como</legend>
          {(['member', 'staff'] as Role[]).map((r) => (
            <label key={r}>
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => switchRole(r)} />
              {r === 'member' ? 'Miembro' : 'Staff'}
            </label>
          ))}
        </fieldset>
      )}
    </>
  );

  return (
    <div className="shell" data-menu={menuOpen || undefined}>
      <a href="#main" className="skip-link">
        Saltar al contenido
      </a>
      <header className="topbar">
        <Wordmark to={home} />
        <button
          ref={menuButton}
          type="button"
          className="menu-button"
          aria-expanded={menuOpen}
          aria-controls="sidebar"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          {menuOpen ? 'Cerrar' : 'Menú'}
        </button>
      </header>
      <aside id="sidebar" className="sidebar">
        <div className="sidebar-brand">
          <Wordmark to={home} />
        </div>
        <Sidebar role={role} footer={footer} />
      </aside>
      {menuOpen && <button type="button" className="scrim" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)} />}
      <main id="main" ref={mainRef} className="content">
        <div key={location.pathname} className="screen" data-reveal={variant('navigation') === 'b' ? 'b' : undefined}>
          {staffOnly && !isStaffPath && !['/motion', '/ajustes'].includes(location.pathname) ? (
            <Navigate to="/staff" replace />
          ) : connected && !canStaff && isStaffPath ? (
            <EmptyState title="Solo para el equipo" level="h1">
              <Link to="/">Volver</Link>
            </EmptyState>
          ) : (
            <Outlet />
          )}
        </div>
      </main>
    </div>
  );
}
