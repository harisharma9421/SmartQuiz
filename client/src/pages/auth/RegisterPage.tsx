import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { registerSchema, type AuthTokenResponseDto, type RegisterInput } from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function RegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: 'STUDENT' },
  });

  const selectedRole = watch('role');

  async function onSubmit(values: RegisterInput) {
    setServerError(null);
    try {
      const data = await apiFetch<AuthTokenResponseDto>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSession(data.accessToken, data.user);
      navigate(data.user.role === 'INSTRUCTOR' ? '/instructor' : '/dashboard', { replace: true });
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to register right now. Please try again.',
      );
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Link to="/" className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white">
            <Zap className="h-6 w-6" />
          </Link>
          <CardTitle className="text-2xl">Create your QuizPulse account</CardTitle>
          <p className="text-sm text-slate-500">Choose your learning or teaching workspace.</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {serverError && <Alert variant="error">{serverError}</Alert>}

            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Account Role</span>
              <div className="grid grid-cols-2 gap-2">
                {(['STUDENT', 'INSTRUCTOR'] as const).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setValue('role', role)}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                      selectedRole === role
                        ? 'border-brand bg-indigo-50 text-brand'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {role === 'STUDENT' ? 'Student' : 'Instructor'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="displayName" className="mb-1.5 block text-sm font-medium text-slate-700">
                Full Name
              </label>
              <Input id="displayName" placeholder="Alex Rivera" {...register('displayName')} />
              {errors.displayName && (
                <p className="mt-1 text-xs text-red-600">{errors.displayName.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-slate-700">
                Username
              </label>
              <Input id="username" placeholder="alex_scholar" {...register('username')} />
              {errors.username && (
                <p className="mt-1 text-xs text-red-600">{errors.username.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
                Email
              </label>
              <Input id="email" type="email" placeholder="alex@quizpulse.dev" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">
                Password
              </label>
              <Input
                id="password"
                type="password"
                placeholder="Min 8 chars, upper, lower & number"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-brand hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
