import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { RoleDashboardPage } from '@/pages/RoleDashboardPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Student & Shared Authenticated Routes */}
      <Route element={<ProtectedRoute allowedRoles={['STUDENT', 'INSTRUCTOR', 'ADMIN']} />}>
        <Route
          path="/dashboard"
          element={
            <RoleDashboardPage
              title="Student Dashboard"
              subtitle="Track your XP progression, active attempts, and upcoming drills."
            />
          }
        />
      </Route>

      {/* Instructor Routes */}
      <Route element={<ProtectedRoute allowedRoles={['INSTRUCTOR', 'ADMIN']} />}>
        <Route
          path="/instructor"
          element={
            <RoleDashboardPage
              title="Instructor Studio"
              subtitle="Author quizzes, manage your reusable question bank, and host live rooms."
            />
          }
        />
      </Route>

      {/* Admin Routes */}
      <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
        <Route
          path="/admin"
          element={
            <RoleDashboardPage
              title="Admin Moderation Console"
              subtitle="Monitor platform health, moderation queues, user roles, and audit logs."
            />
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
