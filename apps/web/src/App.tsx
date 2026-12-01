import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AchievementsPage } from '@/pages/AchievementsPage';
import { AdminConsolePage } from '@/pages/AdminConsolePage';
import { AttemptReviewPage } from '@/pages/AttemptReviewPage';
import { AttemptsHistoryPage } from '@/pages/AttemptsHistoryPage';
import { ExplorePage } from '@/pages/ExplorePage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { InstructorDashboardPage } from '@/pages/InstructorDashboardPage';
import { InstructorQuizzesPage } from '@/pages/InstructorQuizzesPage';
import { JoinRoomPage } from '@/pages/JoinRoomPage';
import { LandingPage } from '@/pages/LandingPage';
import { LeaderboardsPage } from '@/pages/LeaderboardsPage';
import { LiveArenaPage } from '@/pages/LiveArenaPage';
import { LoginPage } from '@/pages/LoginPage';
import { NotificationsPage } from '@/pages/NotificationsPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { QuestionBankPage } from '@/pages/QuestionBankPage';
import { QuizAnalyticsPage } from '@/pages/QuizAnalyticsPage';
import { QuizBuilderPage } from '@/pages/QuizBuilderPage';
import { QuizDetailPage } from '@/pages/QuizDetailPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { SelfPacedPlayerPage } from '@/pages/SelfPacedPlayerPage';
import { StudentAnalyticsPage } from '@/pages/StudentAnalyticsPage';
import { StudentDashboardPage } from '@/pages/StudentDashboardPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppRoutes() {
  return (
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

      {/* Admin Routes */}
      <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
        <Route path="/admin" element={<AdminConsolePage initialTab="overview" />} />
        <Route path="/admin/users" element={<AdminConsolePage initialTab="users" />} />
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
