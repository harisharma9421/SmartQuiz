import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { resetPasswordSchema, type ResetPasswordInput } from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ApiClientError, apiFetch } from '@/lib/api';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: searchParams.get('token') ?? '' },
  });

  async function onSubmit(values: ResetPasswordInput) {
    setError(null);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reset password');
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="fixed right-4 top-4 z-10">
        <ThemeToggle />
      </div>
      <Card className="w-full max-w-md rounded-2xl border-0 bg-surface-container-lowest shadow-lg">
        <CardHeader className="text-center">
          <Link
            to="/"
            className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-on-primary"
          >
            <Zap className="h-6 w-6" />
          </Link>
          <CardTitle className="text-2xl">Choose a new password</CardTitle>
        </CardHeader>
        <CardContent>
          {done ? (
            <div className="space-y-4 text-center">
              <Alert variant="success">
                Your password has been updated and old sessions revoked.
              </Alert>
              <Link to="/login">
                <Button className="w-full">Continue to Sign In</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {error && <Alert variant="error">{error}</Alert>}
              <div>
                <label htmlFor="token" className="mb-1.5 block text-sm font-medium">
                  Reset Token
                </label>
                <Input id="token" {...register('token')} />
                {errors.token && <p className="mt-1 text-xs text-error">{errors.token.message}</p>}
              </div>
              <div>
                <label htmlFor="newPassword" className="mb-1.5 block text-sm font-medium">
                  New Password
                </label>
                <Input id="newPassword" type="password" {...register('newPassword')} />
                {errors.newPassword && (
                  <p className="mt-1 text-xs text-error">{errors.newPassword.message}</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
