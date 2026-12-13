import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '@quizpulse/shared';
import { useAuthStore } from '@/store/auth.store';

interface ProtectedRouteProps {
  allowedRoles?: Role[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, accessToken } = useAuthStore();
  const location = useLocation();

  if (!user || !accessToken) {
    return <Navigate to="/login" replace />;
  }

  if (!user.email?.trim() && location.pathname !== '/profile') {
    return <Navigate to="/profile?requireEmail=1" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const home =
      user.role === 'SUPER_ADMIN'
        ? '/super-admin'
        : user.role === 'ADMIN'
          ? '/admin'
          : user.role === 'INSTRUCTOR'
            ? '/instructor'
            : '/dashboard';
    return <Navigate to={home} replace />;
  }

  return <Outlet />;
}
