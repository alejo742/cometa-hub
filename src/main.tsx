import { StrictMode } from 'react';
import type React from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider, Link } from 'react-router-dom';
import '@fontsource/anton/400.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/bitter/400.css';
import '@fontsource/bitter/400-italic.css';
import './styles/tokens.css';
import './styles/app.css';
import { AppProvider } from './app/AppContext';
import { Layout } from './app/Layout';
import { AuthGate, SessionProvider } from './app/Session';
import { Home } from './pages/Home';
import { EmptyState } from './ui/components';

/** Code-split route: the page's module loads on first visit. Home stays in the main bundle. */
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => ({
  lazy: async () => ({ Component: (await load())[name] }),
});

function NotFound() {
  return (
    <EmptyState title="Esta página no existe" level="h1">
      <Link to="/">Ir a Mi espacio</Link>
    </EmptyState>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: (
      <div className="page">
        <EmptyState title="Algo salió mal" level="h1">
          <a href="/">Volver al inicio</a>
        </EmptyState>
      </div>
    ),
    children: [
      { path: '/', element: <Home /> },
      { path: '/gestiones', ...page(() => import('./pages/requests/RequestsList'), 'RequestsList') },
      { path: '/gestiones/:assignmentId', ...page(() => import('./pages/requests/RequestDetail'), 'RequestDetail') },
      { path: '/trayectoria', ...page(() => import('./pages/Trajectory'), 'Trajectory') },
      { path: '/comunidad', ...page(() => import('./pages/Community'), 'Community') },
      { path: '/comunidad/reunion', ...page(() => import('./pages/MeetingFinder'), 'MeetingFinder') },
      { path: '/recursos', ...page(() => import('./pages/Resources'), 'ResourcesList') },
      { path: '/recursos/:resourceId', ...page(() => import('./pages/Resources'), 'ResourceDetail') },
      { path: '/staff', ...page(() => import('./pages/staff/StaffReview'), 'StaffQueue') },
      { path: '/staff/revision/:assignmentId', ...page(() => import('./pages/staff/StaffReview'), 'StaffReviewDetail') },
      { path: '/staff/solicitudes', ...page(() => import('./pages/staff/StaffRequests'), 'StaffRequests') },
      { path: '/staff/beneficios', ...page(() => import('./pages/staff/StaffBenefits'), 'StaffBenefits') },
      { path: '/staff/recursos', ...page(() => import('./pages/staff/StaffResources'), 'StaffResourcesList') },
      { path: '/staff/recursos/:resourceId', ...page(() => import('./pages/staff/StaffResources'), 'StaffResourceEditor') },
      { path: '/motion', ...page(() => import('./pages/MotionLab'), 'MotionLab') },
      { path: '/ajustes', ...page(() => import('./pages/Settings'), 'Settings') },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <SessionProvider>
        <AuthGate>
          <RouterProvider router={router} />
        </AuthGate>
      </SessionProvider>
    </AppProvider>
  </StrictMode>,
);
