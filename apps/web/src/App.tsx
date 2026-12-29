import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { apiFetch } from './lib/api';
import { useThemeStore } from './lib/theme';
import { AppShell, type MeResponse } from './components/AppShell';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from './pages/AuthPages';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { CalendarPage } from './pages/CalendarPage';
import { TasksPage } from './pages/TasksPage';
import { RoadmapPage } from './pages/RoadmapPage';
import { FocusPage } from './pages/FocusPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ReviewPage } from './pages/ReviewPage';
import { InterviewsPage } from './pages/InterviewsPage';
import { NotesPage } from './pages/NotesPage';
import { LabsPage } from './pages/LabsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { CoursesPage } from './pages/CoursesPage';
import { SettingsPage } from './pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: 10_000,
    },
  },
});

function ProtectedRoute({ children, allowIncompleteOnboarding = false, withShell = true }: {
  children: ReactNode;
  allowIncompleteOnboarding?: boolean;
  withShell?: boolean;
}) {
  const location = useLocation();
  const { data: me, isLoading, isError } = useQuery<MeResponse>({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/me'),
    retry: false,
  });

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--ground)', color: 'var(--sub)' }}>
        Loading StudyOS…
      </div>
    );
  }

  if (isError || !me) {
    const returnTo = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?returnTo=${returnTo}`} replace />;
  }

  if (!allowIncompleteOnboarding && !me.user.onboardingCompleted) {
    return <Navigate to="/onboarding" replace />;
  }

  if (!withShell) return <>{children}</>;
  return <AppShell>{children}</AppShell>;
}

export function App() {
  const syncFromStorage = useThemeStore((s) => s.syncFromStorage);

  useEffect(() => {
    syncFromStorage();
    if ('serviceWorker' in navigator && !window.__STUDYOS_TEST_CLOCK__) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, [syncFromStorage]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />

          <Route
            path="/onboarding"
            element={
              <ProtectedRoute allowIncompleteOnboarding withShell={false}>
                <OnboardingPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/focus"
            element={
              <ProtectedRoute withShell={false}>
                <FocusPage />
              </ProtectedRoute>
            }
          />

          <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
          <Route path="/tasks" element={<ProtectedRoute><TasksPage /></ProtectedRoute>} />
          <Route path="/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
          <Route path="/roadmap" element={<ProtectedRoute><RoadmapPage /></ProtectedRoute>} />
          <Route path="/review" element={<ProtectedRoute><ReviewPage /></ProtectedRoute>} />
          <Route path="/notes" element={<ProtectedRoute><NotesPage /></ProtectedRoute>} />
          <Route path="/labs" element={<ProtectedRoute><LabsPage /></ProtectedRoute>} />
          <Route path="/projects" element={<ProtectedRoute><ProjectsPage /></ProtectedRoute>} />
          <Route path="/courses" element={<ProtectedRoute><CoursesPage /></ProtectedRoute>} />
          <Route path="/interviews" element={<ProtectedRoute><InterviewsPage /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
