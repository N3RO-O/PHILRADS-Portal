import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGate } from './components/auth/AuthGate';
import { AuthProvider } from './components/auth/AuthProvider';
import { AppLayout } from './components/layout/AppLayout';
import { MODULES } from './config/modules';
import { HomePage } from './pages/HomePage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { GuestPage } from './pages/GuestPage';
import { Skeleton } from './components/ui/Card';

// Loaded on demand so Home stays light; the service worker precaches it for offline use.
const InventoryPage = lazy(() => import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const ResponsePage = lazy(() => import('./pages/ResponsePage').then((m) => ({ default: m.ResponsePage })));
const ResourcesPage = lazy(() => import('./pages/ResourcesPage').then((m) => ({ default: m.ResourcesPage })));
const LiveMapPage = lazy(() => import('./pages/LiveMapPage').then((m) => ({ default: m.LiveMapPage })));
const DocumentationPage = lazy(() => import('./pages/DocumentationPage').then((m) => ({ default: m.DocumentationPage })));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const LogsPage = lazy(() => import('./pages/LogsPage').then((m) => ({ default: m.LogsPage })));
const StaffPage = lazy(() => import('./pages/StaffPage').then((m) => ({ default: m.StaffPage })));
const FormsPage = lazy(() => import('./pages/FormsPage').then((m) => ({ default: m.FormsPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const StatisticsPage = lazy(() => import('./pages/StatisticsPage').then((m) => ({ default: m.StatisticsPage })));
const GuestAdminPage = lazy(() => import('./pages/GuestAdminPage').then((m) => ({ default: m.GuestAdminPage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const PdmPage = lazy(() => import('./pages/PdmPage').then((m) => ({ default: m.PdmPage })));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* No account needed: what guests can see (the parts open as they're built). */}
          <Route path="guest/:screen?" element={<GuestPage />} />
          <Route
            element={
              <AuthGate>
                <AppLayout />
              </AuthGate>
            }
          >
            <Route index element={<HomePage />} />
            <Route
              path="inventory"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <InventoryPage />
                </Suspense>
              }
            />
            <Route
              path="resources"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <ResourcesPage />
                </Suspense>
              }
            />
            <Route
              path="response"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <ResponsePage />
                </Suspense>
              }
            />
            <Route
              path="tasks"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <TasksPage />
                </Suspense>
              }
            />
            <Route
              path="staff"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <StaffPage />
                </Suspense>
              }
            />
            <Route
              path="documentation"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <DocumentationPage />
                </Suspense>
              }
            />
            {['projects', 'projects/:id'].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <Suspense fallback={<Skeleton className="h-96" />}>
                    <ProjectsPage />
                  </Suspense>
                }
              />
            ))}
            {['pdm', 'pdm/new/:form', 'pdm/i/:id', 'pdm/edit/:id'].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <Suspense fallback={<Skeleton className="h-96" />}>
                    <PdmPage />
                  </Suspense>
                }
              />
            ))}
            {['forms', 'forms/:id'].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <Suspense fallback={<Skeleton className="h-96" />}>
                    <FormsPage />
                  </Suspense>
                }
              />
            ))}
            {/* Print Docs became Forms (2026-10-27). */}
            <Route path="print-docs" element={<Navigate to="/forms" replace />} />
            {['profile', 'profile/:id'].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <Suspense fallback={<Skeleton className="h-96" />}>
                    <ProfilePage />
                  </Suspense>
                }
              />
            ))}
            <Route
              path="logs"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <LogsPage />
                </Suspense>
              }
            />
            <Route
              path="guest-admin"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <GuestAdminPage />
                </Suspense>
              }
            />
            <Route
              path="statistics"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <StatisticsPage />
                </Suspense>
              }
            />
            <Route
              path="live-map"
              element={
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <LiveMapPage />
                </Suspense>
              }
            />
            {MODULES.filter((m) => !['home', 'inventory', 'resources', 'response', 'staff', 'tasks', 'live-map', 'logs', 'documentation', 'projects', 'profile', 'print-docs', 'statistics', 'guest-admin', 'pdm'].includes(m.id)).map((m) => (
              <Route key={m.id} path={m.path.slice(1)} element={<ModulePlaceholderPage moduleId={m.id} />} />
            ))}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
