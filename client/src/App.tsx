import { useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ThemeMode } from '@quizpulse/shared';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { NotificationsPage } from '@/pages/account/NotificationsPage';
import { ProfilePage } from '@/pages/account/ProfilePage';
import { AdminConsolePage } from '@/pages/admin/AdminConsolePage';
import { SuperAdminDashboardPage } from '@/pages/admin/SuperAdminDashboardPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { InstructorDashboardPage } from '@/pages/instructor/InstructorDashboardPage';
import { InstructorQuizzesPage } from '@/pages/instructor/InstructorQuizzesPage';
import { QuestionBankPage } from '@/pages/instructor/QuestionBankPage';
import { QuizAnalyticsPage } from '@/pages/instructor/QuizAnalyticsPage';
import { QuizBuilderPage } from '@/pages/instructor/QuizBuilderPage';
import { JoinRoomPage } from '@/pages/live/JoinRoomPage';
import { LiveArenaPage } from '@/pages/live/LiveArenaPage';
import { ExplorePage } from '@/pages/public/ExplorePage';
import { LandingPage } from '@/pages/public/LandingPage';
import { LeaderboardsPage } from '@/pages/public/LeaderboardsPage';
import { QuizDetailPage } from '@/pages/public/QuizDetailPage';
import { AchievementsPage } from '@/pages/student/AchievementsPage';
import { AttemptReviewPage } from '@/pages/student/AttemptReviewPage';
import { AttemptsHistoryPage } from '@/pages/student/AttemptsHistoryPage';
import { SelfPacedPlayerPage } from '@/pages/student/SelfPacedPlayerPage';
import { StudentAnalyticsPage } from '@/pages/student/StudentAnalyticsPage';
import { StudentDashboardPage } from '@/pages/student/StudentDashboardPage';
import { useAuthStore } from '@/store/auth.store';
import { useThemeStore } from '@/store/theme.store';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
    },
  },
});

function ThemeSessionSync() {
  const user = useAuthStore((s) => s.user);
  const setMode = useThemeStore((s) => s.setMode);
  const syncedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      syncedUserIdRef.current = null;
      return;
    }
    if (syncedUserIdRef.current === user.id) return;
    syncedUserIdRef.current = user.id;

    const saved = user.preferences?.theme;
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      setMode(saved as ThemeMode);
    }
  }, [user, setMode]);

  return null;
}

export function AppRoutes() {
  return (
    <>
      <ThemeSessionSync />
      <Routes>
        {/* Public & Auth */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/quizzes/:id" element={<QuizDetailPage />} />
        <Route path="/join" element={<JoinRoomPage />} />
        <Route path="/live/:pin" element={<LiveArenaPage />} />
        <Route path="/leaderboards" element={<LeaderboardsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Student & Shared Authenticated Routes */}
        <Route element={<ProtectedRoute allowedRoles={['STUDENT', 'INSTRUCTOR', 'ADMIN']} />}>
          <Route path="/dashboard" element={<StudentDashboardPage />} />
          <Route path="/attempts" element={<AttemptsHistoryPage />} />
          <Route path="/play/:attemptId" element={<SelfPacedPlayerPage />} />
          <Route path="/attempts/:attemptId/review" element={<AttemptReviewPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/analytics" element={<StudentAnalyticsPage />} />
        </Route>

        {/* Shared Authenticated Account Routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>

        {/* Instructor Routes */}
        <Route element={<ProtectedRoute allowedRoles={['INSTRUCTOR', 'ADMIN']} />}>
          <Route path="/instructor" element={<InstructorDashboardPage />} />
          <Route path="/instructor/quizzes" element={<InstructorQuizzesPage />} />
          <Route path="/instructor/quizzes/:id/edit" element={<QuizBuilderPage />} />
          <Route path="/instructor/quizzes/:id/analytics" element={<QuizAnalyticsPage />} />
          <Route path="/instructor/question-bank" element={<QuestionBankPage />} />
        </Route>

        {/* Admin & Super Admin Routes */}
        <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']} />}>
          <Route path="/admin" element={<AdminConsolePage initialTab="overview" />} />
          <Route path="/admin/users" element={<AdminConsolePage initialTab="users" />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
          <Route path="/super-admin" element={<SuperAdminDashboardPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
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
