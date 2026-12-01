import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Gavel,
  History,
  Radio,
  School,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { QuizStatus, ReportStatus, Role, UserStatus } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ErrorState } from '@/components/ui/StateBoundary';
import { apiFetch } from '@/lib/api';

interface AdminOverview {
  totalUsers: number;
  dailyActiveLearners: number;
  quizzesCompleted: number;
  publishedQuizzes: number;
  liveRoomsToday: number;
  activeLiveRooms: number;
  openReports: number;
}

interface ReportRow {
  id: string;
  targetType: string;
  targetQuizTitle: string | null;
  targetUsername: string | null;
  reason: string;
  details: string | null;
  status: ReportStatus;
  reporterUsername: string | null;
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  actorUsername: string | null;
  actorRole: Role | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

interface AdminUserRow {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  totalXp: number;
}

interface AdminQuizRow {
  id: string;
  title: string;
  status: QuizStatus;
  creatorUsername: string;
  questionCount: number;
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export function AdminConsolePage({ initialTab = 'overview' }: { initialTab?: 'overview' | 'users' | 'quizzes' | 'categories' }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'overview' | 'users' | 'quizzes' | 'categories'>(initialTab);
  const [reportFilter, setReportFilter] = useState<string>('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiFetch<AdminOverview>('/analytics/admin/overview'),
  });

  const reportsQuery = useQuery({
    queryKey: ['admin', 'reports', reportFilter],
    queryFn: () =>
      apiFetch<ReportRow[]>(reportFilter ? `/admin/reports?status=${reportFilter}` : '/admin/reports'),
  });

  const auditQuery = useQuery({
    queryKey: ['admin', 'audit-logs'],
    queryFn: () => apiFetch<AuditLogRow[]>('/admin/audit-logs?limit=25'),
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiFetch<AdminUserRow[]>('/admin/users'),
    enabled: tab === 'users',
  });

  const quizzesQuery = useQuery({
    queryKey: ['admin', 'quizzes'],
    queryFn: () => apiFetch<AdminQuizRow[]>('/admin/quizzes'),
    enabled: tab === 'quizzes',
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories?includeInactive=true'),
    enabled: tab === 'categories',
  });

  const resolveReportMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'RESOLVED' | 'DISMISSED' }) =>
      apiFetch(`/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNote: `Marked ${status} by administrator` }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const toggleUserStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserStatus }) =>
      apiFetch(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason: `Status updated to ${status} via Admin Console` }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin'] }),
    onError: (err: Error) => setActionError(err.message),
  });

  const updateUserRoleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) =>
      apiFetch(`/admin/users/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role, reason: `Role assigned to ${role} via Admin Console` }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin'] }),
    onError: (err: Error) => setActionError(err.message),
  });

  const moderateQuizMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'PUBLISHED' | 'ARCHIVED' }) =>
      apiFetch(`/admin/quizzes/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason: `Moderated to ${status} via Admin Console` }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });

  const createCategoryMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName, description: catDesc || null }),
      }),
    onSuccess: () => {
      setCatName('');
      setCatDesc('');
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const kpis = overviewQuery.data;

  return (
    <AppShell>
      <div className="flex flex-col gap-8">
        {/* Header Block matching ADM-01 */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 font-headline text-[11px] font-bold uppercase tracking-wider text-on-primary-fixed">
              Compliance &amp; Ops
            </span>
            <h1 className="mt-2 font-headline text-3xl font-extrabold tracking-tight text-on-surface">
              Platform Moderation &amp; Live Analytics
            </h1>
            <p className="text-sm text-on-surface-variant">
              Real-time content compliance, user governance, and immutable PostgreSQL audit logs.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-xl bg-surface-container-low p-1">
            {(
              [
                ['overview', 'Moderation & Audit'],
                ['users', 'Users & Roles'],
                ['quizzes', 'Quiz Moderation'],
                ['categories', 'Categories'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                  tab === key
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {actionError && <Alert variant="error">{actionError}</Alert>}

        {/* Top Metric Bento Row matching ADM-01 */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Daily Active Learners
                </span>
                <div className="mt-1 font-mono text-2xl font-extrabold text-on-surface">
                  {kpis?.dailyActiveLearners ?? 0}
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-container-low text-primary">
                <School className="h-5 w-5" />
              </div>
            </div>
            <span className="text-xs text-on-surface-variant">
              {kpis?.totalUsers ?? 0} total registered users
            </span>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Quizzes Completed
                </span>
                <div className="mt-1 font-mono text-2xl font-extrabold text-on-surface">
                  {kpis?.quizzesCompleted ?? 0}
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-container-low text-secondary">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>
            <span className="text-xs text-on-surface-variant">
              {kpis?.publishedQuizzes ?? 0} published decks
            </span>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Live Rooms Today
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-extrabold text-on-surface">
                    {kpis?.liveRoomsToday ?? 0}
                  </span>
                  <span className="font-mono text-xs font-bold text-secondary">
                    {kpis?.activeLiveRooms ?? 0} ACTIVE
                  </span>
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary-fixed/40 text-secondary">
                <Radio className="h-5 w-5" />
              </div>
            </div>
            <span className="text-xs text-on-surface-variant">Socket.IO rooms live state</span>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-error">
                  Open Reports
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-extrabold text-error">
                    {kpis?.openReports ?? 0}
                  </span>
                  {(kpis?.openReports ?? 0) > 0 && (
                    <span className="rounded-full bg-error px-2 py-0.5 text-[10px] font-bold uppercase text-on-error">
                      Needs Review
                    </span>
                  )}
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-error-container text-error">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>
            <span className="text-xs text-on-surface-variant">Moderation queue</span>
          </div>
        </div>

        {/* TAB 1: 70/30 Moderation Queue & Audit Log Timeline matching ADM-01 */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Left 70%: Live Moderation Queue */}
            <div className="flex flex-col gap-4 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Gavel className="h-5 w-5 text-primary" />
                  <h2 className="font-headline text-base font-bold text-on-surface">
                    Moderation Queue
                  </h2>
                </div>
                <div className="flex rounded-xl bg-surface-container-low p-1 text-xs font-medium">
                  {(
                    [
                      ['', 'All'],
                      ['OPEN', 'Open'],
                      ['RESOLVED', 'Resolved'],
                      ['DISMISSED', 'Dismissed'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setReportFilter(val)}
                      className={`rounded-lg px-3 py-1.5 ${
                        reportFilter === val
                          ? 'bg-surface-container-lowest font-bold text-primary shadow-sm'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {reportsQuery.isError ? (
                <ErrorState
                  message={(reportsQuery.error as Error).message}
                  onRetry={() => void reportsQuery.refetch()}
                />
              ) : (
                <div className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-container-low text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        <tr>
                          <th className="px-4 py-3.5">Target</th>
                          <th className="px-4 py-3.5">Reason</th>
                          <th className="px-4 py-3.5">Reporter</th>
                          <th className="px-4 py-3.5">Status</th>
                          <th className="px-4 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-container">
                        {reportsQuery.data && reportsQuery.data.length > 0 ? (
                          reportsQuery.data.map((rep) => (
                            <tr key={rep.id} className="hover:bg-surface-container-low/50">
                              <td className="px-4 py-3.5 font-semibold text-on-surface">
                                {rep.targetQuizTitle ?? rep.targetUsername ?? rep.targetType}
                              </td>
                              <td className="px-4 py-3.5 text-on-surface-variant">{rep.reason}</td>
                              <td className="px-4 py-3.5">
                                {rep.reporterUsername ? `@${rep.reporterUsername}` : 'System'}
                              </td>
                              <td className="px-4 py-3.5">
                                <Badge
                                  variant={
                                    rep.status === 'OPEN'
                                      ? 'danger'
                                      : rep.status === 'RESOLVED'
                                        ? 'success'
                                        : 'muted'
                                  }
                                >
                                  {rep.status}
                                </Badge>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                {rep.status === 'OPEN' || rep.status === 'UNDER_REVIEW' ? (
                                  <div className="flex justify-end gap-1.5">
                                    <Button
                                      size="sm"
                                      onClick={() =>
                                        resolveReportMutation.mutate({ id: rep.id, status: 'RESOLVED' })
                                      }
                                    >
                                      Resolve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() =>
                                        resolveReportMutation.mutate({
                                          id: rep.id,
                                          status: 'DISMISSED',
                                        })
                                      }
                                    >
                                      Dismiss
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-on-surface-variant">Closed</span>
                                )}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                              No content reports in this view.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Right 30%: Immutable Audit Log Timeline matching ADM-01 */}
            <div className="flex flex-col gap-4 lg:col-span-4">
              <div className="flex flex-col gap-5 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-fixed text-on-primary-fixed">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-headline text-sm font-bold text-on-surface">Audit Log</h3>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant">
                        Immutable Ledger
                      </span>
                    </div>
                  </div>
                  <span className="rounded bg-secondary-fixed/50 px-2 py-0.5 font-mono text-[10px] font-bold text-on-secondary-fixed">
                    LIVE UTC
                  </span>
                </div>

                <div className="relative flex flex-col gap-4">
                  <div className="absolute bottom-3 left-3.5 top-3 w-0.5 bg-surface-container" />
                  {auditQuery.data && auditQuery.data.length > 0 ? (
                    auditQuery.data.slice(0, 8).map((log) => (
                      <div key={log.id} className="relative flex items-start gap-3">
                        <div className="z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-surface-container-lowest text-primary">
                          <History className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1 rounded-xl bg-surface-container-low/70 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-on-surface">
                              {log.actorUsername ?? 'System'}
                            </span>
                            <span className="font-mono text-[10px] text-on-surface-variant">
                              {new Date(log.createdAt).toISOString().slice(11, 19)} UTC
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] font-semibold text-primary">
                            {log.action}
                          </p>
                          <p className="text-[11px] text-on-surface-variant">{log.entityType}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-on-surface-variant">No audit events recorded yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Users & Roles */}
        {tab === 'users' && (
          <Card className="overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
            <div className="border-b border-surface-container px-5 py-4 font-headline text-base font-bold">
              <Users className="mr-2 inline h-4 w-4 text-primary" /> Users &amp; RBAC Management
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-container-low text-xs font-semibold uppercase text-on-surface-variant">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {usersQuery.data?.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3">
                      <div className="font-semibold">{u.displayName}</div>
                      <div className="text-xs text-on-surface-variant">
                        @{u.username} · {u.email}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          updateUserRoleMutation.mutate({
                            id: u.id,
                            role: e.target.value as Role,
                          })
                        }
                        className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-xs font-semibold text-on-surface"
                      >
                        <option value="STUDENT">STUDENT</option>
                        <option value="INSTRUCTOR">INSTRUCTOR</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={u.status === 'ACTIVE' ? 'success' : 'danger'}>
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        size="sm"
                        variant={u.status === 'ACTIVE' ? 'destructive' : 'outline'}
                        onClick={() =>
                          toggleUserStatusMutation.mutate({
                            id: u.id,
                            status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                          })
                        }
                      >
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {/* TAB 3: Quiz Moderation */}
        {tab === 'quizzes' && (
          <Card className="overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-container-low text-xs font-semibold uppercase text-on-surface-variant">
                <tr>
                  <th className="px-5 py-3">Quiz Title</th>
                  <th className="px-5 py-3">Creator</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {quizzesQuery.data?.map((q) => (
                  <tr key={q.id}>
                    <td className="px-5 py-3 font-semibold">{q.title}</td>
                    <td className="px-5 py-3 text-xs text-on-surface-variant">
                      @{q.creatorUsername}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={q.status === 'PUBLISHED' ? 'success' : 'muted'}>
                        {q.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          moderateQuizMutation.mutate({
                            id: q.id,
                            status: q.status === 'ARCHIVED' ? 'PUBLISHED' : 'ARCHIVED',
                          })
                        }
                      >
                        {q.status === 'ARCHIVED' ? 'Restore' : 'Archive'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {/* TAB 4: Categories CRUD */}
        {tab === 'categories' && (
          <div className="space-y-4">
            <Card className="rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-sm">
              <h3 className="mb-3 font-headline text-base font-bold">Add Category</h3>
              <div className="flex flex-wrap gap-3">
                <Input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category name (e.g. Data Science)"
                  className="max-w-xs"
                />
                <Input
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Optional description"
                  className="max-w-sm"
                />
                <Button
                  disabled={!catName.trim() || createCategoryMutation.isPending}
                  onClick={() => createCategoryMutation.mutate()}
                >
                  Create Category
                </Button>
              </div>
            </Card>

            <Card className="divide-y divide-surface-container rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
              {categoriesQuery.data?.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between px-5 py-3.5">
                  <div>
                    <div className="font-semibold text-on-surface">{cat.name}</div>
                    <div className="text-xs text-on-surface-variant">/{cat.slug}</div>
                  </div>
                  <Badge variant="brand">Active</Badge>
                </div>
              ))}
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
