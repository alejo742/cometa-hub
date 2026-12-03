import { StrictMode } from 'react';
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
import { RequestsList } from './pages/requests/RequestsList';
import { RequestDetail } from './pages/requests/RequestDetail';
import { Trajectory } from './pages/Trajectory';
import { Community } from './pages/Community';
import { MeetingFinder } from './pages/MeetingFinder';
import { ResourceDetail, ResourcesList } from './pages/Resources';
import { StaffQueue, StaffReviewDetail } from './pages/staff/StaffReview';
import { StaffRequests } from './pages/staff/StaffRequests';
import { StaffBenefits } from './pages/staff/StaffBenefits';
import { StaffResourceEditor, StaffResourcesList } from './pages/staff/StaffResources';
import { MotionLab } from './pages/MotionLab';
import { Settings } from './pages/Settings';
import { EmptyState } from './ui/components';

function NotFound() {
  return (
    <EmptyState title="Esta página no existe">
      <Link to="/">Ir a Mi espacio</Link>
    </EmptyState>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: (
      <div className="page">
        <EmptyState title="Algo salió mal">
          <a href="/">Volver al inicio</a>
        </EmptyState>
      </div>
    ),
    children: [
      { path: '/', element: <Home /> },
      { path: '/gestiones', element: <RequestsList /> },
      { path: '/gestiones/:assignmentId', element: <RequestDetail /> },
      { path: '/trayectoria', element: <Trajectory /> },
      { path: '/comunidad', element: <Community /> },
      { path: '/comunidad/reunion', element: <MeetingFinder /> },
      { path: '/recursos', element: <ResourcesList /> },
      { path: '/recursos/:resourceId', element: <ResourceDetail /> },
      { path: '/staff', element: <StaffQueue /> },
      { path: '/staff/revision/:assignmentId', element: <StaffReviewDetail /> },
      { path: '/staff/solicitudes', element: <StaffRequests /> },
      { path: '/staff/beneficios', element: <StaffBenefits /> },
      { path: '/staff/recursos', element: <StaffResourcesList /> },
      { path: '/staff/recursos/:resourceId', element: <StaffResourceEditor /> },
      { path: '/motion', element: <MotionLab /> },
      { path: '/ajustes', element: <Settings /> },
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
