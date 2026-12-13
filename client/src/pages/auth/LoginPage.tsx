import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Zap } from 'lucide-react';
import { loginSchema, type AuthTokenResponseDto, type LoginInput } from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    setSuccessMessage(null);
    try {
      const data = await apiFetch<AuthTokenResponseDto>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSession(data.accessToken, data.user);
      setSuccessMessage('Logged in successfully! Redirecting...');
      const target =
        data.user.role === 'SUPER_ADMIN'
          ? '/super-admin'
          : data.user.role === 'ADMIN'
            ? '/admin'
            : data.user.role === 'INSTRUCTOR'
              ? '/instructor'
              : '/dashboard';
      setTimeout(() => navigate(target, { replace: true }), 450);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to sign in right now. Please try again.',
      );
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-surface px-4 py-12 text-on-surface">
      <div className="fixed right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      <Card className="w-full max-w-md rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-lg">
        <CardHeader className="text-center">
          <Link to="/" className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white">
            <Zap className="h-6 w-6" />
          </Link>
          <CardTitle className="text-2xl">Sign in to QuizPulse</CardTitle>
          <p className="text-sm text-on-surface-variant">
            Continue your learning streak or host a live room.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {successMessage && <Alert variant="success">{successMessage}</Alert>}
            {serverError && <Alert variant="error">{serverError}</Alert>}

            <div>
              <label htmlFor="emailOrUsername" className="mb-1.5 block text-sm font-medium text-on-surface">
                Email or Username
              </label>
              <Input
                id="emailOrUsername"
                placeholder="alex_scholar or alex@quizpulse.dev"
                {...register('emailOrUsername')}
              />
              {errors.emailOrUsername && (
                <p className="mt-1 text-xs text-error">{errors.emailOrUsername.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-on-surface">
                Password
              </label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="pr-10"
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-error">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <div className="mt-4 text-center">
            <Link to="/forgot-password" className="text-xs font-semibold text-on-surface-variant hover:text-primary">
              Forgot your password?
            </Link>
          </div>

          <p className="mt-4 text-center text-sm text-on-surface-variant">
            New to QuizPulse?{' '}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
