import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { AuthUserDto } from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function ProfilePage() {
  const { user, setUser } = useAuthStore();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);

  const profileMutation = useMutation({
    mutationFn: () =>
      apiFetch<AuthUserDto>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, bio: bio || null }),
      }),
    onSuccess: (updated) => {
      setUser(updated);
      setProfileMsg('Profile saved.');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      apiFetch('/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMsg('Password updated cleanly.');
    },
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="font-headline text-2xl font-extrabold text-on-surface">Profile &amp; Security</h1>

        <Card className="rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
          <CardHeader>
            <CardTitle>Public Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {profileMsg && <Alert variant="success">{profileMsg}</Alert>}
            {profileMutation.isError && (
              <Alert variant="error">{(profileMutation.error as Error).message}</Alert>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                Display Name
              </label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <Button onClick={() => profileMutation.mutate()} disabled={profileMutation.isPending}>
              Save Profile
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-0 bg-surface-container-lowest shadow-sm">
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {passwordMsg && <Alert variant="success">{passwordMsg}</Alert>}
            {passwordMutation.isError && (
              <Alert variant="error">{(passwordMutation.error as Error).message}</Alert>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                Current Password
              </label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                New Password
              </label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <Button
              variant="outline"
              onClick={() => passwordMutation.mutate()}
              disabled={passwordMutation.isPending}
            >
              Update Password
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
