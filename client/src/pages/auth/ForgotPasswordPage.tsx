import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ApiClientError, apiFetch } from '@/lib/api';

export function ForgotPasswordPage() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  async function onSubmit(values: ForgotPasswordInput) {
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send reset request');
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
          <CardTitle className="text-2xl">Reset your password</CardTitle>
          <p className="text-sm text-on-surface-variant">
            Enter your account email to receive password reset instructions.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && <Alert variant="error">{error}</Alert>}
            {message && <Alert variant="success">{message}</Alert>}
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
                Account Email
              </label>
              <Input id="email" type="email" placeholder="alex@quizpulse.dev" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-error">{errors.email.message}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Sending...' : 'Request Reset Link'}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-on-surface-variant">
            Remembered your password?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Back to Sign In
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
