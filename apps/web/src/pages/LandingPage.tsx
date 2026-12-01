import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Flame, Radio, ShieldCheck, Trophy, Zap } from 'lucide-react';
import { pinCodeSchema } from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export function LandingPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
    retry: false,
  });

  function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = pinCodeSchema.safeParse(pin);
    if (!parsed.success) {
      setPinError(parsed.error.issues[0]?.message ?? 'Enter a valid 6-digit PIN');
      return;
    }
    setPinError(null);
    navigate(`/join?pin=${parsed.data}`);
  }

  const dashboardPath =
    user?.role === 'ADMIN'
      ? '/admin'
      : user?.role === 'INSTRUCTOR'
        ? '/instructor'
        : '/dashboard';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
              <Zap className="h-5 w-5" />
            </span>
            QuizPulse
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <Link to="/explore" className="hover:text-slate-900">
              Explore Quizzes
            </Link>
            <Link to="/leaderboards" className="hover:text-slate-900">
              Leaderboards
            </Link>
            <Link to="/join" className="hover:text-slate-900">
              Join Live Room
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <Link to={dashboardPath}>
                <Button>Open Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost">Sign In</Button>
                </Link>
                <Link to="/register">
                  <Button>Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Badge variant="live" className="mb-4 gap-1.5 px-3 py-1">
              <Radio className="h-3.5 w-3.5" />
              Real-Time Multiplayer & Self-Paced Learning
            </Badge>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Master Any Topic Through{' '}
              <span className="text-brand">Interactive & Live Quizzes</span>
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-slate-600">
              Authoritative server-timed quizzes, live PIN-based classroom arenas, XP streaks,
              badges, and deep analytics for students, instructors, and administrators.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register">
                <Button size="lg">
                  Start Learning Free
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/explore">
                <Button variant="outline" size="lg">
                  Browse Public Quizzes
                </Button>
              </Link>
            </div>
          </div>

          {/* 6-Digit PIN Quick Join Card */}
          <Card className="border-slate-200 shadow-md lg:col-span-5">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Join a Live Game Room</CardTitle>
                <Badge variant="live">6-Digit PIN</Badge>
              </div>
              <p className="text-sm text-slate-500">
                Enter the host PIN to enter the live Socket.IO waiting lobby.
              </p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleJoinSubmit} className="space-y-4">
                <div>
                  <label htmlFor="pin-input" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Room PIN Code
                  </label>
                  <Input
                    id="pin-input"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="482910"
                    inputMode="numeric"
                    maxLength={6}
                    className="h-12 text-center font-mono text-2xl font-bold tracking-[0.35em]"
                  />
                </div>
                {pinError && <Alert variant="error">{pinError}</Alert>}
                <Button type="submit" variant="live" size="lg" className="w-full">
                  Join Live Room
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Feature Pillars */}
      <section className="border-t border-slate-200 bg-white py-12">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:grid-cols-3 sm:px-6">
          <Card>
            <CardHeader>
              <ShieldCheck className="h-7 w-7 text-brand" />
              <CardTitle className="mt-2">Server-Authoritative Engine</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Deadlines, correctness, and scoring run strictly on the server—zero answer leaks or
              client-clock tampering.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Flame className="h-7 w-7 text-xp" />
              <CardTitle className="mt-2">XP Ledger & Daily Streaks</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Idempotent PostgreSQL XP transactions, level progression, achievement badges, and live
              weekly leaderboards.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Trophy className="h-7 w-7 text-live" />
              <CardTitle className="mt-2">Live Multiplayer Podiums</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Synchronized question broadcasts over Socket.IO + Redis with speed bonuses and instant
              reconnect recovery.
            </CardContent>
          </Card>
        </div>

        {categoriesQuery.data && categoriesQuery.data.length > 0 && (
          <div className="mx-auto mt-10 max-w-7xl px-4 sm:px-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Active Quiz Categories</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {categoriesQuery.data.map((cat) => (
                <Badge key={cat.id} variant="brand" className="px-3 py-1 text-sm">
                  {cat.name}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
