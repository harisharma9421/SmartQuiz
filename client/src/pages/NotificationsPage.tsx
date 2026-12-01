import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

export function NotificationsPage() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notifications', 'all'],
    queryFn: () => apiFetch<{ items: NotificationDto[]; unreadCount: number }>('/notifications'),
  });

  const markOneMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-headline text-2xl font-extrabold text-on-surface">Notifications</h1>
            <p className="text-sm text-on-surface-variant">
              Achievements, moderation updates, and session alerts.
            </p>
          </div>
          {(query.data?.unreadCount ?? 0) > 0 && (
            <Button variant="outline" size="sm" onClick={() => markAllMutation.mutate()}>
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </Button>
          )}
        </div>

        {query.isError ? (
          <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
        ) : !query.data || query.data.items.length === 0 ? (
          <EmptyState
            title="You're all caught up"
            description="Notifications appear here when you unlock badges or receive system updates."
          />
        ) : (
          <div className="space-y-3">
            {query.data.items.map((n) => (
              <Card
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-2xl border-0 p-5 shadow-sm ${
                  n.isRead ? 'bg-surface-container-lowest' : 'bg-primary-fixed/40 ring-1 ring-primary/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-container text-primary">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-headline text-sm font-bold text-on-surface">{n.title}</h3>
                    <p className="mt-0.5 text-xs text-on-surface-variant">{n.body}</p>
                    {n.actionUrl && (
                      <Link to={n.actionUrl} className="mt-2 inline-block text-xs font-bold text-primary">
                        View →
                      </Link>
                    )}
                  </div>
                </div>
                {!n.isRead && (
                  <Button size="sm" variant="ghost" onClick={() => markOneMutation.mutate(n.id)}>
                    Mark Read
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
