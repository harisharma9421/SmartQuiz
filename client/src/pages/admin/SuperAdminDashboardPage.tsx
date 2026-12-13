import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldAlert, ShieldCheck, UserCheck, UserX, Users, BookOpen, Radio } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { apiFetch } from '@/lib/api';

interface SuperAdminOverview {
  totalStudents: number;
  totalInstructors: number;
  pendingInstructors: number;
  approvedInstructors: number;
  rejectedInstructors: number;
  suspendedInstructors: number;
  totalPublishedQuizzes: number;
  activeLiveArenas: number;
}

interface InstructorRow {
  id: string;
  displayName: string;
  email: string;
  username: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'ACTIVE';
  statusReason?: string | null;
  createdAt: string;
}

export function SuperAdminDashboardPage() {
  const queryClient = useQueryClient();

  const { data: overview } = useQuery({
    queryKey: ['super-admin', 'overview'],
    queryFn: () => apiFetch<SuperAdminOverview>('/super-admin/overview'),
  });

  const { data: instructors = [], isLoading } = useQuery({
    queryKey: ['super-admin', 'instructors'],
    queryFn: () => apiFetch<InstructorRow[]>('/super-admin/instructors'),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: string; reason?: string }) =>
      apiFetch(`/super-admin/instructors/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify(reason ? { reason } : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-on-surface">Super Admin Console</h1>
            <p className="text-sm text-on-surface-variant">
              Instructor approval workflow, platform telemetry, and audit governance.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Card><CardContent className="p-4"><div className="text-xs text-on-surface-variant">Students</div><div className="mt-1 flex items-center gap-2 text-2xl font-bold"><Users className="h-5 w-5 text-primary" />{overview?.totalStudents ?? 0}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-on-surface-variant">Pending Instructors</div><div className="mt-1 flex items-center gap-2 text-2xl font-bold text-amber-500"><ShieldAlert className="h-5 w-5" />{overview?.pendingInstructors ?? 0}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-on-surface-variant">Published Quizzes</div><div className="mt-1 flex items-center gap-2 text-2xl font-bold"><BookOpen className="h-5 w-5 text-secondary" />{overview?.totalPublishedQuizzes ?? 0}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-on-surface-variant">Active Live Arenas</div><div className="mt-1 flex items-center gap-2 text-2xl font-bold"><Radio className="h-5 w-5 text-emerald-500" />{overview?.activeLiveArenas ?? 0}</div></CardContent></Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Instructor Approval Management</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-on-surface-variant">Loading instructors...</p>
            ) : instructors.length === 0 ? (
              <p className="text-sm text-on-surface-variant">No instructor registrations found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant/50 text-xs uppercase text-on-surface-variant">
                      <th className="py-3 pr-4">Instructor</th>
                      <th className="py-3 pr-4">Email</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {instructors.map((inst) => (
                      <tr key={inst.id} className="border-b border-outline-variant/30">
                        <td className="py-3 pr-4 font-medium">{inst.displayName}</td>
                        <td className="py-3 pr-4 text-on-surface-variant">{inst.email}</td>
                        <td className="py-3 pr-4">
                          <Badge>{inst.status}</Badge>
                        </td>
                        <td className="py-3 text-right space-x-2">
                          {inst.status === 'PENDING' && (
                            <>
                              <Button size="sm" onClick={() => actionMutation.mutate({ id: inst.id, action: 'approve' })}>
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Approve
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => actionMutation.mutate({ id: inst.id, action: 'reject', reason: 'Rejected by Super Admin' })}>
                                <UserX className="mr-1 h-3.5 w-3.5" /> Reject
                              </Button>
                            </>
                          )}
                          {(inst.status === 'APPROVED' || inst.status === 'ACTIVE') && (
                            <Button size="sm" variant="outline" onClick={() => actionMutation.mutate({ id: inst.id, action: 'suspend', reason: 'Suspended by Super Admin' })}>
                              Suspend
                            </Button>
                          )}
                          {(inst.status === 'SUSPENDED' || inst.status === 'REJECTED') && (
                            <Button size="sm" onClick={() => actionMutation.mutate({ id: inst.id, action: 'reactivate' })}>
                              <UserCheck className="mr-1 h-3.5 w-3.5" /> Reactivate
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
