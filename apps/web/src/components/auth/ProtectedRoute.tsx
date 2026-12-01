import { Navigate, Outlet } from 'react-router-dom';
import type { Role } from '@quizpulse/shared';
import { useAuthStore } from '@/store/auth.store';

interface ProtectedRouteProps {
  allowedRoles?: Role[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, accessToken } = useAuthStore();

  if (!user || !accessToken) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const home =
      user.role === 'ADMIN'
        ? '/admin'
        : user.role === 'INSTRUCTOR'
          ? '/instructor'
          : '/dashboard';
    return <Navigate to={home} replace />;
  }

  return <Outlet />;
}
