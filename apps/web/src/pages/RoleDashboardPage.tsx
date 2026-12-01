import { useQuery } from '@tanstack/react-query';
import { getLevelProgress, type AuthUserDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Skeleton } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface HealthSummary {
  status: string;
  modules: number;
  dependencies: { postgres: string; redis: string };
}

export function RoleDashboardPage({ title, subtitle }: { title: string; subtitle: string }) {
  const { user, setUser } = useAuthStore();

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const fresh = await apiFetch<AuthUserDto>('/auth/me');
      setUser(fresh);
      return fresh;
    },
    retry: false,
  });

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<HealthSummary>('/health'),
    retry: false,
  });

  const activeUser = meQuery.data ?? user;
  const levelInfo = activeUser ? getLevelProgress(activeUser.totalXp) : null;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">{title}</h1>
            <p className="text-sm text-slate-600">{subtitle}</p>
          </div>
          {activeUser && <Badge variant="brand">{activeUser.role}</Badge>}
        </div>

        {meQuery.isError && (
          <Alert variant="error">
            Could not refresh profile from API ({(meQuery.error as Error).message}).
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-slate-500">Account Identity</CardTitle>
            </CardHeader>
            <CardContent>
              {meQuery.isLoading && !activeUser ? (
                <Skeleton className="h-8 w-36" />
              ) : (
                <>
                  <p className="font-display text-xl font-bold text-slate-900">
                    {activeUser?.displayName}
                  </p>
                  <p className="text-xs text-slate-500">{activeUser?.email}</p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-slate-500">Scholar Level & XP</CardTitle>
            </CardHeader>
            <CardContent>
              {levelInfo ? (
                <>
                  <p className="font-mono text-xl font-bold text-brand">
                    Level {levelInfo.level} · {activeUser?.totalXp} XP
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Next level at {levelInfo.nextLevelXp} XP
                  </p>
                </>
              ) : (
                <Skeleton className="h-8 w-28" />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-slate-500">Backend Readiness</CardTitle>
            </CardHeader>
            <CardContent>
              {healthQuery.isLoading ? (
                <Skeleton className="h-8 w-32" />
              ) : healthQuery.data ? (
                <div className="flex flex-wrap gap-2">
                  <Badge variant={healthQuery.data.dependencies.postgres === 'up' ? 'success' : 'danger'}>
                    PG: {healthQuery.data.dependencies.postgres}
                  </Badge>
                  <Badge variant={healthQuery.data.dependencies.redis === 'up' ? 'success' : 'xp'}>
                    Redis: {healthQuery.data.dependencies.redis}
                  </Badge>
                </div>
              ) : (
                <Badge variant="muted">API Offline</Badge>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
