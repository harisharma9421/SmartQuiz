import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { registerSchema, type AuthTokenResponseDto, type RegisterInput } from '@quizpulse/shared';
import { UsernameField } from '@/components/quiz/UsernameField';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function RegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [serverSuggestions, setServerSuggestions] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: 'STUDENT', username: '' },
  });

  const selectedRole = watch('role');
  const fullName = watch('displayName') ?? '';
  const usernameValue = watch('username') ?? '';

  async function onSubmit(values: RegisterInput) {
    setServerError(null);
    setPendingMessage(null);
    setServerSuggestions([]);
    try {
      const data = await apiFetch<
        AuthTokenResponseDto & { pendingApproval?: boolean; message?: string }
      >('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      if (data.pendingApproval) {
        setPendingMessage(
          data.message ??
            'Your instructor account has been successfully registered and is awaiting Super Admin approval. You will receive access once your account is approved.',
        );
        return;
      }
      setSession(data.accessToken, data.user);
      navigate(data.user.role === 'INSTRUCTOR' ? '/instructor' : '/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError && err.details) {
        const sug = err.details
          .filter((d) => d.path === 'usernameSuggestion')
          .map((d) => d.message);
        if (sug.length > 0) setServerSuggestions(sug);
      }
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to register right now. Please try again.',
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
          <CardTitle className="text-2xl">Create your QuizPulse account</CardTitle>
          <p className="text-sm text-on-surface-variant">
            Choose your learning or teaching workspace.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {pendingMessage && <Alert variant="success">{pendingMessage}</Alert>}
            {serverError && <Alert variant="error">{serverError}</Alert>}

            <div>
              <span className="mb-1.5 block text-sm font-medium text-on-surface">Account Role</span>
              <div className="grid grid-cols-2 gap-2">
                {(['STUDENT', 'INSTRUCTOR'] as const).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setValue('role', role)}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                      selectedRole === role
                        ? 'border-primary bg-primary-fixed text-on-primary-fixed'
                        : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                    }`}
                  >
                    {role === 'STUDENT' ? 'Student' : 'Instructor'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="displayName" className="mb-1.5 block text-sm font-medium text-on-surface">
                Full Name
              </label>
              <Input id="displayName" placeholder="Alex Rivera" {...register('displayName')} />
              {errors.displayName && (
                <p className="mt-1 text-xs text-error">{errors.displayName.message}</p>
              )}
            </div>

            <UsernameField
              id="username"
              label="Username"
              value={usernameValue}
              fullName={fullName}
              onChange={(next) => {
                setValue('username', next, { shouldValidate: true });
                setServerSuggestions([]);
              }}
              externalError={errors.username?.message ?? null}
              externalSuggestions={serverSuggestions}
            />

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-on-surface">
                Email
              </label>
              <Input id="email" type="email" placeholder="alex@quizpulse.dev" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-error">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-on-surface">
                Password
              </label>
              <Input
                id="password"
                type="password"
                placeholder="Min 8 chars, upper, lower & number"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-error">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-on-surface-variant">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
